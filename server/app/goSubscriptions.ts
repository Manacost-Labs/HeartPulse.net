import { createHash } from 'node:crypto';
import type { goBrowserSessions } from './goBrowserSession.js';

type Owner = { id: string; telegramId?: string; boostyEmail?: string; blockedAt?: string };
type Sessions = ReturnType<typeof goBrowserSessions>;

/** The cache belongs to one exact combination of account and provider contacts. */
export function bindingOf(user: Owner) {
  const values = [user.id, user.telegramId ?? '', user.boostyEmail ?? ''];
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

export function subscriptionOwners<T extends Owner>(sessions: Sessions, find: (id: string) => T | null) {
  async function subscriptionOwner(user: T) {
    if (!sessions) return user;
    const [owner, email] = await Promise.all([sessions.withTelegram(user), sessions.boostyAddress(user.id)]);
    return { ...owner, boostyEmail: email };
  }

  async function currentSubscriptionOwner(id: string) {
    const user = find(id);
    if (!user || user.id !== id || user.blockedAt) return null;
    try {
      const owner = await subscriptionOwner(user);
      const current = find(id);
      return current && current.id === id && !current.blockedAt ? owner : null;
    } catch {
      return null;
    }
  }

  async function currentBinding(id: string) {
    const owner = await currentSubscriptionOwner(id);
    return owner ? bindingOf(owner) : null;
  }

  return { subscriptionOwner, currentSubscriptionOwner, currentBinding };
}
