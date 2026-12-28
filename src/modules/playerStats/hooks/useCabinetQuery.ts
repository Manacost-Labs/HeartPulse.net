import { useCallback, useEffect, useState } from 'react';
import { answerIsFresh, keptAnswer, loadAnswer } from '../api/cabinetCache';
import { fetchCabinetJson } from '../api/cabinetApi';

export type CabinetQueryState<T> =
  | { status: 'loading'; data: T | null }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: T | null; message: string; notFound: boolean };

type Loaded<T> = { url: string; data: T } | null;

/** Calls `refresh` when the reader comes back to the tab, for example after a game. */
function onReturn(refresh: () => void): () => void {
  const listener = () => { if (document.visibilityState === 'visible') refresh(); };
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/**
 * One GET of the cabinet API that reloads when `url` changes. An answer the
 * tab already has shows at once and, when it is older than a minute, a newer
 * one replaces it quietly; so does coming back to the tab. Without one, the
 * previous answer stays on screen while the next loads, so a filter switch
 * does not collapse the page; after a failure only an answer for the current
 * address is shown. `retry()` repeats the request. `url` null waits (nothing
 * to load yet). `parse` must be a stable (module-level) function.
 */
export function useCabinetQuery<T>(url: string | null, parse: (payload: unknown) => T | null): CabinetQueryState<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T>>(null);
  const [failure, setFailure] = useState<{ url: string; message: string; notFound: boolean } | null>(null);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    if (!url) return undefined;
    let active = true;
    const load = () => {
      loadAnswer(url, () => fetchCabinetJson(url, parse)).then(data => {
        if (!active) return;
        setFailure(null);
        setLoaded({ url, data });
      }, (error: unknown) => {
        // A quiet refresh that failed keeps the answer on screen.
        if (!active || keptAnswer(url)) return;
        setFailure({ url, message: error instanceof Error ? error.message : 'Не удалось загрузить статистику',
          notFound: error instanceof Error && error.name === 'CabinetNotFoundError' });
      });
    };
    const kept = keptAnswer<T>(url);
    setFailure(null);
    if (kept) setLoaded({ url, data: kept });
    if (!answerIsFresh(url)) load();
    const stop = onReturn(() => { if (!answerIsFresh(url)) load(); });
    return () => {
      active = false;
      stop();
    };
  }, [url, parse, attempt]);

  const data = url ? (loaded?.url === url ? loaded.data : keptAnswer<T>(url)) : null;
  if (data) return { status: 'ready', data, retry };
  if (url && failure?.url === url) return { status: 'error', data: null, message: failure.message, notFound: failure.notFound, retry };
  return { status: 'loading', data: loaded?.data ?? null, retry };
}
