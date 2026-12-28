import type { BoardCardMeta } from '../../../shared/minionBoard.js';
import {
  HISTORY_PAGE_SIZE,
  OVERVIEW_LATEST_DECKS,
  OVERVIEW_LATEST_GAMES,
  OVERVIEW_SERIES_POINTS,
  type DeckAnswer,
  type GameDetail,
  type GameHistoryFilters,
  type GameHistoryPage,
  type HistoryGame,
  type StatsOverview,
} from '../model/cabinet.js';
import type { StatisticsEvent } from '../model/events.js';
import type { PlayerGame } from '../model/game.js';
import type { ArenaStats, BattlegroundsStats, ConstructedStats, GlobalMmrFilter, StatsPeriod } from '../model/stats.js';
import { statisticsFromEvent } from '../schema/gameSchema.js';
import { v1Lists } from '../schema/v1Lists.js';
import { NO_ARCHETYPES, archetypesOf, type NameArchetype } from './archetypeNames.js';
import { constructedDeckKey, deckIdOf } from './deckIdentity.js';
import { HISTORY_SOURCES, historyDays, historyRow, matches, searchMatcher, sourceOf, type HistorySource } from './historyRows.js';
import type { PlayerStatsService } from './playerStats.js';

const ROWS_TTL_MS = 5 * 60_000;
/** History rows are ~300 bytes; 5 000 per entry keeps the worst case of this cache near 50 MB. */
const MAX_ROW_ENTRIES = 32;

type HistoryRows = { expiresAt: number; rows: HistoryGame[]; truncated: boolean };
export type LoadStatisticsEvent = (userId: string, eventId: string) => StatisticsEvent | null;

/** Every card id a game page may show, for one name lookup. */
function cardIdsOf(game: PlayerGame, lists: GameDetail['cardLists']): string[] {
  const ids = new Set<string>([...lists.opponentCards, ...lists.finalDeck, ...Object.values(lists.mulligan ?? {}).flat()]);
  if (game.mode === 'battlegrounds') {
    const detail = game.battlegrounds;
    ids.add(detail.heroCardId);
    if (detail.anomalyCardId) ids.add(detail.anomalyCardId);
    for (const minion of detail.finalBoard) ids.add(minion.cardId);
    for (const id of detail.heroOptions) ids.add(id);
    for (const combat of detail.combats) if (combat.opponentHeroCardId) ids.add(combat.opponentHeroCardId);
    for (const offer of detail.offers) for (const id of [...offer.offered, offer.picked]) if (id) ids.add(id);
  } else if (game.mode !== 'arena') {
    for (const id of [game.constructed.heroCardId, game.constructed.opponentHeroCardId]) if (id) ids.add(id);
  }
  return [...ids];
}

function cardListsOf(payload: Record<string, unknown>): GameDetail['cardLists'] {
  const lists = v1Lists(payload) as { playerMulligan?: GameDetail['cardLists']['mulligan']; opponentDeck?: { observedCards?: string[] };
    finalDeckCardIds?: string[] };
  const mulligan = lists.playerMulligan && Object.keys(lists.playerMulligan).length ? lists.playerMulligan : null;
  return { mulligan, opponentCards: lists.opponentDeck?.observedCards ?? [], finalDeck: lists.finalDeckCardIds ?? [] };
}

function battlegroundsOverview(stats: BattlegroundsStats): StatsOverview['battlegrounds'] {
  const { averagePlacement, top4Rate, currentRating, highestRating, ratingChange } = stats.summary;
  return { games: stats.games, averagePlacement, top4Rate, currentRating, highestRating, ratingChange,
    series: stats.ratingSeries.slice(-OVERVIEW_SERIES_POINTS).map(point => ({ startedAt: point.startedAt, rating: point.rating })) };
}

function constructedOverview(stats: ConstructedStats): StatsOverview['standard'] {
  const { wins, winrate, currentRank, bestRank } = stats.summary;
  return { games: stats.games, wins, winrate, currentRank, bestRank,
    series: stats.rankSeries.slice(-OVERVIEW_SERIES_POINTS).map(point => ({ startedAt: point.startedAt, value: point.value, rank: point.rank })) };
}

