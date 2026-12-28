import assert from 'node:assert/strict';
import test from 'node:test';
import type { StatisticsEvent } from '../server/modules/playerGames/model/events.js';
import type { ConstructedStats } from '../server/modules/playerGames/model/stats.js';
import type { LoadArchetypeNames } from '../server/modules/playerGames/service/archetypeNames.js';
import { archetypeLabel, distinctArchetypeLabels } from '../server/modules/constructedArchetypes/public.js';
import { createCabinetService } from '../server/modules/playerGames/service/cabinet.js';
import { createPlayerStatsService } from '../server/modules/playerGames/service/playerStats.js';

// The app sends HSGuru's English archetype names; older versions sent Russian ones (docs/specs/player-game-stats.md).
const NOW = Date.UTC(2026, 11, 28);
const LABELS: Record<string, string> = { 'Zee Shaman': "Граб'Зи Шаман", 'Blood DK': 'Рыцарь смерти Крови' };
const labelled = (names: readonly string[]) => new Map(names.map(name => [name, LABELS[name] ?? name]));
const names: LoadArchetypeNames = async () => labelled;

function event(index: number, archetype: string | null, opponentArchetype: string | null, deckCode?: string): StatisticsEvent {
  return { eventId: `event-${index}`, type: 'constructed_match', schemaVersion: 2, occurredAt: new Date(NOW - index * 3_600_000).toISOString(),
    payload: { format: 'standard', ranked: true, result: index % 2 ? 'win' : 'loss', durationSeconds: 400, turns: 7,
      playerClass: 'DEATHKNIGHT', opponentClass: 'SHAMAN', ...(deckCode ? { deckCode } : {}),
      ...(archetype ? { archetype } : {}), ...(opponentArchetype ? { opponentArchetype } : {}) } };
}
const EVENTS = [event(1, 'Blood DK', 'Zee Shaman'), event(2, null, "Граб'Зи Шаман"), event(3, 'Blood DK', null)];

function services(loadArchetypeNames?: LoadArchetypeNames, constructedArchetypes?: () => Promise<never[]>, events = EVENTS) {
  const stats = createPlayerStatsService({ loadEvents: () => events, countEventsByField: () => ({}), now: () => NOW, loadArchetypeNames,
    global: constructedArchetypes ? { constructedArchetypes } : {} });
  return { stats, cabinet: createCabinetService(stats, (_userId, id) => events.find(item => item.eventId === id) ?? null) };
}
const query = { mode: 'standard', period: 'all', duos: false, mmr: 'TOP_50_PERCENT' } as const;
const everyGame = { mode: 'standard', duos: null, period: 'all', playerClass: null, opponentClass: null, heroCardId: null, deckId: null, underground: null, result: null, search: null, timeZone: 'UTC', page: 1 } as const;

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

test('two archetypes the dictionary calls alike stay two rows, each with its own comparison', async () => {
  const translations = { 'summoner mage': 'Маг призыва', 'manastorm mage': 'Маг призыва' };
  const { stats } = services(async () => list => distinctArchetypeLabels(list, name => archetypeLabel(name, translations)), async () => [
    { archetype: 'Summoner Mage', label: 'Маг призыва', playerClass: 'MAGE', winrate: 55, games: 900 } as never,
    { archetype: 'Manastorm Mage', label: 'Маг призыва (Manastorm Mage)', playerClass: 'MAGE', winrate: 44, games: 900 } as never,
  ], [event(1, 'Summoner Mage', null), event(2, 'Summoner Mage', null), event(3, 'Manastorm Mage', null)]);
  const answer = await stats.load('user', query, true) as ConstructedStats;
  assert.equal(new Set(answer.archetypes.map(row => row.archetype)).size, 2);
  assert.deepEqual(answer.archetypes.map(row => [row.games, row.globalWinrate]), [[2, 55], [1, 44]]);
});

test('a slow dictionary is not remembered: the next answer has the names, and deck links never change', async () => {
  let answered = false;
  const { stats, cabinet } = services(() => (answered ? names() : new Promise<never>(() => {})));
  const early = await stats.load('user', query, false) as ConstructedStats;
  assert.equal((await cabinet.history('user', everyGame)).games.length, 3);
  answered = true;
  const later = await stats.load('user', query, false) as ConstructedStats;
  assert.equal(later.recentGames[0].opponentArchetype, "Граб'Зи Шаман");
  const [row] = (await cabinet.history('user', everyGame)).games;
  assert.ok('opponentArchetype' in row && row.opponentArchetype === "Граб'Зи Шаман");
  assert.deepEqual(later.decks.map(deck => deck.id), early.decks.map(deck => deck.id));
  // Once known, the dictionary outlives a later delay.
  answered = false;
  stats.invalidate('user');
  assert.equal((await stats.load('user', query, false) as ConstructedStats).recentGames[0].opponentArchetype, "Граб'Зи Шаман");
});

test('a known dictionary answers at once and is refreshed behind', async () => {
  let load: LoadArchetypeNames = names;
  const { stats } = services(() => load());
  const opponent = async () => {
    stats.invalidate('user');
    return (await stats.load('user', query, false) as ConstructedStats).recentGames[0].opponentArchetype;
  };
  await opponent();
  load = () => new Promise<never>(() => {});
  const started = performance.now();
  assert.equal(await opponent(), "Граб'Зи Шаман");
  assert.ok(performance.now() - started < 1_000, 'the answer did not wait for the refresh');
  load = async () => list => new Map(list.map(name => [name, `${name}, new`]));
  await opponent();
  assert.equal(await opponent(), 'Zee Shaman, new', 'the refreshed dictionary names the next answer');
});

test('Battlegrounds and Arena wait for no dictionary, in the statistics and in the history', async () => {
  const { stats, cabinet } = services(() => new Promise<never>(() => {}));
  const started = performance.now();
  for (const mode of ['battlegrounds', 'arena'] as const) {
    await stats.load('user', { ...query, mode }, false);
    await cabinet.history('user', { ...everyGame, mode });
  }
  assert.ok(performance.now() - started < 1_000);
});

test('the full history names each format on its own, like its statistics page', async () => {
  const wild = (index: number, archetype: string) => {
    const { payload, ...rest } = event(index, archetype, null);
    return { ...rest, payload: { ...payload, format: 'wild' } };
  };
  // The same Russian label for two archetypes is told apart only where both are played.
  const alike: LoadArchetypeNames = async () => list => distinctArchetypeLabels(list,
    name => archetypeLabel(name, { 'summoner mage': 'Маг призыва', 'manastorm mage': 'Маг призыва' }));
  const { cabinet } = services(alike, undefined, [event(1, 'Summoner Mage', null), wild(2, 'Manastorm Mage')]);
  const { games } = await cabinet.history('user', { ...everyGame, mode: null });
  assert.deepEqual(games.map(game => 'archetype' in game && game.archetype), ['Маг призыва', 'Маг призыва']);
});
