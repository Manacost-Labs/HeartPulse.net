import { formatNumber, rankLabel } from './format';
import type { LadderRank } from './stats';
import { roundTicks } from './timelineTicks';

type Ranked = { rank: LadderRank; value: number };
export type RankLine<T> = {
  points: Array<T & { value: number }>;
  ticks: (low: number, high: number) => number[];
  /** The axis label of a tick; a point's own label is `rankLabel(point.rank)`. */
  formatValue: (value: number) => string;
};

/** The server's ladder value counts four steps per star level. */
const STEPS = 4;
const LEGEND = 51;
const levelLabel = (value: number) => rankLabel({ starLevel: Math.round(value / STEPS), stars: 0, legendRank: null });

/** Rank 10 and rank 5 of every league; every rank when the player stayed between two of those. */
function levelTicks(low: number, high: number): number[] {
  const levels = Array.from({ length: LEGEND }, (_, index) => index + 1).filter(level => level * STEPS >= low && level * STEPS <= high);
  const marked = levels.filter(level => level % 5 === 1);
  return (marked.length > 1 ? marked : levels).map(level => level * STEPS);
}

/**
 * How a rank series is drawn. Legend is one star level, so a player who spent
 * the whole series there would get a flat line: that series shows the Legend
 * place instead, with a smaller place higher. A game whose place the app could
 * not read is left out of it.
 */
export function rankLine<T extends Ranked>(series: readonly T[]): RankLine<T> {
  const placed = series.filter(point => point.rank.legendRank !== null);
  if (placed.length > 0 && placed.length >= Math.min(2, series.length) && series.every(point => point.rank.starLevel >= LEGEND)) {
    return {
      points: placed.map(point => ({ ...point, value: -Number(point.rank.legendRank) })),
      ticks: (low, high) => roundTicks(low, high).filter(tick => tick < 0),
      formatValue: value => `№${formatNumber(-value)}`,
    };
  }
  return { points: [...series], ticks: levelTicks, formatValue: levelLabel };
}
