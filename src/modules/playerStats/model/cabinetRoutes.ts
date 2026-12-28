/**
 * Addresses of the statistics section `/me/` and the filters kept in their
 * query (docs/specs/player-stats-pages.md «Routes»). Pages build every link
 * here, so the section's URLs exist in one place.
 */
import { DECK_ID_PATTERN as DECK_ID, GAME_ID_PATTERN as GAME_ID, HERO_CARD_ID_PATTERN as HERO_CARD_ID } from './cabinetIds';
import { cabinetPath, type CabinetPage, type CabinetSection } from './cabinetSections';
import { CLASS_LABELS } from './format';
import type { GlobalMmrFilter, HearthstoneClass, PlayerStatsMode, StatsPeriod } from './stats';

export { CABINET_NAV, cabinetPath, cabinetSectionOfPath, periodQuery, type CabinetPage, type CabinetSection } from './cabinetSections';

export type CabinetFilters = {
  period: StatsPeriod;
  /**
   * `duos=1` true, `duos=0` false, absent null. The Battlegrounds and hero pages
   * read null as Solo, or as Duos for a player without Solo games; the history
   * reads it as Solo and Duos.
   */
  duos: boolean | null;
  mmr: GlobalMmrFilter;
  mode: PlayerStatsMode | null;
  playerClass: HearthstoneClass | null;
  opponentClass: HearthstoneClass | null;
  heroCardId: string | null;
  deckId: string | null;
  /** `underground=1` the Underground Arena, `underground=0` the regular one, absent both. */
  underground: boolean | null;
  /** History only: won or lost games, and words of the hero, deck or class names. */
  result: 'win' | 'loss' | null;
  search: string | null;
  page: number;
};

export const DEFAULT_CABINET_FILTERS: CabinetFilters = {
  period: 'all', duos: null, mmr: 'TOP_50_PERCENT', mode: null, playerClass: null, opponentClass: null, heroCardId: null, deckId: null,
  underground: null, result: null, search: null, page: 1,
};

const PERIODS: readonly StatsPeriod[] = ['all', '7', '30', '90', 'season'];
const MMR: readonly GlobalMmrFilter[] = ['TOP_50_PERCENT', 'TOP_20_PERCENT', 'TOP_5_PERCENT', 'TOP_1_PERCENT'];
const MODES: readonly PlayerStatsMode[] = ['battlegrounds', 'standard', 'wild', 'arena'];
const MAX_PAGE = 10_000;
/** The API refuses a longer search. */
export const MAX_SEARCH_LENGTH = 60;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value !== null && allowed.includes(value as T) ? value as T : null;
}

/** `1` true, `0` false, anything else null. */
const flag = (value: string | null) => (value === '1' ? true : value === '0' ? false : null);

const isClass = (value: string | null): value is HearthstoneClass => value !== null && Object.hasOwn(CLASS_LABELS, value);

/** The filters of an address query; an unknown or invalid value leaves its default, never an error. */
export function parseCabinetFilters(search: string | null): CabinetFilters {
  const params = new URLSearchParams(search ?? '');
  const page = Number(params.get('page'));
  const hero = params.get('hero');
  const deck = params.get('deck');
  const playerClass = params.get('class');
  const opponentClass = params.get('opponentClass');
  return {
    period: pick(params.get('period'), PERIODS) ?? 'all',
    duos: flag(params.get('duos')),
    mmr: pick(params.get('mmr'), MMR) ?? 'TOP_50_PERCENT',
    mode: pick(params.get('mode'), MODES),
    playerClass: isClass(playerClass) ? playerClass : null,
    opponentClass: isClass(opponentClass) ? opponentClass : null,
    heroCardId: hero && HERO_CARD_ID.test(hero) ? hero : null,
    deckId: deck && DECK_ID.test(deck) ? deck : null,
    underground: flag(params.get('underground')),
    result: pick(params.get('result'), ['win', 'loss']),
    search: params.get('search')?.trim().slice(0, MAX_SEARCH_LENGTH) || null,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** `?period=30&duos=1`: only values that differ from the default, in a fixed order; '' for the default view. */
export function cabinetQuery(filters: Partial<CabinetFilters>): string {
  const merged = { ...DEFAULT_CABINET_FILTERS, ...filters };
  const params = new URLSearchParams();
  if (merged.mode) params.set('mode', merged.mode);
  if (merged.duos !== null) params.set('duos', merged.duos ? '1' : '0');
  if (merged.period !== 'all') params.set('period', merged.period);
  if (merged.mmr !== 'TOP_50_PERCENT') params.set('mmr', merged.mmr);
  if (merged.playerClass) params.set('class', merged.playerClass);
  if (merged.opponentClass) params.set('opponentClass', merged.opponentClass);
  if (merged.heroCardId) params.set('hero', merged.heroCardId);
  if (merged.deckId) params.set('deck', merged.deckId);
  if (merged.underground !== null) params.set('underground', merged.underground ? '1' : '0');
  if (merged.result) params.set('result', merged.result);
  if (merged.search) params.set('search', merged.search);
  if (merged.page > 1) params.set('page', String(merged.page));
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** The page of a `/me/` address, the reverse of `cabinetPath`; null for an address the section does not have. */
export function parseCabinetPath(pathname: string): CabinetPage | null {
  const [root, section, list, id, ...rest] = pathname.split('/').filter(Boolean);
  if (root !== 'me' || rest.length) return null;
  if (!section) return { section: 'overview' };
  if (section === 'games') return !list ? { section } : !id && GAME_ID.test(list) ? { section, gameId: list } : null;
  if (section === 'battlegrounds') return !list ? { section } : list === 'heroes' && id && HERO_CARD_ID.test(id) ? { section, heroCardId: id } : null;
  if (section === 'standard' || section === 'wild') {
    return !list ? { section } : list === 'decks' && id && DECK_ID.test(id) ? { section, deckId: id } : null;
  }
  return section === 'arena' && !list ? { section } : null;
}

/** A page with its filters, e.g. `cabinetHref({ section: 'games' }, { mode: 'battlegrounds', duos: true })`. */
export function cabinetHref(page: CabinetPage | { section: CabinetSection }, filters: Partial<CabinetFilters> = {}): string {
  return `${cabinetPath(page)}${cabinetQuery(filters)}`;
}

/** The page a game row opens. */
export const gamePath = (gameId: string) => cabinetPath({ section: 'games', gameId });
