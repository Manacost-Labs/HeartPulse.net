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
      const newsletterOptIn = subscribed || profile.newsletterOptIn;
      database.prepare(`INSERT INTO users (id, public_numeric_id, email, name, country, newsletter_opt_in,
        avatar_initials, role, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'user', 'external-only', ?, ?)`)
        .run(id, publicId, profile.email, profile.name, profile.country, Number(newsletterOptIn),
          profile.name.slice(0, 2).toUpperCase(), now, now);
      if (realEmail) {
        const confirmConsent = profile.newsletterOptIn && !subscribed;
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
