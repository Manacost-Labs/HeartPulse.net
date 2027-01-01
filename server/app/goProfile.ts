import type { AuthProfilePatch } from '../modules/identity/public.js';
import type { DatabaseSync } from 'node:sqlite';
import { isMailingEntrySubscribed, syncMailingContact, type MailingContactSyncDependencies } from '../mailingContactSync.js';
import { resolveUserPublicProfileId } from '../modules/publicProfile/public.js';

function registration(value: unknown, subject: string) {
  if (!value || typeof value !== 'object') return null;
  const { sub, email, name, country, newsletterOptIn } = value as Record<string, unknown>;
  if (Object.keys(value).length !== 5 || sub !== subject || !/^hp_[A-Z2-7]{26}$/.test(subject)
      || typeof email !== 'string' || (email && (!/^[!-~]+@[a-z0-9.-]+$/.test(email) || email.endsWith('.local')))
      || email.length > 254 || typeof name !== 'string' || !name || name.length > 160
      || typeof country !== 'string' || country.length > 160 || typeof newsletterOptIn !== 'boolean'
      || (!email && newsletterOptIn)) return null;
  return { email: email || subject.toLowerCase() + '@social.local', name, country, newsletterOptIn };
}

/** A deleted projection stays deleted. Provider and email equality never select an owner.
 * The registration proof is checked on the service after resolving the browser session.
 */
export async function provisionGoProfile(database: DatabaseSync, id: string, fetchProfile: () => Promise<unknown>,
  mailing: MailingContactSyncDependencies) {
  const present = database.prepare('SELECT 1 FROM users WHERE id = ?');
  if (present.get(id)) return;
  const profile = registration(await fetchProfile(), id);
  if (!profile) throw new Error('Registration unavailable');
  database.exec('BEGIN IMMEDIATE');
  try {
    if (!present.get(id)) {
      database.exec('CREATE TABLE IF NOT EXISTS identity_projected_accounts (account_id TEXT PRIMARY KEY NOT NULL)');
      database.prepare('INSERT INTO identity_projected_accounts(account_id) VALUES (?)').run(id);
      const publicId = resolveUserPublicProfileId(database, { id });
      const now = new Date().toISOString();
      const realEmail = mailing.isRealEmail(profile.email);
      const subscribed = realEmail && isMailingEntrySubscribed(database, profile.email);
      // A projection may arrive after an unsubscribe. Only an explicit profile
      // preference may override a recorded opt-out, never the registration snapshot.
      const withheld = realEmail && database.prepare(`SELECT 1 FROM mailing_contacts
        WHERE email=? AND (consent_status IN ('unsubscribed','suppressed')
          OR unsubscribed_at IS NOT NULL OR coalesce(suppressed_reason,'') <> '')`).get(profile.email);
      const newsletterOptIn = realEmail && !withheld && (subscribed || profile.newsletterOptIn);
      database.prepare(`INSERT INTO users (id, public_numeric_id, email, name, country, newsletter_opt_in,
        avatar_initials, role, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'user', 'external-only', ?, ?)`)
        .run(id, publicId, profile.email, profile.name, profile.country, Number(newsletterOptIn),
          profile.name.slice(0, 2).toUpperCase(), now, now);
      if (withheld || subscribed) {
        database.prepare(`UPDATE mailing_contacts SET user_id=?, account_state='current', former_at=NULL,
          last_seen_at=?, updated_at=? WHERE email=?`).run(id, now, now, profile.email);
      } else if (realEmail) {
        const confirmConsent = profile.newsletterOptIn;
        syncMailingContact(database, { ...profile, id, newsletterOptIn, createdAt: now },
          { confirmConsent, verifiedOwner: confirmConsent, source: 'email-code-verified' }, mailing);
      }
    }
    database.exec('COMMIT');
  } catch {
    database.exec('ROLLBACK');
    throw new Error('Profile unavailable');
  }
}

/** The profile and mailing preference must commit together on the same connection. */
export function updateGoProfile<User>(
  database: DatabaseSync, userId: string, patch: AuthProfilePatch,
  reload: (id: string) => User | null, consent: (user: User, subscribed: boolean, source: string) => void,
): User | null {
  database.exec('BEGIN IMMEDIATE');
  try {
    const updated = database.prepare(`
      UPDATE users SET country=coalesce(?,country), newsletter_opt_in=coalesce(?,newsletter_opt_in),
        contact_vk_url=coalesce(?,contact_vk_url), contact_telegram=coalesce(?,contact_telegram),
        contact_email=coalesce(?,contact_email), updated_at=? WHERE id=? AND coalesce(blocked_at,'')=''
    `).run(patch.country ?? null, patch.newsletterOptIn === undefined ? null : Number(patch.newsletterOptIn),
      patch.contactVkUrl ?? null, patch.contactTelegram ?? null, patch.contactEmail ?? null,
      new Date().toISOString(), userId);
    const current = updated.changes ? reload(userId) : null;
    if (current && patch.newsletterOptIn !== undefined) {
      consent(current, patch.newsletterOptIn, 'profile-preference');
    }
    if (updated.changes && !current) throw new Error('Profile unavailable');
    database.exec('COMMIT');
    return current;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
