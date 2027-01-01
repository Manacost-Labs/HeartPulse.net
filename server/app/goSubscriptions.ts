import { createHash } from 'node:crypto';
import type { goBrowserSessions } from './goBrowserSession.js';

// Capture the subject for later comparison without adding it to serialized profiles.
const patreonSubject = Symbol('patreonSubject');
type Owner = { id: string; email?: string; telegramId?: string; boostyEmail?: string; blockedAt?: string; [patreonSubject]?: string | null };
type Sessions = Pick<NonNullable<ReturnType<typeof goBrowserSessions>>, 'withTelegram' | 'boostyAddress' | 'telegramAccount'> | null;

/** The cache belongs to one exact combination of account and provider contacts. */
export function bindingOf(user: Owner) {
  const values = [user.id, user.telegramId ?? '', user.boostyEmail ?? user.email ?? '', user[patreonSubject] ?? null];
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

export function validBoostyAccess(detail: Record<string, unknown>, now = Date.now()) {
  if (detail.hasAccess !== true) return false;
  if (detail.grace !== true) return detail.stale !== true;
  return typeof detail.graceUntil === 'string' && Date.parse(detail.graceUntil) > now;
}

export function subscriptionOwners<T extends Owner>(
  sessions: Sessions, find: (id: string) => T | null, subjectFor: (id: string) => string | null,
) {
  async function subscriptionOwner(user: T) {
    if (!sessions) {
      const current = find(user.id);
      if (!current || current.id !== user.id || current.blockedAt) throw new Error('Subscription owner unavailable');
      return current;
    }
    const [owner, email] = await Promise.all([sessions.withTelegram(user), sessions.boostyAddress(user.id)]);
    const current = find(user.id);
    if (!current || current.id !== user.id || current.blockedAt) throw new Error('Subscription owner unavailable');
    return { ...owner, boostyEmail: email, [patreonSubject]: subjectFor(user.id) };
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

export class SubscriptionRefreshSuperseded extends Error {
  constructor() { super('Subscription refresh superseded'); }
}

// A forced refresh supersedes every older writer for this account, even after it finishes.
// Ordinary requests can share work only for the same provider binding.
export function subscriptionRefreshes<S>() {
  const active = new Map<string, { binding: string; result: Promise<S> }>();
  return (id: string, binding: string, force: boolean, refresh: (assertCurrent: () => void) => Promise<S>) => {
    const pending = active.get(id);
    if (!force && pending?.binding === binding) return pending.result;
    const assertCurrent = () => {
      if (active.get(id)?.result !== result) throw new SubscriptionRefreshSuperseded();
    };
    const result: Promise<S> = Promise.resolve().then(() => refresh(assertCurrent)).finally(() => {
      if (active.get(id)?.result === result) active.delete(id);
    });
    active.set(id, { binding, result });
    return result;
  };
}

/** Only a current, owner-matched cache can answer a subscription query. */
export async function boundSubscription<T extends Owner, S extends { stale: boolean }>(
  id: string, resolve: (id: string) => Promise<T | null>,
  read: (id: string, owner: T) => S | null, refresh: (owner: T) => Promise<S>,
) {
  const owner = await resolve(id);
  if (!owner || owner.id !== id || owner.blockedAt) return undefined;
  const cached = read(id, owner);
  return !cached || cached.stale ? refresh(owner) : cached;
}

type Evidence = Record<string, unknown>;
type SectionStatus = {
  hasAccess: boolean; entitlements: Record<string, boolean>; stale: boolean;
  boosty: Evidence; telegram: Evidence; patreon: Evidence;
};

/** The cache retry timer can suppress a refresh, never turn a failed check into a confirmed free game. */
export async function usageSection(pending: Promise<SectionStatus | null | undefined>, section: string, strict: boolean) {
  const status = await pending.catch(() => undefined);
  if (status === undefined || (strict && !status)) return null;
  if (!status) return false;
  if (status.hasAccess && status.entitlements[section]) return true;
  if (!strict) return false;
  const chats = status.telegram.chats;
  if (Array.isArray(chats) && chats.some(chat => chat?.ok !== true)) return null;
  const unavailable = [status.boosty, status.telegram, status.patreon].some(
    provider => provider.stale === true || provider.providerUnavailable === true,
  );
  return status.stale || unavailable ? null : false;
}
