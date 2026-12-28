import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerIsFresh, bindCabinetCache, keptAnswer, loadAnswer, SessionChangedError, watchCabinetSession,
} from '../src/modules/playerStats/api/cabinetCache';
import { cabinetNeighbours, cabinetPageRequests, latestFilters, prepareAnswers } from '../src/modules/playerStats/api/cabinetRequests';
import { GameStatsSignedOutError } from '../src/modules/playerStats/api/gameStatsApi';
import { cabinetPath, cabinetQuery, parseCabinetPath, periodQuery, type CabinetPage } from '../src/modules/playerStats/model/cabinetRoutes';

const GAME_ID = '0b1c2d3e-4f50-4a61-8b72-9c83ad94be05';
const PAGES: CabinetPage[] = [
  { section: 'overview' }, { section: 'battlegrounds' }, { section: 'battlegrounds', heroCardId: 'BG31_HERO_006' },
  { section: 'standard' }, { section: 'wild', deckId: 'AbCdEf0123456789' }, { section: 'arena' },
  { section: 'games' }, { section: 'games', gameId: GAME_ID },
];
const urls = (page: CabinetPage, duos = false) => cabinetPageRequests(page, latestFilters({ period: '30' }), duos).map(request => request.url);

test('an address is read back as the page that wrote it; anything else is not a page of the section', () => {
  for (const page of PAGES) assert.deepEqual(parseCabinetPath(cabinetPath(page)), page);
  for (const path of ['/', '/meta/', '/me/nothing/', '/me/games/1/', `/me/games/${GAME_ID}/more/`, '/me/arena/x/',
    '/me/standard/decks/', '/me/standard/heroes/AbCdEf0123456789/', '/me/battlegrounds/decks/BG31_HERO_006/']) {
    assert.equal(parseCabinetPath(path), null, path);
  }
});

test('only the period goes along to another section', () => {
  for (const period of ['7', '30', '90', 'season', 'all'] as const) {
    assert.equal(periodQuery(cabinetQuery({ period, mode: 'arena', page: 2 })), cabinetQuery({ period }));
  }
  assert.equal(periodQuery('?period=31'), '');
  assert.equal(periodQuery(null), '');
});

test('a page is prepared through the addresses it loads', () => {
  assert.deepEqual(urls({ section: 'overview' }), ['/api/account/game-stats/overview?period=30']);
  assert.equal(urls({ section: 'standard' }).length, 2);
  assert.match(urls({ section: 'battlegrounds' })[0], /mode=battlegrounds&period=30&duos=0/);
  assert.match(urls({ section: 'battlegrounds' }, true)[0], /duos=1/);
  assert.match(urls({ section: 'games', gameId: GAME_ID })[0], new RegExp(`/api/account/games/${GAME_ID}`));
});

test('the neighbours are the sections with games in the same period, then the other periods', () => {
  const modes = { battlegrounds: 0, standard: 4, wild: 0, arena: 0 };
  const next = cabinetNeighbours({ section: 'overview' }, latestFilters({ period: '30' }), modes, false).map(request => request.url);
  assert.ok(next[0].includes('mode=standard') && next[0].includes('period=30'));
  assert.ok(!next.some(url => url.includes('battlegrounds') || url.includes('arena')));
  assert.equal(next.filter(url => url.startsWith('/api/account/game-stats/overview')).length, 4);
});

test('an answer is loaded once for everyone who waits for it and stays after a failed refresh', async () => {
  bindCabinetCache('first');
  let loads = 0;
  const load = async () => { loads += 1; return 'answer'; };
  assert.deepEqual(await Promise.all([loadAnswer('key', load), loadAnswer('key', load)]), ['answer', 'answer']);
  assert.equal(loads, 1);
  assert.equal(answerIsFresh('key'), true);
  assert.equal(answerIsFresh('key', Date.now() + 61_000), false);
  await assert.rejects(loadAnswer('key', async () => { throw new Error('offline'); }));
  assert.equal(keptAnswer('key'), 'answer');
});

test('another account sees nothing of the previous one, not even an answer that arrives late', async () => {
  bindCabinetCache('first');
  let finish: (value: string) => void = () => undefined;
  const late = loadAnswer('late', () => new Promise<string>(resolve => { finish = resolve; }));
  bindCabinetCache('second');
  finish('of the first session');
  await assert.rejects(late, SessionChangedError);
  assert.equal(keptAnswer('late'), null);
  assert.equal(keptAnswer('key'), null);
});

test('a session changed in another tab empties the cache, refuses the answer on its way and asks for a check once', async () => {
  let tag = 'tagA';
  let checks = 0;
  const stop = watchCabinetSession(() => tag, () => { checks += 1; });
  // Asked for with the session tag, before the server named the account: it stays once the account is confirmed.
  await loadAnswer('early', async () => 'of A');
  bindCabinetCache('A');
  assert.equal(keptAnswer('early'), 'of A');
  let finish: (value: string) => void = () => undefined;
  const late = loadAnswer('late', () => new Promise<string>(resolve => { finish = resolve; }));
  tag = 'tagB';
  finish('of B');
  await assert.rejects(late, SessionChangedError);
  assert.equal(keptAnswer('early'), null);
  assert.equal(keptAnswer('late'), null);
  assert.equal(answerIsFresh('early'), false);
  await Promise.resolve();
  assert.equal(checks, 1);
  // The same account under a new tag starts empty as well.
  await loadAnswer('between', async () => 'of B');
  tag = 'tagA2';
  bindCabinetCache('A');
  assert.equal(keptAnswer('between'), null);
  stop();
});

test('an ended session leaves no kept answer behind', async () => {
  bindCabinetCache('A');
  await loadAnswer('one', async () => 1);
  await loadAnswer('two', async () => 2);
  await assert.rejects(loadAnswer('one', async () => { throw new GameStatsSignedOutError(); }), GameStatsSignedOutError);
  assert.equal(keptAnswer('one'), null);
  assert.equal(keptAnswer('two'), null);
});

test('a session the server ended is checked once even while the browser keeps its tag', async () => {
  let checks = 0;
  const stop = watchCabinetSession(() => 'same', () => { checks += 1; });
  bindCabinetCache('A');
  const refused = () => assert.rejects(loadAnswer(`refused-${Math.random()}`, async () => { throw new GameStatsSignedOutError(); }), GameStatsSignedOutError);
  await Promise.all([refused(), refused()]);
  assert.equal(checks, 1);
  // The check finds the same account: another refusal must not start a loop of checks.
  bindCabinetCache('A');
  await refused();
  assert.equal(checks, 1);
  // A sign-in after the confirmed guest is a new session.
  bindCabinetCache(null);
  bindCabinetCache('A');
  await refused();
  assert.equal(checks, 2);
  stop();
});

test('preparation skips kept answers and stops at the first failure', async context => {
  bindCabinetCache('third');
  const asked: string[] = [];
  context.mock.method(globalThis, 'fetch', async (url: string) => {
    asked.push(url);
    return new Response('{}', { status: url === '/b' ? 429 : 200 });
  });
  const request = (url: string) => ({ url, parse: (payload: unknown) => payload });
  await prepareAnswers([request('/a')]);
  await prepareAnswers([request('/a'), request('/b'), request('/c')]);
  assert.deepEqual(asked, ['/a', '/b']);
  await prepareAnswers([request('/d')], () => true);
  assert.equal(asked.length, 2);
});
