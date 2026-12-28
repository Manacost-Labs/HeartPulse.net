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

/** The climb axis has its own units; two labels closer than `LABEL_GAP` would touch on the 216px plot. */
const LABEL_GAP = 100;
const PLACES_HEIGHT = 500;
const LEVEL_HEIGHT = 80;

/**
 * Ranks up to Legend, then places. The places of this series take the upper
 * half of the axis, from the lowest one just above «Легенда» to the best; the
 * ranks below take a level's height each, but never more than the other half.
 */
function climbLine<T extends Ranked>(series: readonly T[], places: readonly number[]): RankLine<T> {
  const worst = Math.max(...places);
  const best = Math.min(...places);
  const lowest = Math.min(...series.map(point => point.value));
  const climb = LEGEND_VALUE - lowest;
  const legend = Math.min(PLACES_HEIGHT - LABEL_GAP, Math.max(LABEL_GAP, (climb / STEPS) * LEVEL_HEIGHT));
  const rankHeight = (value: number) => ((value - lowest) / climb) * legend;
  const placeHeight = (place: number) => legend + LABEL_GAP + ((worst - place) / (worst - best)) * PLACES_HEIGHT;
  const marks = new Map(roundTicks(-worst, -best).filter(tick => tick < 0).map(tick => [placeHeight(-tick), placeLabel(-tick)]));
  // From «Легенда» down, a rank is named only where its label has room.
  let above = Infinity;
  for (const value of levelTicks(lowest, LEGEND_VALUE).reverse()) {
    const height = rankHeight(value);
    if (above - height < LABEL_GAP) continue;
    marks.set(height, levelLabel(value));
    above = height;
  }
  const ticks = [...marks.keys()].sort((left, right) => left - right);
  return {
    points: series.filter(point => point.rank.starLevel < LEGEND || point.rank.legendRank !== null)
      .map(point => ({ ...point, value: point.rank.legendRank === null ? rankHeight(point.value) : placeHeight(point.rank.legendRank) })),
    ticks: () => ticks,
    formatValue: value => marks.get(value) ?? '',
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
