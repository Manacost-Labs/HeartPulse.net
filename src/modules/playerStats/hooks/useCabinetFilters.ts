import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { readLocationSearch, subscribeLocationSearch } from '../../../shared/navigation/locationSearch';
import { cabinetQuery, parseCabinetFilters, type CabinetFilters } from '../model/cabinetRoutes';

/**
 * The query of the page this component belongs to. A move to another page
 * writes the address a moment before React replaces the page; until then the
 * leaving page keeps its own query instead of loading with the next one's.
 */
function useOwnSearch(): string | null {
  const [read] = useState(() => {
    const own = typeof window === 'undefined' ? null : window.location.pathname;
    let search: string | null = null;
    return () => {
      if (search === null || window.location.pathname === own) search = readLocationSearch();
      return search;
    };
  });
  return useSyncExternalStore(subscribeLocationSearch, read, () => null);
}

/**
 * The filters of the current `/me/` address. A filter change replaces the
 * address (it is not a Back step) and resets the page; a page number pushes
 * one. Both go through `history`, which Next and `useLocationSearch` follow.
 * `filters` is null until the browser has read the address (server render).
 */
export function useCabinetFilters(): {
  filters: CabinetFilters | null;
  setFilters: (patch: Partial<CabinetFilters>) => void;
  setPage: (page: number) => void;
} {
  const search = useOwnSearch();
  const filters = useMemo(() => (search === null ? null : parseCabinetFilters(search)), [search]);
  const write = useCallback((next: Partial<CabinetFilters>, push: boolean) => {
    const current = parseCabinetFilters(window.location.search);
    const url = `${window.location.pathname}${cabinetQuery({ ...current, ...next })}`;
    // `null` state: Next's patched history then syncs its router tree to the new query, so a
    // later `router.refresh()` keeps it (with Next's own state passed back, it restores the old one).
    if (push) window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  }, []);
  const setFilters = useCallback((patch: Partial<CabinetFilters>) => write({ ...patch, page: 1 }, false), [write]);
  const setPage = useCallback((page: number) => write({ page }, true), [write]);
  return { filters, setFilters, setPage };
}
