import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { registerPlayerGames, registerPlayerGamesRateLimit } from '../server/app/registerPlayerGames.js';
import { historyFilters } from '../server/modules/playerGames/routes/cabinetRoutes.js';
import { createSqliteTrackerEventRepository, initializeTrackerEventRepository } from '../server/modules/trackerIngestion/public.js';
import { validateStatisticsPayload } from '../server/modules/playerGames/public.js';

// The cabinet API (docs/specs/player-game-stats.md#cabinet-api) as composition mounts it.
const DAY_MS = 86_400_000;
// The service runs on the real clock, so games are placed relative to today: day 1 is nine days ago, day 9 yesterday.
const TODAY = Math.floor(Date.now() / DAY_MS) * DAY_MS;
const database = new DatabaseSync(':memory:');
database.exec('PRAGMA foreign_keys = ON; CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users(id) VALUES (\'user-1\'), (\'user-2\');');
initializeTrackerEventRepository(() => database);
const repository = createSqliteTrackerEventRepository(() => database);
// A code the site can read; the short ones in the games below have no cards.
const READABLE_DECK = 'AAECAR8GmacHmqcHm6cHhesHn/YHqYcIDKmfBM6bB7TAB9faB9vaB8XwB4D2B5z2B532B572B6SBCNGICAAA';
const replayLinks: Record<string, string> = {};

