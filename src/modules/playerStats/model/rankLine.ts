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
const LEGEND_VALUE = LEGEND * STEPS;
const levelLabel = (value: number) => rankLabel({ starLevel: Math.round(value / STEPS), stars: 0, legendRank: null });
const placeLabel = (place: number) => `№${formatNumber(place)}`;

/** Rank 10 and rank 5 of every league; every rank when the player stayed between two of those. */
function levelTicks(low: number, high: number): number[] {
  const levels = Array.from({ length: LEGEND }, (_, index) => index + 1).filter(level => level * STEPS >= low && level * STEPS <= high);
  const marked = levels.filter(level => level % 5 === 1);
  return (marked.length > 1 ? marked : levels).map(level => level * STEPS);
}

/** Only places: the whole series is in Legend. */
function placesLine<T extends Ranked>(placed: readonly T[]): RankLine<T> {
  return {
    points: placed.map(point => ({ ...point, value: -Number(point.rank.legendRank) })),
    ticks: (low, high) => roundTicks(low, high).filter(tick => tick < 0),
    formatValue: value => placeLabel(-value),
  };
}

/**
 * Ranks up to Legend, then places: the upper half of the axis belongs to the
 * places of this series, from the lowest one just above «Легенда» to the best.
 */
function climbLine<T extends Ranked>(series: readonly T[], places: readonly number[]): RankLine<T> {
  const worst = Math.max(...places);
  const best = Math.min(...places);
  const climb = LEGEND_VALUE - Math.min(...series.map(point => point.value));
  const gap = climb * 0.15;
  const height = (place: number) => LEGEND_VALUE + gap + ((worst - place) / (worst - best)) * climb;
  const marks = new Map(roundTicks(-worst, -best).filter(tick => tick < 0).map(tick => [height(-tick), placeLabel(-tick)]));
  return {
    points: series.filter(point => point.rank.starLevel < LEGEND || point.rank.legendRank !== null)
      .map(point => (point.rank.legendRank === null ? { ...point } : { ...point, value: height(point.rank.legendRank) })),
    ticks: (low, high) => [...levelTicks(low, Math.min(high, LEGEND_VALUE)), ...marks.keys()],
    formatValue: value => marks.get(value) ?? levelLabel(value),
  };
}

/**
 * How a rank series is drawn. Legend is one star level, so games there would
 * draw a flat line: they show the Legend place instead, with a smaller place
 * higher. A Legend game whose place the app could not read is then left out.
 */
export function rankLine<T extends Ranked>(series: readonly T[]): RankLine<T> {
  const placed = series.filter(point => point.rank.starLevel >= LEGEND && point.rank.legendRank !== null);
  if (placed.length > 0 && placed.length >= Math.min(2, series.length) && series.every(point => point.rank.starLevel >= LEGEND)) {
    return placesLine(placed);
  }
  const places = placed.map(point => Number(point.rank.legendRank));
  if (new Set(places).size > 1) return climbLine(series, places);
  return { points: [...series], ticks: levelTicks, formatValue: levelLabel };
}
