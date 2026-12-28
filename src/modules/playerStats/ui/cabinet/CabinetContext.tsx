import { createContext, useContext } from 'react';
import type { CabinetFilters } from '../../model/cabinetRoutes';
import { openOnDuos } from '../../model/profileView';
import type { BattlegroundsQueues, PlayerStatsMode } from '../../model/stats';

export type CabinetData = { modes: Record<PlayerStatsMode, number>; queues?: BattlegroundsQueues | null };

const Context = /* @__PURE__ */ createContext<CabinetData | null>(null);

/** Set by `CabinetLayout` in its ready state; page bodies read the mode counts from it. */
export const CabinetProvider = Context.Provider;

/** The ready cabinet's data; page bodies render only inside `CabinetLayout`, so it is always there. */
export function useCabinet(): CabinetData {
  const value = useContext(Context);
  if (!value) throw new Error('useCabinet() is used outside CabinetLayout');
  return value;
}

/**
 * Solo or Duos on the Battlegrounds and hero pages: the address decides, and
 * without `duos` in it a player with Duos games only sees Duos. `setDuos`
 * writes to the address only a choice that differs from that default.
 */
export function useBattlegroundsQueue(filters: CabinetFilters | null, setFilters: (patch: Partial<CabinetFilters>) => void) {
  const fallback = openOnDuos(useCabinet().queues ?? null);
  return {
    duos: filters?.duos ?? fallback,
    setDuos: (duos: boolean) => setFilters({ duos: duos === fallback ? null : duos }),
  };
}
