import { createHash } from 'node:crypto';
import type { goBrowserSessions } from './goBrowserSession.js';

type Owner = { id: string; email?: string; telegramId?: string; boostyEmail?: string; blockedAt?: string };
type Sessions = ReturnType<typeof goBrowserSessions>;

/** The cache belongs to one exact combination of account and provider contacts. */
export function bindingOf(user: Owner) {
  const values = [user.id, user.telegramId ?? '', user.boostyEmail ?? ''];
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

export function validBoostyAccess(detail: Record<string, unknown>, now = Date.now()) {
  if (detail.hasAccess !== true) return false;
  if (detail.grace !== true) return detail.stale !== true;
  return typeof detail.graceUntil === 'string' && Date.parse(detail.graceUntil) > now;
}

export function subscriptionOwners<T extends Owner>(sessions: Sessions, find: (id: string) => T | null) {
  async function subscriptionOwner(user: T) {
    if (!sessions) return user;
    const [owner, email] = await Promise.all([sessions.withTelegram(user), sessions.boostyAddress(user.id)]);
    const current = find(user.id);
    if (!current || current.id !== user.id || current.blockedAt) throw new Error('Subscription owner unavailable');
    return { ...owner, boostyEmail: email };
  }

  async function currentSubscriptionOwner(id: string) {
    const user = find(id);
    if (!user || user.id !== id || user.blockedAt) return null;
    try {
      return await subscriptionOwner(user);
    } catch {
      return null;
    }
  }

  async function currentBinding(id: string) {
    const owner = await currentSubscriptionOwner(id);
    return owner ? bindingOf(owner) : null;
  }

  async function ecosystemOwner(id: unknown, email: string, telegram: unknown, byEmail: (address: string) => string | null) {
    if (!sessions || typeof id !== 'string' || typeof telegram !== 'string') return null;
    const accountId = id || (telegram ? await sessions.telegramAccount(telegram) : email && byEmail(email));
    if (!accountId) return null;
    const owner = await currentSubscriptionOwner(accountId);
    if (!owner || (email && email !== owner.email) || (telegram && telegram !== owner.telegramId)) return null;
    return owner;
  }

  return { subscriptionOwner, currentSubscriptionOwner, currentBinding, ecosystemOwner };
}
