import type { Application, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { BoardCardMeta } from '../shared/minionBoard.js';
import { decodeDeckCardCounts, deckCardDbfIds } from '../deckCardData.js';
import {
  createCabinetRouter,
  createCabinetService,
  createPlayerStatsRouter,
  createPlayerStatsService,
  createYearReviewRouter,
  readPlayerGames,
  type PlayerGame,
  type ResolveCards,
  type ResolveDeckCards,
  type CountStatisticsEventsByField,
  type GlobalStatisticsSources,
  type GlobalStatsEntitlement,
  type LoadArchetypeNames,
  type LoadStatisticsEvent,
  type LoadStatisticsEvents,
} from '../modules/playerGames/public.js';

type RegisterPlayerGamesDependencies = {
  app: Application;
  /** The tracker ingestion repository's readers: the statistics never read its table directly. */
  loadEvents: LoadStatisticsEvents;
  countEventsByField: CountStatisticsEventsByField;
  /** One event of the account by id, for the game page; without it every game answers 404. */
  loadEvent?: LoadStatisticsEvent;
  userAuth: (request: Request) => { id: string } | null;
  hasEntitlement: (request: Request, entitlement: GlobalStatsEntitlement) => Promise<boolean>;
  global: GlobalStatisticsSources;
  /** The site's archetype dictionary, for names the app sends in English. */
  loadArchetypeNames?: LoadArchetypeNames;
  resolveCardNames?: (cardIds: string[]) => Promise<Record<string, string>>;
  resolveCardMeta?: (cardIds: string[]) => Promise<Record<string, BoardCardMeta>>;
  /** Deck dbf ids → card ids, for the year in review's top cards. */
  resolveCardIds?: (dbfIds: number[]) => Promise<Record<number, string>>;
  /** Deck dbf ids → card id, name, cost and rarity, for the decks' key cards; without it the decks show none. */
  resolveDeckCards?: ResolveDeckCards;
  resolveCards?: ResolveCards;
  /** The account's web replays of its games, for links in «Последние игры». */
  replaysOfGames?: (userId: string, gameIds: string[]) => Record<string, string>;
  setPrivateNoStore: (response: Response) => void;
  /** The account behind a public profile while it shows its statistics (`findPublicStatsOwner`). */
  resolvePublicStatsOwner?: (publicProfileId: string) => string | null;
  environment?: NodeJS.ProcessEnv;
};

/** Each statistics request may aggregate up to 5 000 events, so it is limited before any work starts. */
export function registerPlayerGamesRateLimit(app: Application): void {
  app.use('/api/account/game-stats', rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false }));
  // The cabinet's history reads up to 5 000 events per filter change, like a statistics answer.
  app.use('/api/account/games', rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false }));
  // A path pattern, not a regular expression: Express matches it case-insensitively like the routes themselves.
  app.use('/api/profiles/:publicProfileId/game-stats', rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false }));
  app.use('/api/profiles/:publicProfileId/year', rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false }));
}

/**
 * The account statistics stay off until `PLAYER_STATS_ENABLED=1`: no desktop
 * client sends version 2 events yet (docs/decisions/2026-10-23-tracker-events-schema-v2.md).
 * While off, the routes answer 404 and the account page shows no section.
 * Returns the cache invalidation the tracker ingestion calls after storing events.
 */
/** The account's games for readers outside the statistics pages (chat commands); empty while the statistics are off. */
export type ReadAccountGames = (userId: string, window: { since: number; until: number; limit: number }) => PlayerGame[];

export function registerPlayerGames(dependencies: RegisterPlayerGamesDependencies): { invalidate: (userId: string) => void; readGames: ReadAccountGames } {
  const environment = dependencies.environment ?? process.env;
  if (environment.PLAYER_STATS_ENABLED !== '1') return { invalidate: () => {}, readGames: () => [] };
  const service = createPlayerStatsService({
    loadEvents: dependencies.loadEvents,
    countEventsByField: dependencies.countEventsByField,
    global: dependencies.global,
    loadArchetypeNames: dependencies.loadArchetypeNames,
    resolveCardNames: dependencies.resolveCardNames,
    resolveCardMeta: dependencies.resolveCardMeta,
    replaysOfGames: dependencies.replaysOfGames,
    readDeckCards: decodeDeckCardCounts,
    resolveDeckCards: dependencies.resolveDeckCards,
    resolveCards: dependencies.resolveCards,
  });
  dependencies.app.use('/api', createPlayerStatsRouter({
    userAuth: dependencies.userAuth,
    hasEntitlement: dependencies.hasEntitlement,
    service,
    setPrivateNoStore: dependencies.setPrivateNoStore,
    resolvePublicStatsOwner: dependencies.resolvePublicStatsOwner,
  }));
  const cabinet = createCabinetService(service, dependencies.loadEvent);
  dependencies.app.use('/api', createCabinetRouter({ userAuth: dependencies.userAuth, hasEntitlement: dependencies.hasEntitlement,
    cabinet, setPrivateNoStore: dependencies.setPrivateNoStore }));
  const yearReview = dependencies.resolvePublicStatsOwner ? createYearReviewRouter({
    loadEvents: dependencies.loadEvents,
    resolvePublicStatsOwner: dependencies.resolvePublicStatsOwner,
    readDeckCardIds: deckCardDbfIds,
    archetypeDictionary: service.dictionary,
    resolveCardNames: dependencies.resolveCardNames,
    resolveCardIds: dependencies.resolveCardIds,
    flag: environment.YEAR_REVIEW_ENABLED,
  }) : null;
  if (yearReview) dependencies.app.use('/api', yearReview);
  return {
    invalidate: userId => {
      service.invalidate(userId);
      cabinet.invalidate(userId);
      yearReview?.invalidate(userId);
    },
    readGames: (userId, window) => readPlayerGames(dependencies.loadEvents, userId, window, Date.now()),
  };
}
