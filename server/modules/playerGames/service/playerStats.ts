import type { BoardCardMeta } from '../../../shared/minionBoard.js';
import type { ArenaRunRecord, PlayerGame, PlayerGameMode } from '../model/game.js';
import type { CountStatisticsEventsByField, GameEventType, LoadStatisticsEvents } from '../model/events.js';
import type { GlobalBattlegroundsHero, GlobalStatisticsSources } from '../model/globalSources.js';
import {
  MAX_STATS_GAMES,
  periodStart,
  type AvailableModes,
  type GlobalAvailability,
  type GlobalMmrFilter,
  type PlayerStats,
  type StatsPeriod,
} from '../model/stats.js';
import { statisticsFromEvent } from '../schema/gameSchema.js';
import { NO_ARCHETYPES, archetypesOf, createArchetypeDictionary, type ArchetypeDictionary, type LoadArchetypeNames } from './archetypeNames.js';
import { buildArenaStats } from './arenaStats.js';
import { countModes } from './availableModes.js';
import { buildBattlegroundsStats, ratingMoves, type BattlegroundsGlobal } from './battlegroundsStats.js';
import { buildConstructedStats } from './constructedStats.js';
import { constructedDeckKey, deckIdOf } from './deckIdentity.js';
import { createResultCache, createTtlCache } from './statsCaches.js';

const GLOBAL_COMBAT_HEROES = 8;
export const EVENT_TYPES: Record<PlayerGameMode, GameEventType[]> = {
  battlegrounds: ['battlegrounds_match'],
  standard: ['constructed_match'],
  wild: ['constructed_match'],
  arena: ['arena_match', 'arena_run'],
};

export type PlayerStatsQuery = { mode: PlayerGameMode; period: StatsPeriod; duos: boolean; mmr: GlobalMmrFilter };
/** Limits an answer to one Battlegrounds hero or one constructed deck (`deckIdOf`), for the cabinet's detail pages. */
export type PlayerStatsScope = { heroCardId?: string; deckId?: string } | null;

export type PlayerStatsDependencies = {
  /** The account's tracker events, newest first (the tracker ingestion repository). */
  loadEvents: LoadStatisticsEvents;
  countEventsByField: CountStatisticsEventsByField;
  global: GlobalStatisticsSources;
  /** Localized names for card ids; missing names fall back to the id on the page. */
  resolveCardNames?: (cardIds: string[]) => Promise<Record<string, string>>;
  /** Printed base stats, rarity and mechanics for Battlegrounds board tokens. */
  resolveCardMeta?: (cardIds: string[]) => Promise<Record<string, BoardCardMeta>>;
  /** The account's web replays of these games (game event id → replay id); read on every answer, never cached. */
  replaysOfGames?: (userId: string, gameIds: string[]) => Record<string, string>;
  /** The site's archetype names; without them the names stay as the app sent them. */
  loadArchetypeNames?: LoadArchetypeNames;
  now?: () => number;
};

const isGame = (read: PlayerGame | ArenaRunRecord): read is PlayerGame => 'mode' in read;

/**
 * The account's newest games (and Arena run records) of these event types
 * since a period start, newest first, at most `MAX_STATS_GAMES` events;
 * `truncated` says the limit was reached. Not cached: callers cache what they derive.
 */
function readStatisticsGames(loadEvents: LoadStatisticsEvents, now: number, userId: string, types: readonly GameEventType[],
  period: StatsPeriod, until: number | null) {
  const since = periodStart(period, until ?? now);
  const games: PlayerGame[] = [];
  const runs: ArenaRunRecord[] = [];
  const events = loadEvents(userId, { types,
    since: since === null ? null : new Date(since).toISOString(), until: until === null ? null : new Date(until).toISOString(),
    limit: MAX_STATS_GAMES, minSchemaVersion: 2 });
  for (const event of events) {
    const read = statisticsFromEvent(event, now);
    if (!read) continue;
    if (isGame(read)) games.push(read);
    else runs.push(read);
  }
  return { games, runs, truncated: events.length >= MAX_STATS_GAMES };
}

function availability(allowed: boolean, loaded: boolean): GlobalAvailability {
  if (!allowed) return 'subscription';
  return loaded ? 'available' : 'unavailable';
}

