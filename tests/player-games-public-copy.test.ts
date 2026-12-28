import assert from 'node:assert/strict';
import test from 'node:test';
import type { StatisticsEvent } from '../server/modules/playerGames/model/events.js';
import type { ArenaStats, BattlegroundsStats } from '../server/modules/playerGames/model/stats.js';
import { createCabinetService } from '../server/modules/playerGames/service/cabinet.js';
import { createPlayerStatsService } from '../server/modules/playerGames/service/playerStats.js';
import { createPublicStatsReader } from '../server/modules/playerGames/service/publicStats.js';

// What the owner sees and a visitor of `/id/<n>/` does not (docs/specs/player-game-stats.md).
const NOW = Date.UTC(2026, 11, 28, 12);
const DECK = 'AAECAR8GmacHmqcHm6cHhesHn/YHqYcIDKmfBM6bB7TAB9faB9vaB8XwB4D2B5z2B532B572B6SBCNGICAAA';
const event = (eventId: string, hoursAgo: number, type: string, payload: Record<string, unknown>): StatisticsEvent =>
  ({ eventId, type, schemaVersion: 2, occurredAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(), payload }) as StatisticsEvent;
const bg = (id: string, hoursAgo: number, minion: string, attack: number, ratingAfter: number | null) => event(id, hoursAgo, 'battlegrounds_match', {
  durationSeconds: 1200, heroCardId: 'BG20_HERO_242', placement: 2, tavernTier: 5, ...(ratingAfter === null ? {} : { ratingBefore: 6000, ratingAfter }),
  finalBoard: { minions: [{ cardId: minion, attack, health: 10, golden: false }] },
});
const EVENTS = [
  bg('unrated-game', 48, 'BG_STRONG', 90, null),
  bg('rated-game', 72, 'BG_SHOWN', 10, 6040),
  event('arena-game', 50, 'arena_match', { durationSeconds: 600, result: 'win', runId: 'arena-run-0001', playerClass: 'PALADIN',
    opponentClass: 'ROGUE', gameNumber: 1, deckCode: DECK }),
];

function service(events = EVENTS) {
  const reads: Array<string | null> = [];
  const stats = createPlayerStatsService({
    loadEvents: (_userId, query) => {
      if (query.types.length > 1 && query.types.includes('constructed_match')) reads.push(query.since);
      return events.filter(item => query.types.includes(item.type as never) && (!query.since || item.occurredAt >= query.since));
    },
    countEventsByField: () => ({}), global: {}, now: () => NOW,
    resolveCardNames: async ids => Object.fromEntries(ids.map(id => [id, `name:${id}`])),
    resolveCardMeta: async ids => Object.fromEntries(ids.map(id => [id, { tier: 1 }])),
    readDeckCards: () => [{ dbfId: 1, count: 2 }, { dbfId: 2, count: 1 }],
    resolveDeckCards: async ids => Object.fromEntries(ids.map(id => [id, { cardId: `CARD_${id}`, name: `карта ${id}`, cost: id, legendary: false }])),
  });
  return { stats, reads, cabinet: createCabinetService(stats, (_userId, id) => events.find(item => item.eventId === id) ?? null) };
}
const query = (mode: 'battlegrounds' | 'arena') => ({ mode, period: 'all', duos: false, mmr: 'TOP_50_PERCENT' }) as const;

test('the owner sees the board of a game without a rating; the public copy has neither it nor its cards', async () => {
  const { stats } = service();
  const own = await stats.load('user', query('battlegrounds'), false) as BattlegroundsStats;
  assert.deepEqual(own.recentGames.map(game => [game.id, game.tavernTier, game.board[0].cardId]),
    [['unrated-game', 5, 'BG_STRONG'], ['rated-game', 5, 'BG_SHOWN']]);
  assert.equal(own.strongest?.id, 'unrated-game');
  assert.equal(own.placeGames[1].length, 2);
  assert.equal(own.cards.BG_STRONG, 'name:BG_STRONG');

  const shown = await createPublicStatsReader(stats).load('user', query('battlegrounds')) as BattlegroundsStats;
  assert.deepEqual([shown.strongest, shown.placeGames, shown.recentGames], [null, [], []]);
  assert.deepEqual(Object.keys(shown.cards).sort(), ['BG20_HERO_242', 'BG_SHOWN'], 'the shown board keeps its names');
  assert.deepEqual(Object.keys(shown.cardMeta ?? {}), ['BG_SHOWN']);
  assert.doesNotMatch(JSON.stringify(shown), /BG_STRONG|unrated-game|rated-game/);
});

test('a public Arena run shows neither its deck code nor its cards', async () => {
  const { stats } = service();
  const own = await stats.load('user', query('arena'), false) as ArenaStats;
  assert.equal(own.runs[0].deckCode, DECK);
  const shown = await createPublicStatsReader(stats).load('user', query('arena')) as ArenaStats;
  assert.deepEqual([shown.runs[0].deckCode, shown.runs[0].keyCards, shown.cards], [null, [], {}]);
  assert.doesNotMatch(JSON.stringify(shown), /arena-run-0001|arena-game|CARD_|AAECAR8/);
});

test('the overview reads the whole history once, and beyond the period only when the period is empty', async () => {
  const all = service();
  const newest = Date.parse(EVENTS[0].occurredAt);
  assert.equal((await all.cabinet.overview('user', 'all')).lastGameAt, newest);
  assert.equal(all.reads.length, 1);

  const week = service();
  assert.equal((await week.cabinet.overview('user', '7')).lastGameAt, newest);
  assert.equal(week.reads.length, 1);

  const old = service([bg('old-game', 24 * 60, 'BG_SHOWN', 10, 6040)]);
  const overview = await old.cabinet.overview('user', '7');
  assert.deepEqual([overview.latestGames.length, overview.lastGameAt], [0, NOW - 60 * 86_400_000]);
  assert.equal(old.reads.length, 2);
});
