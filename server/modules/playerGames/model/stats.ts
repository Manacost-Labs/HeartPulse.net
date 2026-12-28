import type { BoardCardMeta } from '../../../shared/minionBoard.js';
import type { BoardMinion, GameResult, HearthstoneClass, LadderRank, PlayerGameMode } from './game.js';

export const STATS_PERIODS = ['all', '7', '30', '90', 'season'] as const;
export type StatsPeriod = typeof STATS_PERIODS[number];

export const GLOBAL_MMR_FILTERS = ['TOP_50_PERCENT', 'TOP_20_PERCENT', 'TOP_5_PERCENT', 'TOP_1_PERCENT'] as const;
export type GlobalMmrFilter = typeof GLOBAL_MMR_FILTERS[number];

/** Newest games a statistics request reads; keeps aggregation bounded for heavy players. */
export const MAX_STATS_GAMES = 5_000;
export const MAX_SERIES_POINTS = 500;
/** Results per deck in `decks[].results`: enough for a trend, small enough for every deck of a period. */
export const MAX_DECK_RESULTS = 30;
/** Games listed one by one in «Последние игры». */
export const MAX_RECENT_GAMES = 50;

/**
 * `available`: the viewer may see paid global statistics and they loaded;
 * `subscription`: global statistics need the section's subscription;
 * `unavailable`: the global source failed or has no data, so comparisons are hidden.
 */
export type GlobalAvailability = 'available' | 'subscription' | 'unavailable' | 'none';

/** `ties` only when there are any: a tie is neither a win nor a loss. */
export type WinLoss = { games: number; wins: number; ties?: number };

/**
 * Which tabs have data (`GET …/game-stats/modes`): readable version 2 games
 * and runs per tab, Standard and Wild apart, and the Battlegrounds games per
 * queue, so the page can open on the queue that has them.
 */
export type AvailableModes = {
  modes: Record<PlayerGameMode, number>;
  battlegroundsQueues: { solo: number; duos: number };
};

/**
 * One game of «Последние игры», newest first. `replayId` is the account's web replay of this game (uploaded from the
 * app with the game's event id), or null; it is filled on every answer, not cached with the statistics.
 */
type RecentGameBase = { id: string; startedAt: number; durationSeconds: number; result: GameResult; turns: number | null; replayId: string | null };
export type RecentConstructedGame = RecentGameBase & {
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  deckName: string | null;
  archetype: string | null;
  opponentArchetype: string | null;
  ranked: boolean;
  rankAfter: LadderRank | null;
  /** The rank the game shows (`gameRank`): after it, else before it; null for a Casual game. */
  rank: LadderRank | null;
};
export type RecentBattlegroundsGame = RecentGameBase & {
  heroCardId: string;
  placement: number;
  ratingAfter: number | null;
  delta: number | null;
  tavernTier: number | null;
  board: BoardMinion[];
};
export type RecentArenaGame = RecentGameBase & {
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  gameNumber: number;
  underground: boolean;
};

export type BattlegroundsHeroStats = {
  heroCardId: string;
  games: number;
  netRating: number | null;
  averagePlacement: number;
  placements: number[];
  combat: Array<{ turn: number; winrate: number; rounds: number }>;
  offered: number;
  picked: number;
  global: {
    averagePlacement: number | null;
    pickRatePercent: number | null;
    placementPercent: number[] | null;
    combat: Array<{ turn: number; winrate: number }> | null;
  } | null;
};

/** Games shown one by one beside each place. */
export const MAX_PLACE_GAMES = 40;

export type StrongestBoard = {
  id: string;
  startedAt: number;
  heroCardId: string;
  placement: number;
  rating: number | null;
  delta: number | null;
  tavernTier: number | null;
  board: BoardMinion[];
};

export type BattlegroundsStats = {
  mode: 'battlegrounds';
  period: StatsPeriod;
  duos: boolean;
  games: number;
  summary: {
    highestRating: number | null;
    currentRating: number | null;
    ratingChange: number | null;
    averagePlacement: number | null;
    placements: number[];
    top4Rate: number | null;
    firstPlaces: number;
    timePlayedSeconds: number;
  };
  ratingSeries: Array<{
    id: string;
    startedAt: number;
    heroCardId: string;
    placement: number;
    rating: number;
    delta: number | null;
    anomalyCardId: string | null;
    tavernTier: number | null;
    board: BoardMinion[];
  }>;
  /** The strongest final board of the answer (`strongestBoard`); null without a saved board and in the public copy. */
  strongest: StrongestBoard | null;
  /** The latest games per place, newest first, at most `MAX_PLACE_GAMES` a place: the lanes of portraits. */
  placeGames: Array<Array<{ id: string; heroCardId: string }>>;
  heroes: BattlegroundsHeroStats[];
  recentGames: RecentBattlegroundsGame[];
  global: { availability: GlobalAvailability; mmr: GlobalMmrFilter };
  cards: Record<string, string>;
  cardMeta?: Record<string, BoardCardMeta>;
};

