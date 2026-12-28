import type { AvailableModes, PlayerStats } from '../model/stats.js';

const GLOBAL_TTL_MS = 60 * 60_000;
/** A value nobody asked for this long after its hour is loaded anew: it may be from before a patch. */
const GLOBAL_STALE_MS = 24 * 60 * 60_000;
const MAX_CACHE_ENTRIES = 64;
const RESULT_TTL_MS = 5 * 60_000;
const MAX_RESULT_ENTRIES = 500;

/**
 * Shared by all accounts: global data does not depend on the viewer, only on the query. After an hour the kept
 * value still answers for a day while a newer one loads, so players do not wait for the source; a failed refresh
 * keeps it and the next request tries once more.
 */
export function createTtlCache(now: () => number) {
  const entries = new Map<string, { expiresAt: number; value: Promise<unknown>; refreshing: boolean }>();
  const first = <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const value = load();
    const entry = { expiresAt: now() + GLOBAL_TTL_MS, value, refreshing: false };
    entries.set(key, entry);
    value.catch(() => { if (entries.get(key) === entry) entries.delete(key); });
    if (entries.size > MAX_CACHE_ENTRIES) entries.delete(entries.keys().next().value as string);
    return value;
  };
  return <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const cached = entries.get(key);
    if (!cached || cached.expiresAt + GLOBAL_STALE_MS <= now()) return first(key, load);
    if (cached.expiresAt <= now() && !cached.refreshing) {
      cached.refreshing = true;
      load().then(value => Object.assign(cached, { expiresAt: now() + GLOBAL_TTL_MS, value: Promise.resolve(value) }))
        .catch(() => undefined).finally(() => { cached.refreshing = false; });
    }
    return cached.value as Promise<T>;
  };
}

/**
 * The account's answers for a few minutes, so a page that reloads or switches
 * tabs does not parse or count thousands of events again. Keys start with
 * `<userId>|`, so `drop` forgets one account's answers.
 */
export function createResultCache(now: () => number) {
  const entries = new Map<string, { expiresAt: number; value: PlayerStats | AvailableModes }>();
  const fresh = (key: string) => {
    const hit = entries.get(key);
    return hit && hit.expiresAt > now() ? hit.value : null;
  };
  return {
    stats: (key: string): PlayerStats | null => {
      const value = fresh(key);
      return value && 'mode' in value ? value : null;
    },
    modes: (key: string): AvailableModes | null => {
      const value = fresh(key);
      return value && 'modes' in value ? value : null;
    },
    set<T extends PlayerStats | AvailableModes>(key: string, value: T): T {
      entries.set(key, { expiresAt: now() + RESULT_TTL_MS, value });
      if (entries.size > MAX_RESULT_ENTRIES) entries.delete(entries.keys().next().value as string);
      return value;
    },
    drop(userId: string): void {
      for (const key of entries.keys()) if (key.startsWith(`${userId}|`)) entries.delete(key);
    },
  };
}
