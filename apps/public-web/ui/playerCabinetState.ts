'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  bindCabinetCache,
  cabinetModesAreFresh,
  cabinetNeighbours,
  cabinetOpensOnDuos,
  cabinetPageRequests,
  keptCabinetModes,
  loadCabinetModes,
  parseCabinetFilters,
  parseCabinetPath,
  prepareAnswers,
  watchCabinetSession,
  type CabinetModes,
  type CabinetState,
} from '@/src/modules/playerStats/public';
import { allowsRoutePrefetch } from '@/src/shared/navigation/routePrefetch';
import { installInPlaceSection } from './navigation';
import type { usePublicAccess } from './usePublicAccess';
import { sessionTag } from './viewerHint';

const opensOnDuos = (modes: CabinetModes | null) => modes?.status === 'ready' && cabinetOpensOnDuos(modes.queues ?? null);

/** The requests of a `/me/` address; nothing for an address the section does not have. */
function requestsOf(address: string, modes: CabinetModes | null) {
  const { pathname, search } = new URL(address, window.location.href);
  const page = parseCabinetPath(pathname);
  return page ? cabinetPageRequests(page, parseCabinetFilters(search), opensOnDuos(modes)) : [];
}

function mayPrepare(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  return document.visibilityState === 'visible' && allowsRoutePrefetch({ online: navigator.onLine,
    saveData: connection?.saveData, effectiveType: connection?.effectiveType });
}

function onVisible(run: () => void): () => void {
  const listener = () => { if (document.visibilityState === 'visible') run(); };
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/** The mode counts and the opened page's answers start with the session check, not after it. */
function startWithSession(): void {
  if (!sessionTag()) return;
  const modes = loadCabinetModes();
  // Without `duos` in the address the counts decide the Battlegrounds queue.
  const waits = window.location.pathname.startsWith('/me/battlegrounds/');
  if (waits) void modes.then(state => prepareAnswers(state.status === 'ready' ? requestsOf(window.location.href, state) : []));
  else for (const request of requestsOf(window.location.href, null)) void prepareAnswers([request]);
}

/**
 * The state of the whole section from the session and the mode counts. The
 * answers belong to the session they were asked in: after a sign-out or an
 * account switch nothing of the previous one is shown (bfcache rule).
 */
export function useCabinetState(access: ReturnType<typeof usePublicAccess>): { state: CabinetState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ userId: string; state: CabinetState } | null>(null);
  const userId = access.user ? access.user.id ?? access.user.name : null;
  const checking = access.checking || access.provisional;
  const { recheck } = access;
  useEffect(() => {
    // The provider still reports a check on its way as `checking`, so this never hides a confirmed page for nothing.
    const stop = watchCabinetSession(sessionTag, recheck);
    startWithSession();
    return stop;
  }, [recheck]);
  useEffect(() => {
    if (checking) return undefined;
    bindCabinetCache(userId);
    if (!userId) return undefined;
    let active = true;
    const load = () => {
      const kept = keptCabinetModes();
      if (kept) setLoaded({ userId, state: kept });
      void loadCabinetModes().then(state => { if (active && (state.status === 'ready' || !kept)) setLoaded({ userId, state }); });
    };
    load();
    // Back in the tab: the first game of a mode opens it without a reload.
    const stop = onVisible(() => { if (!cabinetModesAreFresh()) load(); });
    return () => {
      active = false;
      stop();
    };
  }, [checking, userId, attempt]);

  const state: CabinetState = checking ? { status: 'checking' } : !userId ? { status: 'signed-out' }
    : loaded?.userId === userId ? loaded.state : { status: 'checking' };
  const retry = () => {
    setLoaded(null);
    setAttempt(value => value + 1);
  };
  return { state, retry };
}

/** Moves between `/me/` addresses in place: the section already has every page, only the data may be missing. */
export function useInPlaceCabinet(pathname: string): void {
  const toTop = useRef<string | null>(null);
  useEffect(() => installInPlaceSection({
    accepts: path => parseCabinetPath(new URL(path, window.location.href).pathname) !== null,
    open: path => {
      const target = new URL(path, window.location.href);
      if (target.href === window.location.href) return;
      if (target.pathname !== window.location.pathname) toTop.current = target.pathname;
      window.history.pushState(null, '', `${target.pathname}${target.search}${target.hash}`);
    },
    prepare: path => { for (const request of requestsOf(path, keptCabinetModes())) void prepareAnswers([request]); },
  }), []);
  useLayoutEffect(() => {
    if (toTop.current !== pathname) return;
    toTop.current = null;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
}

/** Once a page is open, quietly loads the answers behind the other sections and periods, one at a time. */
export function useCabinetNeighbours(state: CabinetState, pathname: string, search: string | null): void {
  const ready = state.status === 'ready' ? state : null;
  const [returns, setReturns] = useState(0);
  useEffect(() => onVisible(() => setReturns(value => value + 1)), []);
  useEffect(() => {
    const page = parseCabinetPath(pathname);
    if (!ready || !page || search === null || !mayPrepare()) return undefined;
    let stopped = false;
    const timer = window.setTimeout(() => {
      void prepareAnswers(cabinetNeighbours(page, parseCabinetFilters(search), ready.modes, opensOnDuos(ready)), () => stopped || !mayPrepare());
    }, 400);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [ready, pathname, search, returns]);
}