/** Links «Последние игры» to the account's replays as they are now: an upload or a delete shows at once. */
function withReplays(replays: PlayerStatsDependencies['replaysOfGames'], userId: string, stats: PlayerStats): PlayerStats {
  if (!replays || stats.recentGames.length === 0) return stats;
  const byGame = replays(userId, stats.recentGames.map(game => game.id));
  const recentGames: Array<{ id: string; replayId: string | null }> = stats.recentGames;
  // Same mode, same game shapes: only `replayId` changes.
  return { ...stats, recentGames: recentGames.map(game => ({ ...game, replayId: byGame[game.id] ?? null })) } as PlayerStats;
}

async function attempt<T>(load: (() => Promise<T>) | undefined): Promise<T | null> {
  if (!load) return null;
  try { return await load(); } catch { return null; }
}

function collectBgIds(stats: PlayerStats, boardOnly: boolean): string[] {
  if (stats.mode !== 'battlegrounds') return [];
  const ids = new Set<string>();
  if (!boardOnly) {
    for (const hero of stats.heroes) ids.add(hero.heroCardId);
    for (const game of stats.recentGames) ids.add(game.heroCardId);
  }
  for (const point of stats.ratingSeries) {
    if (!boardOnly) { ids.add(point.heroCardId); if (point.anomalyCardId) ids.add(point.anomalyCardId); }
    for (const minion of point.board) ids.add(minion.cardId);
  }
  return [...ids];
}

async function battlegroundsNames(resolve: PlayerStatsDependencies['resolveCardNames'], stats: PlayerStats): Promise<Record<string, string>> {
  const ids = collectBgIds(stats, false);
  return resolve && ids.length ? await attempt(() => resolve(ids)) ?? {} : {};
}

/**
 * Reads the account's newest tracker events of one mode and period, as games,
 * and aggregates them. Events without the statistics fields are skipped.
 * Paid global comparisons are requested only when the route says the viewer
 * may see them; a failing global source hides comparisons and never fails the page.
 */
