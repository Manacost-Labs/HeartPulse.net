/**
 * Derived values of the Battlegrounds pages of `/me/` (docs/specs/player-stats-pages.md
 * «Поля сражений», «Hero»). The server owns every number; these only order and
 * reshape its answer.
 */
import type { HistoryGame } from './cabinet';
import type { BattlegroundsStats, HeroStats } from './stats';
import { heroCombatRate, heroPickRate, heroTopHalfRate } from './heroTable';

/** Fewer games than this on a hero (or rounds on a turn) is a small sample: shown muted. */
export const CABINET_LOW_SAMPLE = 3;

export type HeroSortKey = 'games' | 'averagePlacement' | 'top4' | 'netRating' | 'combat' | 'pickRate';
export type SortDirection = 'asc' | 'desc';
export type HeroSort = { key: HeroSortKey; direction: SortDirection };

/** The first click on a column sorts best first: fewer places is better, more of the rest. */
export const HERO_SORT_FIRST: Record<HeroSortKey, SortDirection> = {
  games: 'desc', averagePlacement: 'asc', top4: 'desc', netRating: 'desc', combat: 'desc', pickRate: 'desc',
};

export const DEFAULT_HERO_SORT: HeroSort = { key: 'games', direction: 'desc' };

function sortValue(hero: HeroStats, key: HeroSortKey): number | null {
  switch (key) {
    case 'games': return hero.games;
    case 'averagePlacement': return hero.averagePlacement;
    case 'top4': return heroTopHalfRate(hero);
    case 'netRating': return hero.netRating;
    case 'combat': return heroCombatRate(hero);
    default: return heroPickRate(hero);
  }
}

/** Heroes in the chosen order; a hero without the value goes last either way, ties by games played. */
export function sortHeroes(heroes: readonly HeroStats[], sort: HeroSort): HeroStats[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...heroes].sort((left, right) => {
    const a = sortValue(left, sort.key);
    const b = sortValue(right, sort.key);
    if (a === null || b === null) return a === b ? right.games - left.games : a === null ? 1 : -1;
    return (a - b) * sign || right.games - left.games || left.heroCardId.localeCompare(right.heroCardId);
  });
}

/** The next order after a click on a column header: a new column starts best first, the same one flips. */
export function nextHeroSort(current: HeroSort, key: HeroSortKey): HeroSort {
  if (current.key !== key) return { key, direction: HERO_SORT_FIRST[key] };
  return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
}

/** «Последние игры» of the mode answer as history rows; the boards come from the rating line, which has the same games. */
export function battlegroundsGamesAsHistory(stats: Pick<BattlegroundsStats, 'recentGames' | 'ratingSeries' | 'duos'>, limit = 10): HistoryGame[] {
  const points = new Map(stats.ratingSeries.map(point => [point.id, point]));
  return stats.recentGames.slice(0, limit).map(game => ({ ...game, mode: 'battlegrounds' as const, duos: stats.duos,
    tavernTier: points.get(game.id)?.tavernTier, board: points.get(game.id)?.board }));
}
