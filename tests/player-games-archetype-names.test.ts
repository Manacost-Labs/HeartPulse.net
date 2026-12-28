import assert from 'node:assert/strict';
import test from 'node:test';
import type { StatisticsEvent } from '../server/modules/playerGames/model/events.js';
import type { ConstructedStats } from '../server/modules/playerGames/model/stats.js';
import type { LoadArchetypeNames } from '../server/modules/playerGames/service/archetypeNames.js';
import { createCabinetService } from '../server/modules/playerGames/service/cabinet.js';
import { createPlayerStatsService } from '../server/modules/playerGames/service/playerStats.js';

// The app sends HSGuru's English archetype names; older versions sent Russian ones (docs/specs/player-game-stats.md).
const NOW = Date.UTC(2026, 11, 28);
const LABELS: Record<string, string> = { 'Zee Shaman': "Граб'Зи Шаман", 'Blood DK': 'Рыцарь смерти Крови' };
const names: LoadArchetypeNames = async () => name => LABELS[name] ?? name;

function event(index: number, archetype: string | null, opponentArchetype: string | null, deckCode?: string): StatisticsEvent {
  return { eventId: `event-${index}`, type: 'constructed_match', schemaVersion: 2, occurredAt: new Date(NOW - index * 3_600_000).toISOString(),
    payload: { format: 'standard', ranked: true, result: index % 2 ? 'win' : 'loss', durationSeconds: 400, turns: 7,
      playerClass: 'DEATHKNIGHT', opponentClass: 'SHAMAN', ...(deckCode ? { deckCode } : {}),
      ...(archetype ? { archetype } : {}), ...(opponentArchetype ? { opponentArchetype } : {}) } };
}
const EVENTS = [event(1, 'Blood DK', 'Zee Shaman'), event(2, null, "Граб'Зи Шаман"), event(3, 'Blood DK', null)];

function services(loadArchetypeNames?: LoadArchetypeNames, constructedArchetypes?: () => Promise<never[]>) {
  const stats = createPlayerStatsService({ loadEvents: () => EVENTS, countEventsByField: () => ({}), now: () => NOW, loadArchetypeNames,
    global: constructedArchetypes ? { constructedArchetypes } : {} });
  return { stats, cabinet: createCabinetService(stats, (_userId, id) => EVENTS.find(item => item.eventId === id) ?? null) };
}
const query = { mode: 'standard', period: 'all', duos: false, mmr: 'TOP_50_PERCENT' } as const;
const everyGame = { mode: 'standard', duos: null, period: 'all', playerClass: null, opponentClass: null, heroCardId: null, deckId: null, page: 1 } as const;

test('one archetype has one name in the statistics, the history and the game, whatever language the app used', async () => {
  const { stats, cabinet } = services(names);
  const answer = await stats.load('user', query, false) as ConstructedStats;
  assert.deepEqual(answer.recentGames.map(game => game.opponentArchetype), ["Граб'Зи Шаман", "Граб'Зи Шаман", null]);
  assert.deepEqual(answer.recentGames.map(game => game.archetype), ['Рыцарь смерти Крови', null, 'Рыцарь смерти Крови']);

  const history = await cabinet.history('user', everyGame);
  assert.deepEqual(history.games.map(game => 'opponentArchetype' in game && game.opponentArchetype), ["Граб'Зи Шаман", "Граб'Зи Шаман", null]);
  const page = await cabinet.game('user', 'event-1');
  assert.ok(page?.game.mode === 'standard');
  assert.equal(page.game.constructed.opponentArchetype, "Граб'Зи Шаман");
  assert.equal(page.game.constructed.archetype, 'Рыцарь смерти Крови');
  // A deck without a code is told apart by its archetype: every reader gives it the same id.
  const [first] = history.games;
  assert.ok('deckId' in first);
  assert.equal(page.game.deckId, first.deckId);
  assert.ok(answer.decks.some(deck => deck.id === first.deckId));
});

test('the comparison with all players still finds the renamed archetype', async () => {
  const { stats } = services(names, async () => [
    { archetype: 'Blood DK', label: null, playerClass: 'DEATHKNIGHT', winrate: 53.5, games: 900 } as never]);
  const answer = await stats.load('user', query, true) as ConstructedStats;
  assert.deepEqual(answer.archetypes.map(row => [row.archetype, row.globalWinrate]), [['Рыцарь смерти Крови', 53.5]]);
});

test('without the dictionary, or when it fails or hangs, the names stay as sent and the page opens', async () => {
  for (const load of [undefined, async () => { throw new Error('down'); }, () => new Promise<never>(() => {})] satisfies Array<LoadArchetypeNames | undefined>) {
    const answer = await services(load).stats.load('user', query, false) as ConstructedStats;
    assert.equal(answer.recentGames[0].opponentArchetype, 'Zee Shaman');
  }
});