export function createPlayerStatsService(dependencies: PlayerStatsDependencies) {
  const now = dependencies.now ?? Date.now;
  const cached = createTtlCache(now);
  const { battlegroundsHeroes, battlegroundsHeroCombat, constructedArchetypes } = dependencies.global;
  const resolveCardNames = dependencies.resolveCardNames;
  const resolveCardMeta = dependencies.resolveCardMeta;

  async function battlegroundsGlobal(query: PlayerStatsQuery, heroCardIds: string[]): Promise<BattlegroundsGlobal | null> {
    const heroes = await attempt(battlegroundsHeroes && (() => cached(`bg:${query.duos}:${query.mmr}`,
      () => battlegroundsHeroes({ duos: query.duos, mmr: query.mmr }))));
    if (!heroes?.length) return null;
    const byCard = new Map<string, GlobalBattlegroundsHero>(heroes.map(hero => [hero.cardId, hero]));
    const combat = new Map<string, Array<{ turn: number; winrate: number }>>();
    await Promise.all(heroCardIds.slice(0, GLOBAL_COMBAT_HEROES).map(async cardId => {
      const hero = byCard.get(cardId);
      if (!hero || !battlegroundsHeroCombat) return;
      const rounds = await attempt(() => cached(`bg-combat:${hero.heroId}:${query.duos}:${query.mmr}`,
        () => battlegroundsHeroCombat(hero.heroId, { duos: query.duos, mmr: query.mmr })));
      if (rounds?.length) combat.set(cardId, rounds);
    }));
    return { heroes: byCard, combat };
  }

  async function boardMeta(stats: PlayerStats): Promise<Record<string, BoardCardMeta> | undefined> {
    if (!resolveCardMeta) return undefined;
    const ids = collectBgIds(stats, true);
    if (!ids.length) return undefined;
    const resolved = await attempt(() => resolveCardMeta(ids));
    return resolved && Object.keys(resolved).length ? resolved : undefined;
  }

  const results = createResultCache(now);
  const dictionary = createArchetypeDictionary(dependencies.loadArchetypeNames);

  return {
    /** Which tabs have data (`countModes`), cached like the statistics; `until` (exclusive) counts only earlier games. */
    availableModes(userId: string, until: number | null = null): AvailableModes {
      const key = `${userId}|modes:${until}`;
      return results.modes(key) ?? results.set(key, countModes(dependencies.countEventsByField, userId, until));
    },

    /** Drops the account's cached answers; the tracker ingestion calls it after storing new events. */
    invalidate(userId: string): void {
      results.drop(userId);
    },

    /**
     * Aggregates are cached per account and query for a few minutes.
     * `until` (exclusive) ends the games and the period windows there instead of now.
     */
    async load(userId: string, query: PlayerStatsQuery, globalAllowed: boolean, until: number | null = null,
      scope: PlayerStatsScope = null): Promise<PlayerStats> {
      const scopeKey = scope ? `:hero=${scope.heroCardId ?? ''}:deck=${scope.deckId ?? ''}` : '';
      const key = `${userId}|${query.mode}:${query.period}:${query.duos}:${query.mmr}:${globalAllowed}:${until}${scopeKey}`;
      let value = results.stats(key);
      if (!value) {
        const archetypes = query.mode === 'standard' || query.mode === 'wild' ? await dictionary() : NO_ARCHETYPES;
        value = await compute(archetypes, userId, query, globalAllowed, until, scope);
        if (archetypes.ready) results.set(key, value);
      }
      return withReplays(dependencies.replaysOfGames, userId, value);
    },

    readGames: (userId: string, types: readonly GameEventType[], period: StatsPeriod, until: number | null = null) =>
      readStatisticsGames(dependencies.loadEvents, now(), userId, types, period, until),

    /** The site's archetype names, for the readers built on this service. */
    dictionary,

    /** Localized card names, or none when the lookup is missing or fails. */
    cardNames: (cardIds: string[]) => attempt(resolveCardNames && (() => resolveCardNames(cardIds))).then(found => found ?? {}),

    /** Board card metadata, or undefined when the lookup is missing or fails. */
    cardMeta: (cardIds: string[]) => attempt(resolveCardMeta && (() => resolveCardMeta(cardIds)))
      .then(found => (found && Object.keys(found).length ? found : undefined)),

    /** The account's web replays of these games (game id → replay id); read live, never cached. */
    replaysOf: (userId: string, gameIds: string[]): Record<string, string> =>
      (dependencies.replaysOfGames && gameIds.length ? dependencies.replaysOfGames(userId, gameIds) : {}),

    /** The service's clock, so readers built on it agree with its cache. */
    now,
  };

  async function compute(archetypes: ArchetypeDictionary, userId: string, query: PlayerStatsQuery, globalAllowed: boolean, until: number | null = null,
    scope: PlayerStatsScope = null): Promise<PlayerStats> {
      const { games, runs } = readStatisticsGames(dependencies.loadEvents, now(), userId, EVENT_TYPES[query.mode], query.period, until);
      if (query.mode === 'battlegrounds') {
        const queueGames = games.filter((game): game is Extract<PlayerGame, { mode: 'battlegrounds' }> =>
          game.mode === 'battlegrounds' && game.battlegrounds.duos === query.duos);
        const bgGames = scope?.heroCardId ? queueGames.filter(game => game.battlegrounds.heroCardId === scope.heroCardId) : queueGames;
        const counts = new Map<string, number>();
        for (const game of bgGames) counts.set(game.battlegrounds.heroCardId, (counts.get(game.battlegrounds.heroCardId) ?? 0) + 1);
        const heroOrder = [...counts.keys()].sort((left, right) => (counts.get(right) ?? 0) - (counts.get(left) ?? 0));
        const globalData = globalAllowed && bgGames.length ? await battlegroundsGlobal(query, heroOrder) : null;
        const stats = buildBattlegroundsStats(bgGames, { period: query.period, duos: query.duos,
          global: { availability: availability(globalAllowed, Boolean(globalData)), mmr: query.mmr } }, globalData, ratingMoves(queueGames));
        const [cards, cardMeta] = await Promise.all([
          battlegroundsNames(resolveCardNames, { ...stats, cards: {} }),
          boardMeta({ ...stats, cards: {} }),
        ]);
        return { ...stats, cards, ...(cardMeta ? { cardMeta } : {}) };
      }
      if (query.mode === 'arena') {
        const arenaGames = games.filter((game): game is Extract<PlayerGame, { mode: 'arena' }> => game.mode === 'arena');
        return buildArenaStats(arenaGames, runs, { period: query.period, global: { availability: 'none' } });
      }
      const format = query.mode;
      const constructedGames = games.filter((game): game is Extract<PlayerGame, { mode: 'standard' | 'wild' }> =>
        game.mode === format && (!scope?.deckId || deckIdOf(constructedDeckKey(game.constructed)) === scope.deckId));
      const globalData = globalAllowed && constructedGames.length
        ? await attempt(constructedArchetypes && (() => cached(`meta:${format}`, () => constructedArchetypes(format))))
        : null;
      return buildConstructedStats(constructedGames, { mode: format, period: query.period,
        global: { availability: availability(globalAllowed, Boolean(globalData?.length)) } },
        globalData, archetypes.naming(archetypesOf(constructedGames)));
  }
}

export type PlayerStatsService = ReturnType<typeof createPlayerStatsService>;
