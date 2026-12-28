import { knownRatings, type PlayerGame } from '../model/game.js';
import type { GlobalBattlegroundsHero } from '../model/globalSources.js';
import { recentBattlegroundsGames } from './recentGames.js';
import {
  MAX_PLACE_GAMES,
  MAX_SERIES_POINTS,
  average,
  rate,
  type BattlegroundsHeroStats,
  type BattlegroundsStats,
} from '../model/stats.js';

type BattlegroundsGame = Extract<PlayerGame, { mode: 'battlegrounds' }>;
const COMBAT_TURNS = 15;

export type BattlegroundsGlobal = {
  heroes: Map<string, GlobalBattlegroundsHero>;
  combat: Map<string, Array<{ turn: number; winrate: number }>>;
};

function ratingDelta(game: BattlegroundsGame): number | null {
  const { ratingBefore, ratingAfter } = game.battlegrounds;
  return ratingBefore !== null && ratingAfter !== null ? ratingAfter - ratingBefore : null;
}

/** A bigger step between two games is a season reset or a break, not one game. */
const MAX_RATING_MOVE = 500;

/**
 * What each game (newest or oldest first, one queue) did to the rating, by game
 * id. When the app missed the rating after a game, the one before the next game
 * tells it, so the total agrees with the current rating.
 */
export function ratingMoves(games: readonly BattlegroundsGame[]): Map<string, number> {
  const moves = new Map<string, number>();
  const chronological = [...games].sort((left, right) => left.startedAt - right.startedAt);
  chronological.forEach((game, index) => {
    const own = ratingDelta(game);
    if (own !== null) { moves.set(game.id, own); return; }
    const { ratingBefore, ratingAfter } = game.battlegrounds;
    const next = chronological[index + 1]?.battlegrounds.ratingBefore ?? null;
    if (ratingAfter !== null || ratingBefore === null || next === null) return;
    // A season starts from 0.
    if (next > 0 && Math.abs(next - ratingBefore) <= MAX_RATING_MOVE) moves.set(game.id, next - ratingBefore);
  });
  return moves;
}

const totalMove = (games: readonly BattlegroundsGame[], moves: ReadonlyMap<string, number>): number | null => {
  const known = games.flatMap(game => moves.get(game.id) ?? []);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
};

function placementCounts(games: readonly BattlegroundsGame[], slots: number): number[] {
  const counts = Array<number>(slots).fill(0);
  for (const game of games) counts[game.battlegrounds.placement - 1] += 1;
  return counts;
}

/** The final board with the most attack and health together; the later game wins a tie, as in the app. `games` come newest first. */
export function strongestBoard(games: readonly BattlegroundsGame[]): BattlegroundsStats['strongest'] {
  let best: BattlegroundsGame | null = null;
  let strength = 0;
  for (const game of games) {
    const own = game.battlegrounds.finalBoard.reduce((sum, minion) => sum + minion.attack + minion.health, 0);
    if (own > strength) [best, strength] = [game, own];
  }
  if (!best) return null;
  const { heroCardId, placement, ratingAfter, tavernTier, finalBoard } = best.battlegrounds;
  return { id: best.id, startedAt: best.startedAt, heroCardId, placement, rating: ratingAfter, delta: ratingDelta(best), tavernTier, board: finalBoard };
}

function placeGames(games: readonly BattlegroundsGame[], slots: number): BattlegroundsStats['placeGames'] {
  const lanes: BattlegroundsStats['placeGames'] = Array.from({ length: slots }, () => []);
  for (const game of games) {
    const lane = lanes[game.battlegrounds.placement - 1];
    if (lane.length < MAX_PLACE_GAMES) lane.push({ id: game.id, heroCardId: game.battlegrounds.heroCardId });
  }
  return lanes;
}

