import {
  arenaRequest,
  battlegroundsRequest,
  constructedRequest,
  deckRequest,
  gameRequest,
  heroRequest,
  historyRequest,
  overviewRequest,
  type CabinetRequest,
} from '../api/cabinetRequests';
import type { CabinetFilters } from '../model/cabinetRoutes';
import type { GlobalMmrFilter, StatsPeriod } from '../model/stats';
import { useCabinetQuery } from './useCabinetQuery';

type Bracket = { period: StatsPeriod; mmr: GlobalMmrFilter; duos: boolean };
const never = () => null;

function useRequest<T>(request: CabinetRequest<T> | null) {
  return useCabinetQuery<T>(request?.url ?? null, request?.parse ?? never);
}

/** Typed reads of the statistics API; `null` filters (the address not read yet) wait. */
export const useStatsOverview = (filters: CabinetFilters | null) => useRequest(filters && overviewRequest(filters.period));
export const useBattlegroundsStats = (bracket: Bracket | null) => useRequest(bracket && battlegroundsRequest(bracket));
export const useConstructedStats = (format: 'standard' | 'wild', filters: CabinetFilters | null) =>
  useRequest(filters && constructedRequest(format, filters.period));
export const useArenaStats = (filters: CabinetFilters | null) => useRequest(filters && arenaRequest(filters.period, filters.underground));
export const useGameHistory = (filters: CabinetFilters | null) => useRequest(filters && historyRequest(filters));
export const useGameDetail = (gameId: string) => useRequest(gameRequest(gameId));
export const useHeroStats = (heroCardId: string, bracket: Bracket | null) => useRequest(bracket && heroRequest(heroCardId, bracket));
export const useDeckStats = (format: 'standard' | 'wild', deckId: string, filters: CabinetFilters | null) =>
  useRequest(filters && deckRequest(format, deckId, filters.period));