const app = express();
registerPlayerGamesRateLimit(app);
const registered = registerPlayerGames({
  app,
  environment: { PLAYER_STATS_ENABLED: '1' },
  loadEvents: repository.listEvents,
  countEventsByField: repository.countEventsByField,
  loadEvent: repository.getEvent,
  userAuth: request => (request.headers.cookie === 'session=1' ? { id: 'user-1' } : request.headers.cookie === 'session=2' ? { id: 'user-2' } : null),
  hasEntitlement: async () => false,
  global: {},
  resolveCardNames: async ids => Object.fromEntries(ids.map(id => [id, `name:${id}`])),
  // Every card is known: the odd dbf ids are legendary and the cost grows with the id.
  resolveDeckCards: async dbfIds => Object.fromEntries(dbfIds.map(dbfId => [dbfId,
    { cardId: `CARD_${dbfId}`, name: `карта ${dbfId}`, cost: dbfId % 11, legendary: dbfId % 2 === 1 }])),
  resolveCards: async ids => Object.fromEntries(ids.filter(id => id !== 'constructor').map((id, index) => [id, { cardId: id, name: `name:${id}`, cost: index, legendary: false }])),
  replaysOfGames: (userId, ids) => (userId === 'user-1' ? Object.fromEntries(ids.flatMap(id => (replayLinks[id] ? [[id, replayLinks[id]]] : []))) : {}),
  setPrivateNoStore: response => response.set('Cache-Control', 'private, no-store'),
});
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});
const address = server.address();
assert.ok(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;

/** Stores events the way the tracker ingestion does: through the statistics validation. */
function store(userId: string, events: Array<{ type: string; occurredAt: string; payload: Record<string, unknown> }>): string[] {
  const stored = events.map(item => {
    const checked = validateStatisticsPayload(item.type, 2, item.payload, { occurredAt: item.occurredAt, now: Date.now() });
    assert.ok(checked.ok && !checked.warning, `${item.type} must be valid: ${JSON.stringify(checked)}`);
    return { eventId: randomUUID(), type: item.type, schemaVersion: 2, occurredAt: item.occurredAt, payload: checked.payload } as never;
  });
  repository.acknowledge(userId, stored, Date.now());
  registered.invalidate(userId);
  return stored.map((event: { eventId: string }) => event.eventId);
}
const at = (day: number, hour = 12) => new Date(TODAY - (10 - day) * DAY_MS + hour * 3_600_000).toISOString();
const bg = (day: number, heroCardId: string, placement: number, duos = false) => ({ type: 'battlegrounds_match', occurredAt: at(day), payload: {
  durationSeconds: 1200, heroCardId, placement, duos, ratingBefore: 6000, ratingAfter: 6000 + (5 - placement) * 10,
  finalBoard: { minions: [{ cardId: 'BG25_008', attack: 10, health: 12, golden: false }] }, combats: [{ turn: 1, result: 'win' }],
} });
const ranked = (day: number, format: 'standard' | 'wild', deckCode: string, result: string, opponentClass = 'MAGE') => ({
  type: 'constructed_match', occurredAt: at(day, 15), payload: {
    format, ranked: true, result, durationSeconds: 500, turns: 8, playerClass: 'DEATHKNIGHT', opponentClass, deckCode,
    rankBefore: { starLevel: 40, stars: 1 }, rankAfter: { starLevel: 40, stars: 2 },
    playerMulligan: { initial: ['CARD_A', 'CARD_B'], kept: ['CARD_A'] }, opponentDeck: { observedCards: ['CARD_X', 'constructor'] }, finalDeckCardIds: ['CARD_B', 'CARD_A', 'CARD_B'],
  } });
const arena = (game: number, result: string) => ({ type: 'arena_match', occurredAt: at(5, 10 + game), payload: {
  durationSeconds: 600, result, runId: 'arena-run-0001', playerClass: 'PALADIN', opponentClass: 'ROGUE', gameNumber: game, deckCode: READABLE_DECK,
} });

const get = (path: string, cookie = 'session=1') => fetch(`${origin}/api${path}`, { headers: { cookie } });
const json = async (path: string, cookie = 'session=1') => {
  const response = await get(path, cookie);
  assert.equal(response.status, 200, `${path} answers 200`);
  return response.json();
};

try {
  const [soloWin, , duosGame] = store('user-1', [bg(1, 'BG20_HERO_242', 1), bg(2, 'BG22_HERO_000', 7), bg(2, 'BG20_HERO_242', 2, true)]);
  const [standardGame] = store('user-1', [ranked(4, 'standard', 'AAECAfHhBAA=', 'win'), ranked(6, 'standard', 'AAECAZICAA==', 'loss', 'ROGUE'),
    ranked(7, 'wild', 'AAEBAZICAA==', 'win')]);
  const [arenaFirst] = store('user-1', [arena(1, 'win'), arena(2, 'loss')]);
  const [runRecord] = store('user-1', [{ type: 'arena_run', occurredAt: at(5, 20),
    payload: { runId: 'arena-run-0001', playerClass: 'PALADIN', wins: 1, losses: 3, complete: true } }]);
  const [otherGame] = store('user-2', [bg(4, 'BG20_HERO_242', 1)]);
  replayLinks[standardGame] = 'Ab3dE5gH9k';

  // Session only, never cached.
  for (const path of ['/account/games', `/account/games/${soloWin}`, '/account/game-stats/overview',
    '/account/game-stats/battlegrounds/heroes/BG20_HERO_242', '/account/game-stats/standard/decks/AAAAAAAAAAAAAAAA']) {
    const response = await get(path, '');
    assert.equal(response.status, 401, path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store', path);
  }

  // Unknown values and impossible combinations are 400.
  for (const query of ['period=year', 'mode=mercenaries', 'mode=standard&hero=BG20_HERO_242', 'mode=battlegrounds&class=MAGE',
    'page=0', 'page=abc', 'duos=1&mode=arena', 'deck=short', 'deck=AAAAAAAAAAAAAAAA&hero=BG20_HERO_242', 'class=NOBODY',
    'underground=2', 'underground=1&mode=standard', 'result=tie', 'tz=Europe/Berlin&tz=UTC', `tz=${'a'.repeat(65)}`, 'tz=a%20b', `search=${'я'.repeat(61)}`]) {
    assert.equal((await get(`/account/games?${query}`)).status, 400, query);
  }
  assert.equal((await get('/account/game-stats/overview?period=year')).status, 400);
  assert.equal((await get('/account/game-stats/arena/decks/AAAAAAAAAAAAAAAA')).status, 400);
  assert.equal((await get('/account/game-stats/standard/decks/bad')).status, 400);
  assert.equal((await get('/account/game-stats/battlegrounds/heroes/BG20_HERO_242?duos=2')).status, 400);
  assert.deepEqual(historyFilters({ hero: 'BG20_HERO_242' }), { mode: 'battlegrounds', duos: null, period: 'all', playerClass: null,
    opponentClass: null, heroCardId: 'BG20_HERO_242', deckId: null, underground: null, result: null, search: null, timeZone: 'UTC', page: 1 }, 'a hero implies Battlegrounds');

  // History: own games of every mode, newest first, no run records, no other account's games.
  const all = await json('/account/games');
  assert.equal(all.pagination.totalItems, 8);
  assert.deepEqual(all.games.map((game: { startedAt: number }) => game.startedAt),
    [...all.games.map((game: { startedAt: number }) => game.startedAt)].sort((left: number, right: number) => right - left));
  assert.ok(!all.games.some((game: { id: string }) => game.id === runRecord || game.id === otherGame));
  assert.equal(all.truncated, false);
  assert.equal(all.games.find((game: { id: string }) => game.id === standardGame).replayId, 'Ab3dE5gH9k');
  assert.deepEqual(all.games.find((game: { id: string }) => game.id === standardGame).rank, { starLevel: 40, stars: 2, legendRank: null });
  assert.equal(all.cards.BG20_HERO_242, 'name:BG20_HERO_242', 'hero names of the page');

  assert.equal((await json('/account/games?mode=battlegrounds')).pagination.totalItems, 3);
  assert.deepEqual((await json('/account/games?mode=battlegrounds&duos=1')).games.map((game: { id: string }) => game.id), [duosGame]);
  assert.equal((await json('/account/games?hero=BG20_HERO_242')).pagination.totalItems, 2);
  assert.equal((await json('/account/games?mode=standard')).pagination.totalItems, 2);
  assert.equal((await json('/account/games?mode=wild')).pagination.totalItems, 1);
  assert.equal((await json('/account/games?opponentClass=ROGUE')).pagination.totalItems, 3, 'constructed and Arena opponents');
  assert.equal((await json('/account/games?mode=arena&class=PALADIN')).pagination.totalItems, 2);
  assert.equal((await json('/account/games?period=7')).pagination.totalItems, 5, 'the period counts back from now');

  // Results, the two Arenas and words of the hero, deck or class names.
  const ids = async (query: string) => (await json(`/account/games?${query}`)).games.map((game: { id: string }) => game.id);
  assert.equal((await ids('result=loss')).length, 3, 'a place below the top half, a lost ranked game and a lost Arena game');
  assert.equal((await ids('underground=0')).length, 2, 'the filter implies Arena');
  assert.equal((await ids('underground=1')).length, 0);
  assert.deepEqual(await ids(`search=${encodeURIComponent('hero_000')}`), await ids('hero=BG22_HERO_000'), 'a hero by name');
  assert.equal((await ids(`search=${encodeURIComponent('рыцарь МАГ')}&mode=standard`)).length, 1, 'every word, any case');
  assert.equal((await ids(`search=${encodeURIComponent('нет такого')}`)).length, 0);

  // The page's days are summed over the whole filtered history, in the viewer's time zone.
  assert.deepEqual(all.days.map((day: { games: number }) => day.games), [1, 1, 2, 1, 2, 1]);
  assert.deepEqual(all.days[2], { day: at(5).slice(0, 10), games: 2, wins: 1, losses: 1, averagePlacement: null });
  assert.deepEqual(all.days[4], { day: at(2).slice(0, 10), games: 2, wins: 0, losses: 0, averagePlacement: 4.5 });
  assert.equal((await json('/account/games?mode=standard&tz=Pacific/Kiritimati')).days[1].day, at(5).slice(0, 10), '15:00 UTC is the next day at +14');
  // The browser sends its zone unasked: one the server does not know costs UTC days, not the history.
  for (const zone of ['Etc/Unknown', 'Nowhere/City', 'UTC']) {
    assert.equal((await json(`/account/games?mode=standard&tz=${zone}`)).days[1].day, at(4).slice(0, 10), zone);
  }

  // A row shows its final board, or the cards its deck is known by.
  const row = (id: string) => all.games.find((game: { id: string }) => game.id === id);
  assert.equal(row(soloWin).board[0].cardId, 'BG25_008');
  assert.equal(all.cards.BG25_008, 'name:BG25_008', 'minion names of the boards');
  assert.deepEqual(row(standardGame).keyCards, [], 'an unreadable code has no cards');
  assert.equal(row(arenaFirst).keyCards.length, 6);
  assert.ok(row(arenaFirst).keyCards.every((cardId: string) => all.cards[cardId]?.startsWith('карта ')));

  // Decks are addressed by their URL-safe id.
  const standard = await json('/account/game-stats?mode=standard');
  const deck = standard.decks.find((row: { deckCode: string }) => row.deckCode === 'AAECAfHhBAA=');
  assert.match(deck.id, /^[A-Za-z0-9_-]{16}$/);
  const deckGames = await json(`/account/games?deck=${deck.id}`);
  assert.deepEqual(deckGames.games.map((game: { id: string }) => game.id), [standardGame]);
  assert.equal(deckGames.games[0].deckId, deck.id);

  const deckStats = await json(`/account/game-stats/standard/decks/${deck.id}`);
  assert.equal(deckStats.games, 1);
  assert.equal(deckStats.deck.id, deck.id);
  assert.equal(deckStats.summary.winrate, 100);
  assert.deepEqual(deckStats.cardList, [], 'an unreadable code has no list');
  const noDeck = await json('/account/game-stats/standard/decks/AAAAAAAAAAAAAAAA');
  assert.equal(noDeck.games, 0);
  assert.equal(noDeck.deck, null);

  store('user-2', [ranked(5, 'wild', READABLE_DECK, 'win')]);
  const [readable] = (await json('/account/game-stats?mode=wild', 'session=2')).decks;
  const { cardList } = await json(`/account/game-stats/wild/decks/${readable.id}`, 'session=2');
  assert.equal(cardList.reduce((sum: number, card: { count: number }) => sum + card.count, 0), 30);
  assert.deepEqual(cardList.map((card: { cost: number }) => card.cost), cardList.map((card: { cost: number }) => card.cost).sort((left: number, right: number) => left - right));
  assert.ok(readable.keyCards.every((cardId: string) => cardList.some((card: { cardId: string }) => card.cardId === cardId)));

  // One hero: the mode answer limited to that hero.
  const hero = await json('/account/game-stats/battlegrounds/heroes/BG20_HERO_242');
  assert.equal(hero.games, 1, 'Solo only by default');
  assert.equal(hero.hero.heroCardId, 'BG20_HERO_242');
  assert.deepEqual(hero.heroes.map((row: { heroCardId: string }) => row.heroCardId), ['BG20_HERO_242']);
  assert.equal((await json('/account/game-stats/battlegrounds/heroes/BG20_HERO_242?duos=1')).games, 1);
  assert.equal((await json('/account/game-stats/battlegrounds/heroes/BG99_HERO_999')).hero, null);
  // The hero is named even when the filters leave none of its games.
  const emptyHero = await json('/account/game-stats/battlegrounds/heroes/BG20_HERO_242?period=7');
  assert.equal(emptyHero.games, 0);
  assert.equal(emptyHero.cards.BG20_HERO_242, 'name:BG20_HERO_242');
  assert.equal((await json('/account/game-stats/battlegrounds/heroes/BG99_HERO_999')).cards.BG99_HERO_999, 'name:BG99_HERO_999');

  // Pagination: 20 per page.
  store('user-1', Array.from({ length: 22 }, (_, index) => arena(3 + (index % 5), 'win')));
  const firstPage = await json('/account/games?mode=arena');
  assert.deepEqual(firstPage.pagination, { page: 1, pageSize: 20, totalItems: 24, totalPages: 2 });
  const secondPage = await json('/account/games?mode=arena&page=2');
  assert.equal(secondPage.games.length, 4);
  assert.equal(secondPage.games.at(-1).id, arenaFirst, 'the oldest game is last');
  assert.deepEqual(secondPage.days[0], firstPage.days.at(-1), 'a day over two pages has one sum on both');
  assert.equal(secondPage.days[0].games, 24);
  assert.equal((await json('/account/games?mode=arena&page=9')).games.length, 0);

  // One game: own only; a stranger's, a missing, a malformed id and a run record all answer the same 404.
  const game = await json(`/account/games/${standardGame}`);
  assert.equal(game.game.mode, 'standard');
  assert.equal(game.game.replayId, 'Ab3dE5gH9k');
  assert.equal(game.game.deckId, deck.id);
  assert.deepEqual(game.game.cardLists, { mulligan: { initial: ['CARD_A', 'CARD_B'], kept: ['CARD_A'] }, opponentCards: ['CARD_X', 'constructor'], finalDeck: ['CARD_B', 'CARD_A', 'CARD_B'] });
  assert.equal(game.cards.CARD_X, 'name:CARD_X');
  assert.deepEqual(game.decks, { own: [{ cardId: 'CARD_B', name: 'name:CARD_B', cost: 0, legendary: false, count: 2 },
    { cardId: 'CARD_A', name: 'name:CARD_A', cost: 1, legendary: false, count: 1 }],
  opponent: [{ cardId: 'CARD_X', name: 'name:CARD_X', cost: 0, legendary: false, count: 1 }] }, 'an unreadable code leaves the cards the app listed');
  assert.deepEqual([game.previousId, game.nextId, game.run], [all.games[all.games.indexOf(row(standardGame)) + 1].id, arenaFirst, []], 'the games of any mode played before and after');
  assert.equal((await json(`/account/games/${soloWin}`)).previousId, null, 'the first game');
  assert.equal((await json(`/account/games/${(await json('/account/games')).games[0].id}`)).nextId, null, 'the newest game');
  const arenaGame = await json(`/account/games/${arenaFirst}`);
  assert.deepEqual(arenaGame.run.slice(0, 1), [{ id: arenaFirst, opponentClass: 'ROGUE', result: 'win' }], 'the run from its first game');
  assert.equal(arenaGame.run.length, 24);
  assert.equal(arenaGame.decks.own.reduce((sum: number, card: { count: number }) => sum + card.count, 0), 30);
  const bgGame = await json(`/account/games/${soloWin}`);
  assert.equal(bgGame.game.battlegrounds.finalBoard[0].cardId, 'BG25_008');
  for (const id of [otherGame, randomUUID(), runRecord, 'not-an-id']) {
    const response = await get(`/account/games/${id}`);
    assert.equal(response.status, 404, id);
    assert.deepEqual(await response.json(), { error: 'Игра не найдена' });
  }
  assert.equal((await get(`/account/games/${otherGame}`, 'session=2')).status, 200, 'its owner reads it');

  // Overview: every mode in short and the newest games of all modes.
  const overview = await json('/account/game-stats/overview');
  assert.equal(overview.battlegrounds.games, 2);
  assert.equal(overview.duos.games, 1);
  assert.equal(overview.standard.games, 2);
  assert.equal(overview.standard.winrate, 50);
  assert.equal(overview.wild.games, 1);
  assert.equal(overview.arena.games, 24);
  assert.equal(overview.latestGames.length, 10);
  assert.ok(overview.latestGames.every((row: { mode: string }) => ['battlegrounds', 'standard', 'wild', 'arena'].includes(row.mode)));
  assert.deepEqual(overview.battlegrounds.series.map((point: { rating: number }) => point.rating), [6040, 5980]);
  assert.equal(overview.standard.series.length, 2);
  assert.deepEqual(overview.latestDecks.map((item: { format: string }) => item.format), ['wild', 'standard', 'standard'], 'the decks played last');
  assert.equal(overview.lastGameAt, Date.parse(at(7, 15)));
  assert.equal((await json('/account/game-stats/overview?period=7')).lastGameAt, overview.lastGameAt, 'whatever the period');

  // A new upload shows at once.
  store('user-1', [bg(9, 'BG20_HERO_242', 3)]);
  assert.equal((await json('/account/games?mode=battlegrounds')).pagination.totalItems, 4);
  assert.equal((await json('/account/game-stats/overview')).battlegrounds.games, 3);

  // Same limit as the statistics: 120 requests a minute per address.
  let limited = 0;
  for (let index = 0; index < 121; index += 1) if ((await get('/account/games?mode=wild')).status === 429) limited += 1;
  assert.ok(limited >= 1, 'the history is rate limited');
} finally {
  server.close();
  database.close();
}