function heroStats(heroCardId: string, games: BattlegroundsGame[], slots: number, offered: number,
  moves: ReadonlyMap<string, number>, global: BattlegroundsGlobal | null): BattlegroundsHeroStats {
  const rounds = new Map<number, { wins: number; total: number }>();
  for (const game of games) {
    for (const combat of game.battlegrounds.combats) {
      if (combat.turn > COMBAT_TURNS) continue;
      const turn = rounds.get(combat.turn) ?? { wins: 0, total: 0 };
      turn.total += 1;
      if (combat.result === 'win') turn.wins += 1;
      rounds.set(combat.turn, turn);
    }
  }
  const globalHero = global?.heroes.get(heroCardId);
  return {
    heroCardId,
    games: games.length,
    netRating: totalMove(games, moves),
    averagePlacement: average(games.reduce((sum, game) => sum + game.battlegrounds.placement, 0), games.length) ?? 0,
    placements: placementCounts(games, slots),
    combat: [...rounds.entries()].sort(([left], [right]) => left - right)
      .map(([turn, value]) => ({ turn, winrate: rate(value.wins, value.total) ?? 0, rounds: value.total })),
    offered,
    picked: games.filter(game => game.battlegrounds.heroOptions.includes(heroCardId)).length,
    global: globalHero ? {
      averagePlacement: globalHero.averagePlacement,
      pickRatePercent: globalHero.pickRatePercent,
      placementPercent: slots === 8 ? globalHero.placementPercent : null,
      combat: global?.combat.get(heroCardId) ?? null,
    } : null,
  };
}

/**
 * Aggregates Battlegrounds games (newest first) into the account statistics.
 * A hero counts as offered and picked only in games whose client reported the
 * hero choice with that hero among the options, so the pick rate stays within
 * 0–100% and is not diluted by games without that data. One hero's games take
 * `moves` from the whole queue, whose next game may be another hero's.
 */
export function buildBattlegroundsStats(
  games: readonly BattlegroundsGame[],
  options: Pick<BattlegroundsStats, 'period' | 'duos' | 'global'>,
  global: BattlegroundsGlobal | null,
  moves: ReadonlyMap<string, number> = ratingMoves(games),
): Omit<BattlegroundsStats, 'cards'> {
  const slots = options.duos ? 4 : 8;
  const chronological = [...games].sort((left, right) => left.startedAt - right.startedAt);
  const rated = chronological.filter(game => game.battlegrounds.ratingAfter !== null);
  // The rating after a game is sometimes not read in time; the one before the next game then still counts.
  const ratings = chronological.flatMap(game => knownRatings(game.battlegrounds));
  const placements = placementCounts(games, slots);
  const byHero = new Map<string, BattlegroundsGame[]>();
  const offeredByHero = new Map<string, number>();
  for (const game of games) {
    const heroGames = byHero.get(game.battlegrounds.heroCardId);
    if (heroGames) heroGames.push(game);
    else byHero.set(game.battlegrounds.heroCardId, [game]);
    for (const option of new Set(game.battlegrounds.heroOptions)) {
      offeredByHero.set(option, (offeredByHero.get(option) ?? 0) + 1);
    }
  }
  return {
    mode: 'battlegrounds',
    period: options.period,
    duos: options.duos,
    games: games.length,
    summary: {
      highestRating: ratings.length ? Math.max(...ratings) : null,
      currentRating: ratings.at(-1) ?? null,
      ratingChange: totalMove(games, moves),
      averagePlacement: average(games.reduce((sum, game) => sum + game.battlegrounds.placement, 0), games.length),
      placements,
      top4Rate: rate(placements.slice(0, slots / 2).reduce((sum, value) => sum + value, 0), games.length),
      firstPlaces: placements[0] ?? 0,
      timePlayedSeconds: games.reduce((sum, game) => sum + game.durationSeconds, 0),
    },
    ratingSeries: rated.slice(-MAX_SERIES_POINTS).map(game => ({
      id: game.id,
      startedAt: game.startedAt,
      heroCardId: game.battlegrounds.heroCardId,
      placement: game.battlegrounds.placement,
      rating: game.battlegrounds.ratingAfter as number,
      delta: ratingDelta(game),
      anomalyCardId: game.battlegrounds.anomalyCardId,
      tavernTier: game.battlegrounds.tavernTier,
      board: game.battlegrounds.finalBoard,
    })),
    strongest: strongestBoard(games),
    placeGames: placeGames(games, slots),
    heroes: [...byHero.entries()]
      .map(([heroCardId, heroGames]) => heroStats(heroCardId, heroGames, slots, offeredByHero.get(heroCardId) ?? 0, moves, global))
      .sort((left, right) => right.games - left.games || left.averagePlacement - right.averagePlacement),
    recentGames: recentBattlegroundsGames(games),
    global: options.global,
  };
}