/** Stored games as the cabinet shows them: one game by its id, and what a page of rows needs beyond the cached list. */
function createGameReader(stats: PlayerStatsService, loadEvent: LoadStatisticsEvent | undefined) {
  /** One stored game of the account, or null for a missing id, another account's event, a run record or an event without statistics. */
  function readGame(userId: string, gameId: string): { event: StatisticsEvent; read: PlayerGame } | null {
    const event = loadEvent?.(userId, gameId);
    const read = event ? statisticsFromEvent(event, stats.now()) : null;
    return event && read && 'mode' in read ? { event, read } : null;
  }

  /** Fills what the rows shown need beyond the cached list: live replay links, final boards, key cards and the names. */
  async function present(userId: string, shown: HistoryGame[]): Promise<Pick<GameHistoryPage, 'games' | 'cards' | 'cardMeta'>> {
    const replays = stats.replaysOf(userId, shown.map(row => row.id));
    const read = shown.map(row => readGame(userId, row.id)?.read ?? null);
    const deckCode = (game: PlayerGame | null) => (game?.mode === 'arena' ? game.arena.deckCode
      : game && game.mode !== 'battlegrounds' ? game.constructed.deckCode : null);
    const keyCards = await stats.deckCards.keyCards(read.map(deckCode));
    const games = shown.map((row, index): HistoryGame => {
      const game = read[index];
      const replayId = replays[row.id] ?? null;
      if (row.mode !== 'battlegrounds') return { ...row, replayId, keyCards: keyCards.of(deckCode(game)) };
      return { ...row, replayId, board: game?.mode === 'battlegrounds' ? game.battlegrounds.finalBoard : [] };
    });
    const minions = [...new Set(games.flatMap(row => (row.mode === 'battlegrounds' ? row.board.map(minion => minion.cardId) : [])))];
    const heroes = [...new Set(games.flatMap(row => (row.mode === 'battlegrounds' ? [row.heroCardId] : [])))];
    const [names, cardMeta] = await Promise.all([stats.cardNames([...heroes, ...minions]), stats.cardMeta(minions)]);
    return { games, cards: { ...names, ...keyCards.names }, ...(cardMeta ? { cardMeta } : {}) };
  }

  return { readGame, present };
}

/**
 * The cabinet's reads on top of the statistics service: the paginated game
 * history, one game, one hero or deck, and the overview. Every read is scoped
 * to the account passed in, which the route takes from the session only.
 */
