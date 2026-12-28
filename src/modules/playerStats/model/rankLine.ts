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
 * place instead, with a smaller place higher.
 */
export function rankLine<T extends Ranked>(series: readonly T[]): RankLine<T> {
  if (series.length > 0 && series.every(point => point.rank.starLevel >= LEGEND && point.rank.legendRank !== null)) {
    return {
      points: series.map(point => ({ ...point, value: -Number(point.rank.legendRank) })),
      ticks: (low, high) => roundTicks(low, high).filter(tick => tick < 0),
      formatValue: value => `№${formatNumber(-value)}`,
    };
  }
  return { points: [...series], ticks: levelTicks, formatValue: levelLabel };
}
