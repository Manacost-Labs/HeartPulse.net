import type { BoardCardMeta } from '../../../shared/minionBoard.js';
import type { ArenaDetail, BattlegroundsDetail, BoardMinion, ConstructedDetail, GameResult, HearthstoneClass, LadderRank, PlayerGameMode } from './game.js';
import type { DeckListCard } from './deckCards.js';
import type { ArenaRun, ConstructedStats, StatsPeriod } from './stats.js';

/** Games of one page of `GET /account/games`. */
export const HISTORY_PAGE_SIZE = 20;
/** Games of every mode in «Последние игры» of the overview. */
export const OVERVIEW_LATEST_GAMES = 10;
/** Points per line in the overview: enough for a trend at a glance. */
export const OVERVIEW_SERIES_POINTS = 100;
/** «Последние колоды» of the overview. */
export const OVERVIEW_LATEST_DECKS = 3;
/** The longest text of the history's search. */
export const MAX_SEARCH_LENGTH = 60;

// The same three patterns as shared/playerCabinetIds.ts (the Next proxy) and the client's cabinetIds.ts: a module may
// not import the top-level shared directory, so each runtime keeps a copy and tests/player-cabinet-ids.test.ts holds
// them equal.
/** A Battlegrounds hero's card id. */
export const HERO_CARD_ID_PATTERN = /^[A-Za-z0-9_]{2,64}$/;
/** `deckIdOf()`: a 16-character base64url digest. */
export const DECK_ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;
/** A tracker event id (UUID), the id of a game. */
export const GAME_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Filters of the game history; `null` means «any». `duos` applies to Battlegrounds only, `underground` to Arena. */
export type GameHistoryFilters = {
  mode: PlayerGameMode | null;
  duos: boolean | null;
  period: StatsPeriod;
  playerClass: HearthstoneClass | null;
  opponentClass: HearthstoneClass | null;
  heroCardId: string | null;
  deckId: string | null;
  underground: boolean | null;
  result: 'win' | 'loss' | null;
  /** Words looked for in the hero, deck, archetype and class names of a game. */
  search: string | null;
  /** The viewer's time zone, for the days of the list; UTC when absent. */
  timeZone: string;
  page: number;
};

type HistoryGameBase = {
  id: string;
  startedAt: number;
  durationSeconds: number;
  result: GameResult;
  turns: number | null;
  /** The account's live web replay of this game, looked up on every answer. */
  replayId: string | null;
};

/**
 * One row of the history: what a list needs to show and filter a game, never its full detail. The final `board` and the
 * deck's `keyCards` are read for the rows of an answer only; the cached rows keep them empty.
 */
export type HistoryGame =
  | HistoryGameBase & { mode: 'battlegrounds'; heroCardId: string; placement: number; duos: boolean; ratingAfter: number | null;
    delta: number | null; tavernTier: number | null; board: BoardMinion[] }
  | HistoryGameBase & { mode: 'standard' | 'wild'; playerClass: HearthstoneClass; opponentClass: HearthstoneClass; deckId: string;
    deckName: string | null; archetype: string | null; opponentArchetype: string | null; ranked: boolean; rankAfter: LadderRank | null;
    /** The rank the game shows (`gameRank`): after it, else before it; null for Casual. */
    rank: LadderRank | null; keyCards: string[] }
  | HistoryGameBase & { mode: 'arena'; playerClass: HearthstoneClass; opponentClass: HearthstoneClass; runId: string; gameNumber: number;
    underground: boolean; keyCards: string[] };

/** One day of the page's games over the whole filtered history, also when the page shows only a part of the day. */
export type HistoryDay = { day: string; games: number; wins: number; losses: number; averagePlacement: number | null };

export type GameHistoryPage = {
  days: HistoryDay[];
  games: HistoryGame[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  /** True when the newest 5 000 games were read: older games are not in `totalItems`. */
  truncated: boolean;
  /** Names of the heroes, minions and key cards on this page (card id → name); missing names fall back to the art. */
  cards: Record<string, string>;
  /** What the boards of the page need to draw their minions. */
  cardMeta?: Record<string, BoardCardMeta>;
};

/** The v1 card lists stored with the game: card ids only. */
export type GameCardLists = {
  mulligan: { initial?: string[]; kept?: string[]; replaced?: string[]; after?: string[] } | null;
  opponentCards: string[];
  finalDeck: string[];
};

/** One game in full, for `/me/games/<id>/`. */
export type GameDetail = HistoryGameBase & { cardLists: GameCardLists } & (
  | { mode: 'battlegrounds'; battlegrounds: BattlegroundsDetail }
  | { mode: 'standard' | 'wild'; deckId: string; constructed: ConstructedDetail }
  | { mode: 'arena'; arena: ArenaDetail });

/** `GET /account/games/<id>`: the game, its decks as lists and the way to the games around it. */
export type GameAnswer = {
  game: GameDetail;
  /** Cheapest card first; empty in Battlegrounds, without a readable code and while the card data does not answer. */
  decks: { own: DeckListCard[]; opponent: DeckListCard[] };
  previousId: string | null;
  nextId: string | null;
  /** Every game of the Arena run, oldest first; empty in the other modes. */
  run: Array<{ id: string; opponentClass: HearthstoneClass; result: GameResult }>;
  cards: Record<string, string>;
  cardMeta?: Record<string, BoardCardMeta>;
};

type OverviewBattlegrounds = {
  games: number;
  averagePlacement: number | null;
  top4Rate: number | null;
  currentRating: number | null;
  highestRating: number | null;
  ratingChange: number | null;
  /** Oldest first, at most `OVERVIEW_SERIES_POINTS`. */
  series: Array<{ startedAt: number; rating: number }>;
};
type OverviewConstructed = {
  games: number;
  wins: number;
  winrate: number | null;
  currentRank: LadderRank | null;
  bestRank: LadderRank | null;
  series: Array<{ startedAt: number; value: number; rank: LadderRank }>;
};

/** `GET /account/game-stats/overview`: every mode in short, from the same cached answers as the mode pages. */
export type StatsOverview = {
  period: StatsPeriod;
  battlegrounds: OverviewBattlegrounds;
  duos: OverviewBattlegrounds;
  standard: OverviewConstructed;
  wild: OverviewConstructed;
  arena: { runs: number; games: number; averageWins: number | null; gameWinrate: number | null; bestRun: ArenaRun | null };
  /** The newest games of every mode, newest first. */
  latestGames: HistoryGame[];
  /** The decks played last, newest first, over both formats. */
  latestDecks: Array<ConstructedStats['decks'][number] & { format: 'standard' | 'wild' }>;
  /** The newest game of the whole history, whatever the period: tells whether the app still sends games. */
  lastGameAt: number | null;
  cards: Record<string, string>;
  cardMeta?: Record<string, BoardCardMeta>;
};

/** The constructed answer limited to one deck; `deck` is null when it has no games in the filters, `cardList` empty when its code does not read. */
export type DeckAnswer = ConstructedStats & { deck: ConstructedStats['decks'][number] | null; cardList: DeckListCard[] };