export function createCabinetService(stats: PlayerStatsService, loadEvent: LoadStatisticsEvent | undefined) {
  const rows = new Map<string, HistoryRows>();

  /** The account's history rows of one source and period, newest first, cached like the statistics answers. */
  async function rowsOf(userId: string, source: HistorySource, period: StatsPeriod) {
    const key = `${userId}|${source}:${period}`;
    const hit = rows.get(key);
    if (hit && hit.expiresAt > stats.now()) return hit;
    const archetypes = source === 'battlegrounds' || source === 'arena' ? NO_ARCHETYPES : await stats.dictionary();
    const { games, truncated } = stats.readGames(userId, HISTORY_SOURCES[source], period);
    // Each format is a list of its own, as on its statistics page: the labels agree with it.
    const inFormat = (format: 'standard' | 'wild') => archetypes.naming(archetypesOf(games.filter(game => game.mode === format)));
    const names = { standard: inFormat('standard'), wild: inFormat('wild') };
    const value = { expiresAt: stats.now() + ROWS_TTL_MS, truncated,
      rows: games.map(game => historyRow(game, game.mode === 'wild' ? names.wild : names.standard)).sort((left, right) => right.startedAt - left.startedAt) };
    if (!archetypes.ready) return value;
    rows.set(key, value);
    if (rows.size > MAX_ROW_ENTRIES) rows.delete(rows.keys().next().value as string);
    return value;
  }

  const { readGame, present } = createGameReader(stats, loadEvent);

  /** The rows the filters leave, newest first. */
  async function filteredRows(rows: HistoryGame[], filters: GameHistoryFilters): Promise<HistoryGame[]> {
    const matching = rows.filter(row => matches(row, filters));
    if (!filters.search) return matching;
    const heroes = [...new Set(matching.flatMap(row => (row.mode === 'battlegrounds' ? [row.heroCardId] : [])))];
    return matching.filter(searchMatcher(filters.search, await stats.cardNames(heroes)));
  }

  return {
    invalidate(userId: string): void {
      for (const key of rows.keys()) if (key.startsWith(`${userId}|`)) rows.delete(key);
    },

    async history(userId: string, filters: GameHistoryFilters): Promise<GameHistoryPage> {
      const source = await rowsOf(userId, sourceOf(filters.mode), filters.period);
      const matching = await filteredRows(source.rows, filters);
      const start = (filters.page - 1) * HISTORY_PAGE_SIZE;
      const page = await present(userId, matching.slice(start, start + HISTORY_PAGE_SIZE));
      return {
        ...page,
        days: historyDays(matching, start, start + HISTORY_PAGE_SIZE, filters.timeZone),
        pagination: { page: filters.page, pageSize: HISTORY_PAGE_SIZE, totalItems: matching.length,
          totalPages: Math.max(1, Math.ceil(matching.length / HISTORY_PAGE_SIZE)) },
        truncated: source.truncated,
      };
    },

    /** One game of this account; null when `readGame` has none. */
    async game(userId: string, gameId: string): Promise<{ game: GameDetail; cards: Record<string, string>; cardMeta?: Record<string, BoardCardMeta> } | null> {
      const found = readGame(userId, gameId);
      if (!found) return null;
      const { event, read } = found;
      const constructed = read.mode === 'standard' || read.mode === 'wild';
      const name = (constructed ? await stats.dictionary() : NO_ARCHETYPES).naming(archetypesOf([read]));
      const cardLists = cardListsOf(event.payload);
      const replayId = stats.replaysOf(userId, [read.id])[read.id] ?? null;
      const base = { id: read.id, startedAt: read.startedAt, durationSeconds: read.durationSeconds, result: read.result, turns: read.turns,
        replayId, cardLists };
      const game: GameDetail = read.mode === 'battlegrounds' ? { ...base, mode: 'battlegrounds', battlegrounds: read.battlegrounds }
        : read.mode === 'arena' ? { ...base, mode: 'arena', arena: read.arena }
          : { ...base, mode: read.mode, deckId: deckIdOf(constructedDeckKey(read.constructed)), constructed: { ...read.constructed,
            archetype: read.constructed.archetype && name(read.constructed.archetype),
            opponentArchetype: read.constructed.opponentArchetype && name(read.constructed.opponentArchetype) } };
      const boardIds = read.mode === 'battlegrounds' ? [...new Set(read.battlegrounds.finalBoard.map(minion => minion.cardId))] : [];
      const [cards, cardMeta] = await Promise.all([
        stats.cardNames(cardIdsOf(read, cardLists)),
        boardIds.length ? stats.cardMeta(boardIds) : Promise.resolve(undefined),
      ]);
      return { game, cards, ...(cardMeta ? { cardMeta } : {}) };
    },

    async hero(userId: string, query: { period: StatsPeriod; duos: boolean; mmr: GlobalMmrFilter }, heroCardId: string, globalAllowed: boolean) {
      const answer = await stats.load(userId, { mode: 'battlegrounds', ...query }, globalAllowed, null, { heroCardId }) as BattlegroundsStats;
      // The page names the hero from `cards` even when the filters leave none of its games, so the answer cannot name it.
      const cards = answer.cards[heroCardId] ? answer.cards : { ...answer.cards, ...await stats.cardNames([heroCardId]) };
      return { ...answer, cards, hero: answer.heroes.find(hero => hero.heroCardId === heroCardId) ?? null };
    },

    async deck(userId: string, query: { mode: 'standard' | 'wild'; period: StatsPeriod }, deckId: string, globalAllowed: boolean): Promise<DeckAnswer> {
      const answer = await stats.load(userId, { ...query, duos: false, mmr: 'TOP_50_PERCENT' }, globalAllowed, null,
        { deckId }) as ConstructedStats;
      const deck = answer.decks.find(item => item.id === deckId) ?? null;
      return { ...answer, deck, cardList: await stats.deckCards.list(deck?.deckCode ?? null) };
    },

    /** Every mode in short; no paid comparison, so one answer serves every viewer of the account. */
    async overview(userId: string, period: StatsPeriod): Promise<StatsOverview> {
      const load = (mode: 'battlegrounds' | 'standard' | 'wild' | 'arena', duos = false) =>
        stats.load(userId, { mode, period, duos, mmr: 'TOP_50_PERCENT' }, false);
      const [solo, duos, standard, wild, arena, all] = await Promise.all([
        load('battlegrounds'), load('battlegrounds', true), load('standard'), load('wild'), load('arena'),
        rowsOf(userId, 'all', period),
      ]) as [BattlegroundsStats, BattlegroundsStats, ConstructedStats, ConstructedStats, ArenaStats, HistoryRows];
      // The newest game of the period is the newest of all; only an empty period has to look further back.
      const newest = all.rows[0] ?? (period === 'all' ? undefined : (await rowsOf(userId, 'all', 'all')).rows[0]);
      const decks = [...standard.decks.map(deck => ({ ...deck, format: 'standard' as const })), ...wild.decks.map(deck => ({ ...deck, format: 'wild' as const }))]
        .sort((left, right) => right.lastPlayedAt - left.lastPlayedAt).slice(0, OVERVIEW_LATEST_DECKS);
      const latest = await present(userId, all.rows.slice(0, OVERVIEW_LATEST_GAMES));
      const { runs, averageWins, gameWinrate, bestRun } = arena.summary;
      return {
        period,
        battlegrounds: battlegroundsOverview(solo),
        duos: battlegroundsOverview(duos),
        standard: constructedOverview(standard),
        wild: constructedOverview(wild),
        arena: { runs, games: arena.games, averageWins, gameWinrate, bestRun },
        latestGames: latest.games,
        latestDecks: decks,
        lastGameAt: newest?.startedAt ?? null,
        cards: { ...standard.cards, ...wild.cards, ...latest.cards },
        ...(latest.cardMeta ? { cardMeta: latest.cardMeta } : {}),
      };
    },
  };
}

export type CabinetService = ReturnType<typeof createCabinetService>;
