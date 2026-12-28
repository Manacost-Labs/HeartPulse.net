/**
 * Client view of the cabinet API (docs/specs/player-game-stats.md#cabinet-api).
 * The server owns every number; these types only describe its answers.
 */
import type { BoardCardMeta } from '../../../shared/ui/minionBoardModel';
import type {
  ArenaStats,
  BattlegroundsStats,
  BoardMinion,
  ConstructedStats,
  HearthstoneClass,
  HeroStats,
  LadderRank,
  PlayerStatsMode,
  StatsPeriod,
} from './stats';

type HistoryGameBase = {
  id: string;
  startedAt: number;
  durationSeconds: number;
  result: 'win' | 'loss' | 'tie';
  turns: number | null;
  replayId: string | null;
};

export type HistoryGame =
  | HistoryGameBase & { mode: 'battlegrounds'; heroCardId: string; placement: number; duos: boolean; ratingAfter: number | null;
    delta: number | null; tavernTier?: number | null;
    /** The final board, absent from servers before it existed, like the key cards of the other modes. */
    board?: BoardMinion[] }
  | HistoryGameBase & { mode: 'standard' | 'wild'; playerClass: HearthstoneClass; opponentClass: HearthstoneClass; deckId: string;
    deckName: string | null; archetype: string | null; opponentArchetype: string | null; ranked: boolean; rankAfter: LadderRank | null;
    /** The rank the game shows: after it, else before it; null for Casual. An older server sends only `rankAfter`. */
    rank?: LadderRank | null; keyCards?: string[] }
  | HistoryGameBase & { mode: 'arena'; playerClass: HearthstoneClass; opponentClass: HearthstoneClass; runId: string; gameNumber: number;
    underground: boolean; keyCards?: string[] };

/** A day of the shown games, summed over the whole filtered history; `day` is `2026-12-28` in the viewer's time zone. */
export type HistoryDay = { day: string; games: number; wins: number; losses: number; averagePlacement: number | null };

export type GameHistoryPage = {
  games: HistoryGame[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  truncated: boolean;
  /** Absent from servers before it existed: the list then has no days. */
  days?: HistoryDay[];
  cards: Record<string, string>;
  cardMeta?: Record<string, BoardCardMeta>;
};

export type GameCardLists = {
  mulligan: { initial?: string[]; kept?: string[]; replaced?: string[]; after?: string[] } | null;
  opponentCards: string[];
  finalDeck: string[];
};

export type BattlegroundsGameDetail = {
  heroCardId: string;
  placement: number;
  duos: boolean;
  ratingBefore: number | null;
  ratingAfter: number | null;
  anomalyCardId: string | null;
  races: string[];
  tavernTier: number | null;
  finalBoard: BoardMinion[];
  combats: Array<{ turn: number; result: 'win' | 'loss' | 'tie'; damageDealt: number; damageTaken: number; opponentHeroCardId: string | null }>;
  heroOptions: string[];
  offers: Array<{ turn: number; kind: string; offered: string[]; picked: string | null }>;
};

export type ConstructedGameDetail = {
  ranked: boolean;
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  heroCardId: string | null;
  opponentHeroCardId: string | null;
  deckCode: string | null;
  deckName: string | null;
  archetype: string | null;
  opponentArchetype: string | null;
  wentFirst: boolean | null;
  rankBefore: LadderRank | null;
  rankAfter: LadderRank | null;
};

export type ArenaGameDetail = {
  runId: string;
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  gameNumber: number;
  winsBefore: number | null;
  lossesBefore: number | null;
  underground: boolean;
  wentFirst: boolean | null;
  deckCode: string | null;
};

export type GameDetail = HistoryGameBase & { cardLists: GameCardLists } & (
  | { mode: 'battlegrounds'; battlegrounds: BattlegroundsGameDetail }
  | { mode: 'standard' | 'wild'; deckId: string; constructed: ConstructedGameDetail }
  | { mode: 'arena'; arena: ArenaGameDetail });

export type ArenaRunGame = { id: string; opponentClass: HearthstoneClass; result: 'win' | 'loss' | 'tie' };
/** One game's page; what follows `game` is absent from servers before it existed. */
export type GameDetailAnswer = { game: GameDetail;
  /** Cheapest card first; empty when the code does not read or the app sent no cards. */
  decks?: { own: DeckListCard[]; opponent: DeckListCard[] };
  previousId?: string | null; nextId?: string | null;
  /** Every game of the Arena run, oldest first. */
  run?: ArenaRunGame[];
  cards: Record<string, string>; cardMeta?: Record<string, BoardCardMeta> };

export type OverviewBattlegrounds = {
  games: number;
  averagePlacement: number | null;
  top4Rate: number | null;
  currentRating: number | null;
  highestRating: number | null;
  ratingChange: number | null;
  series: Array<{ startedAt: number; rating: number }>;
};

export type OverviewConstructed = {
  games: number;
  wins: number;
  winrate: number | null;
  currentRank: LadderRank | null;
  bestRank: LadderRank | null;
  series: Array<{ startedAt: number; value: number; rank: LadderRank }>;
};

export type OverviewDeck = ConstructedStats['decks'][number] & { format: 'standard' | 'wild' };

export type StatsOverview = {
  period: StatsPeriod;
  battlegrounds: OverviewBattlegrounds;
  duos: OverviewBattlegrounds;
  standard: OverviewConstructed;
  wild: OverviewConstructed;
  arena: { runs: number; games: number; averageWins: number | null; gameWinrate: number | null; bestRun: ArenaStats['summary']['bestRun'] };
  latestGames: HistoryGame[];
  /** The decks played last, over both formats. */
  latestDecks?: OverviewDeck[];
  /** The newest game of the whole history, whatever the period. */
  lastGameAt?: number | null;
  cards: Record<string, string>;
  cardMeta?: Record<string, BoardCardMeta>;
};

export type DeckListCard = { cardId: string; name: string; cost: number; legendary: boolean; count: number };

/** The Battlegrounds answer limited to one hero; `hero` is null when it has no games in the filters. */
export type HeroStatsAnswer = BattlegroundsStats & { hero: HeroStats | null };
/** The constructed answer limited to one deck; `deck` is null when it has no games in the filters. */
export type DeckStatsAnswer = ConstructedStats & { deck: ConstructedStats['decks'][number] | null;
  /** The whole deck, cheapest card first; empty when its code does not read. */
  cardList?: DeckListCard[] };

export type { PlayerStatsMode };
