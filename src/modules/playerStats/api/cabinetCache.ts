/**
 * Answers of the statistics API kept in this tab, so a section or a filter the
 * player has already opened (or is about to open) shows at once. An answer
 * older than `FRESH_MS` is still shown while a newer one loads behind it.
 *
 * The cache belongs to one session: `bindCabinetCache` empties it when the
 * session changes, and an answer still on its way to the previous one is not
 * kept. It lives in memory only and never outlives the tab.
 */
const FRESH_MS = 60_000;
/** Enough for every section and period; the oldest answer goes first. */
const MAX_ENTRIES = 80;

type Entry = { data: unknown; loadedAt: number; pending: Promise<unknown> | null };

let owner: string | null = null;
const entries = new Map<string, Entry>();

export function bindCabinetCache(session: string | null): void {
  if (session === owner) return;
  owner = session;
  entries.clear();
}

/** The kept answer, whatever its age; null when there is none. */
export function keptAnswer<T>(key: string): T | null {
  return (entries.get(key)?.data ?? null) as T | null;
}

export function answerIsFresh(key: string, now = Date.now()): boolean {
  const entry = entries.get(key);
  return Boolean(entry?.data) && now - (entry?.loadedAt ?? 0) < FRESH_MS;
}

/** Loads an answer and keeps it; a second caller joins the request on its way. A failure keeps the previous answer. */
export function loadAnswer<T>(key: string, load: () => Promise<T>): Promise<T> {
  const known = entries.get(key);
  if (known?.pending) return known.pending as Promise<T>;
  const entry: Entry = { data: known?.data ?? null, loadedAt: known?.loadedAt ?? 0, pending: null };
  const pending = load().then(data => {
    Object.assign(entry, { data, loadedAt: Date.now(), pending: null });
    return data;
  }, (error: unknown) => {
    entry.pending = null;
    if (!entry.data && entries.get(key) === entry) entries.delete(key);
    throw error;
  });
  entry.pending = pending;
  entries.delete(key);
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
  return pending;
}
