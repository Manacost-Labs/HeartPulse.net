/**
 * Answers of the statistics API kept in this tab, so a section or a filter the
 * player has already opened (or is about to open) shows at once. An answer
 * older than `FRESH_MS` is still shown while a newer one loads behind it.
 *
 * The cache belongs to one session. Every read and every answer compares the
 * session it was filled in with the one the browser holds now (another tab may
 * have signed out or in): on a difference the cache is emptied, the answer is
 * refused and the section checks its session again. It lives in memory only
 * and never outlives the tab.
 */
import { GameStatsSignedOutError } from './gameStatsApi';

const FRESH_MS = 60_000;
/** Enough for every section and period; the oldest answer goes first. */
const MAX_ENTRIES = 80;

type Entry = { data: unknown; loadedAt: number; pending: Promise<unknown> | null };
/** `refused`: the server answered «sign in» to this session once, and the section was asked to check it. */
type Session = { tag: string | null; user: string | null; refused?: boolean };

/** The answer was asked for in a session this browser no longer holds. */
export class SessionChangedError extends Error {}

let readTag: () => string | null = () => null;
let sessionChanged: () => void = () => undefined;
let session: Session = { tag: null, user: null };
const entries = new Map<string, Entry>();

function start(next: Session): Session {
  session = next;
  entries.clear();
  return session;
}

/** The session the cache belongs to now; a new object whenever the kept answers were dropped. */
function currentSession(): Session {
  const tag = readTag();
  if (tag === session.tag) return session;
  // Reads happen while rendering, so the section hears of it afterwards.
  queueMicrotask(sessionChanged);
  return start({ tag, user: null });
}

/** The section names its session: `tag` reads the browser's session tag, `changed` runs when another one appears. */
export function watchCabinetSession(tag: () => string | null, changed: () => void): () => void {
  readTag = tag;
  if (tag() !== session.tag) start({ tag: tag(), user: null });
  sessionChanged = changed;
  return () => { if (sessionChanged === changed) sessionChanged = () => undefined; };
}

/** The account the server confirmed (null: none). Answers asked for before its confirmation in the same session stay. */
export function bindCabinetCache(user: string | null): void {
  // A confirmed guest: the check that found it also removed the tag, so there is nothing to check again.
  if (!user) {
    start({ tag: readTag(), user });
    return;
  }
  const { tag, user: known } = currentSession();
  if (user === known) return;
  if (!known) session.user = user;
  else start({ tag, user });
}

/** The kept answer, whatever its age; null when there is none. */
export function keptAnswer<T>(key: string): T | null {
  currentSession();
  return (entries.get(key)?.data ?? null) as T | null;
}

export function answerIsFresh(key: string, now = Date.now()): boolean {
  currentSession();
  const entry = entries.get(key);
  return Boolean(entry?.data) && now - (entry?.loadedAt ?? 0) < FRESH_MS;
}

/** Loads an answer and keeps it; a second caller joins the request on its way. A failure keeps the previous answer. */
export function loadAnswer<T>(key: string, load: () => Promise<T>): Promise<T> {
  const asked = currentSession();
  const known = entries.get(key);
  if (known?.pending) return known.pending as Promise<T>;
  const entry: Entry = { data: known?.data ?? null, loadedAt: known?.loadedAt ?? 0, pending: null };
  const pending = load().then(data => {
    if (currentSession() !== asked) throw new SessionChangedError();
    Object.assign(entry, { data, loadedAt: Date.now(), pending: null });
    return data;
  }).catch((error: unknown) => {
    entry.pending = null;
    if (currentSession() !== asked) throw new SessionChangedError();
    // The server ended the session: nothing of it stays, and the section checks it once even though the browser's tag is the same.
    if (error instanceof GameStatsSignedOutError) {
      entries.clear();
      if (!asked.refused) {
        asked.refused = true;
        sessionChanged();
      }
    }
    else if (!entry.data && entries.get(key) === entry) entries.delete(key);
    throw error;
  });
  entry.pending = pending;
  entries.delete(key);
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
  return pending;
}

/** Forgets everything kept: the server no longer knows this session. */
export function forgetAnswers(): void {
  entries.clear();
}

/** Forgets the answers whose address starts so, for example of a profile that was closed. */
export function dropAnswersOf(prefix: string): void {
  for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
}

/** Forgets one answer, for example of a game that no longer exists. */
export function dropAnswer(key: string): void {
  entries.delete(key);
}
