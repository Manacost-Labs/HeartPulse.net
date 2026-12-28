/**
 * Which requests a `/me/` page makes. The pages load through these builders and
 * the section prepares a page through the same ones, so both ask for one address.
 */
import { CABINET_NAV, DEFAULT_CABINET_FILTERS, type CabinetFilters, type CabinetPage, type CabinetSection } from '../model/cabinetRoutes';
import { historyFilters } from '../model/cabinetGames';
import type { ArenaStats, BattlegroundsStats, ConstructedStats, PlayerStatsMode, StatsPeriod } from '../model/stats';
import { keptAnswer, loadAnswer } from './cabinetCache';
import {
  deckStatsFromPayload,
  deckStatsUrl,
  fetchCabinetJson,
  gameFromPayload,
  gameUrl,
  heroStatsFromPayload,
  heroStatsUrl,
  historyFromPayload,
  historyUrl,
  overviewFromPayload,
  overviewUrl,
} from './cabinetApi';
import { gameStatsFromPayload, gameStatsUrl } from './gameStatsApi';

export type CabinetRequest<T = unknown> = { url: string; parse: (payload: unknown) => T | null };

// Module-level parsers: `useCabinetQuery` loads again whenever `parse` changes.
const battlegrounds = (payload: unknown) => gameStatsFromPayload(payload, 'battlegrounds') as BattlegroundsStats | null;
const standard = (payload: unknown) => gameStatsFromPayload(payload, 'standard') as ConstructedStats | null;
const wild = (payload: unknown) => gameStatsFromPayload(payload, 'wild') as ConstructedStats | null;
const arena = (payload: unknown) => gameStatsFromPayload(payload, 'arena') as ArenaStats | null;
const standardDeck = (payload: unknown) => deckStatsFromPayload(payload, 'standard');
const wildDeck = (payload: unknown) => deckStatsFromPayload(payload, 'wild');
const modeUrl = (mode: PlayerStatsMode, period: StatsPeriod, underground: boolean | null = null) =>
  gameStatsUrl({ mode, period, duos: false, mmr: 'TOP_50_PERCENT', underground });

type Format = 'standard' | 'wild';
type Bracket = Pick<CabinetFilters, 'period' | 'mmr'> & { duos: boolean };

export const overviewRequest = (period: StatsPeriod) => ({ url: overviewUrl(period), parse: overviewFromPayload });
export const battlegroundsRequest = ({ period, mmr, duos }: Bracket) =>
  ({ url: gameStatsUrl({ mode: 'battlegrounds', period, duos, mmr }), parse: battlegrounds });
export const constructedRequest = (format: Format, period: StatsPeriod) =>
  ({ url: modeUrl(format, period), parse: format === 'standard' ? standard : wild });
export const arenaRequest = (period: StatsPeriod, underground: boolean | null = null) => ({ url: modeUrl('arena', period, underground), parse: arena });
export const gameRequest = (gameId: string) => ({ url: gameUrl(gameId), parse: gameFromPayload });
export const historyRequest = (filters: CabinetFilters) => ({ url: historyUrl(filters), parse: historyFromPayload });
export const heroRequest = (heroCardId: string, filters: Bracket) =>
  ({ url: heroStatsUrl(heroCardId, filters), parse: heroStatsFromPayload });
export const deckRequest = (format: Format, deckId: string, period: StatsPeriod) =>
  ({ url: deckStatsUrl(format, deckId, period), parse: format === 'standard' ? standardDeck : wildDeck });

/** The first page of the history of one mode, deck or hero, shown on their pages. */
export const latestFilters = (patch: Partial<CabinetFilters>): CabinetFilters => ({ ...DEFAULT_CABINET_FILTERS, ...patch });

/** Everything a page asks for on arrival; `duos` is the queue it opens on when the address names none. */
export function cabinetPageRequests(page: CabinetPage | { section: CabinetSection }, filters: CabinetFilters, duos: boolean): CabinetRequest[] {
  const { period, mmr } = filters;
  const bracket = { period, mmr, duos: filters.duos ?? duos };
  if (page.section === 'overview') return [overviewRequest(period)];
  if (page.section === 'arena') {
    const { underground } = filters;
    return [arenaRequest(period, underground), historyRequest(latestFilters({ period, mode: 'arena', underground }))];
  }
  if (page.section === 'games') return ['gameId' in page ? gameRequest(page.gameId) : historyRequest(historyFilters(filters))];
  if (page.section === 'battlegrounds') {
    if (!('heroCardId' in page)) return [battlegroundsRequest(bracket)];
    return [heroRequest(page.heroCardId, bracket),
      historyRequest(latestFilters({ period, mode: 'battlegrounds', heroCardId: page.heroCardId, duos: bracket.duos }))];
  }
  if (!('deckId' in page)) return [constructedRequest(page.section, period), historyRequest(latestFilters({ period, mode: page.section }))];
  return [deckRequest(page.section, page.deckId, period),
    historyRequest(latestFilters({ period, mode: page.section, deckId: page.deckId }))];
}

const PERIODS: readonly StatsPeriod[] = ['7', '30', '90', 'season', 'all'];

/** What the player is likely to open next: the other sections with games in this period, then this page in the other periods. */
export function cabinetNeighbours(page: CabinetPage, filters: CabinetFilters, modes: Record<PlayerStatsMode, number>, duos: boolean): CabinetRequest[] {
  const sections = CABINET_NAV.filter(({ section }) => section !== page.section && (section === 'overview' || section === 'games' || modes[section] > 0));
  const periods = 'gameId' in page ? [] : PERIODS.filter(period => period !== filters.period);
  return [
    ...sections.flatMap(({ section }) => cabinetPageRequests({ section }, latestFilters({ period: filters.period }), duos)),
    ...periods.flatMap(period => cabinetPageRequests(page, { ...filters, period, page: 1 }, duos)),
  ];
}

/** Loads what the tab does not have yet (an older answer is refreshed by the page that shows it), one request at a time; stops at the first failure or once `stopped` says so. */
export async function prepareAnswers(requests: readonly CabinetRequest[], stopped: () => boolean = () => false): Promise<void> {
  for (const { url, parse } of requests) {
    if (stopped()) return;
    if (keptAnswer(url)) continue;
    try {
      await loadAnswer(url, () => fetchCabinetJson(url, parse));
    } catch {
      return;
    }
  }
}