/** The app's lengths of a game, in turns. */
export const GAME_LENGTHS = [{ from: 1, to: 5 }, { from: 6, to: 7 }, { from: 8, to: 9 }, { from: 10, to: 11 }, { from: 12, to: null }] as const;

export type ConstructedStats = {
  mode: 'standard' | 'wild';
  period: StatsPeriod;
  games: number;
  summary: {
    wins: number;
    losses: number;
    ties: number;
    winrate: number | null;
    rankedGames: number;
    averageDurationSeconds: number | null;
    averageTurns: number | null;
    timePlayedSeconds: number;
    currentRank: LadderRank | null;
    bestRank: LadderRank | null;
    first: WinLoss;
    coin: WinLoss;
    /** The run of equal results the newest games make; a tie is skipped, as in the app. Null without a decided game. */
    streak: { result: 'win' | 'loss'; games: number } | null;
  };
  rankSeries: Array<{ id: string; startedAt: number; result: string; playerClass: HearthstoneClass; rank: LadderRank; value: number }>;
  decks: Array<WinLoss & { key: string;
    /** URL-safe id of the deck for `/me/<format>/decks/<id>/` (`deckIdOf(key)`). */
    id: string; deckCode: string | null; deckName: string | null; archetype: string | null; playerClass: HearthstoneClass; lastPlayedAt: number;
    /** The deck's latest results, oldest first, at most `MAX_DECK_RESULTS`: the deck's win rate line. */
    results: Array<'win' | 'loss' | 'tie'>;
    /** Card ids of the cards the deck is known by (`keyCardsOf`); empty when its code does not read. */
    keyCards: string[] }>;
  archetypes: Array<WinLoss & { archetype: string; playerClass: HearthstoneClass; globalWinrate: number | null }>;
  classes: Array<WinLoss & { playerClass: HearthstoneClass; globalWinrate: number | null }>;
  opponentClasses: Array<WinLoss & { opponentClass: HearthstoneClass }>;
  /** Every game of the answer whose opponent archetype the tracker recognised, by class and archetype, most met first. */
  opponentArchetypes: Array<WinLoss & { opponentArchetype: string; opponentClass: HearthstoneClass }>;
  matchups: Array<WinLoss & { playerClass: HearthstoneClass; opponentClass: HearthstoneClass }>;
  /** Results by the length of a game in turns; every length of `GAME_LENGTHS`, played or not. */
  lengths: Array<WinLoss & { from: number; to: number | null }>;
  recentGames: RecentConstructedGame[];
  global: { availability: GlobalAvailability };
  /** Names of the decks' key cards. */
  cards: Record<string, string>;
};

export type ArenaRun = {
  runId: string;
  playerClass: HearthstoneClass;
  wins: number;
  losses: number;
  games: number;
  startedAt: number;
  lastPlayedAt: number;
  complete: boolean;
  underground: boolean;
  /** The deck of the run's newest game; null when the app sent none, and in the public copy. */
  deckCode: string | null;
  keyCards: string[];
};

/** `averageWins` covers finished runs only. */
export type ArenaKindTotals = { runs: number; averageWins: number | null };

export type ArenaStats = {
  mode: 'arena';
  period: StatsPeriod;
  games: number;
  summary: {
    runs: number;
    /** Over finished runs: the one still being played would pull it down. */
    averageWins: number | null;
    bestRun: ArenaRun | null;
    twelveWinRuns: number;
    /** Runs that won every game their Arena allows: 5 in the regular Arena, 12 in Underground. */
    fullRuns: number;
    /** The two Arenas apart: their runs end at different scores, so one average hides both. */
    byArena: { regular: ArenaKindTotals; underground: ArenaKindTotals };
    wins: number;
    losses: number;
    gameWinrate: number | null;
    timePlayedSeconds: number;
  };
  runs: ArenaRun[];
  classes: Array<{ playerClass: HearthstoneClass; runs: number; averageWins: number | null; games: number; wins: number; ties?: number }>;
  recentGames: RecentArenaGame[];
  global: { availability: GlobalAvailability };
  /** Names of the runs' key cards. */
  cards: Record<string, string>;
};

export type PlayerStats = BattlegroundsStats | ConstructedStats | ArenaStats;

export function rate(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

export function average(total: number, count: number, digits = 2): number | null {
  if (count <= 0) return null;
  const factor = 10 ** digits;
  return Math.round((total / count) * factor) / factor;
}

/** Start of the period in epoch ms; a ranked season starts on the first day of the month (UTC). */
export function periodStart(period: StatsPeriod, now: number): number | null {
  if (period === 'all') return null;
  if (period === 'season') {
    const date = new Date(now);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  }
  return now - Number(period) * 86_400_000;
}
