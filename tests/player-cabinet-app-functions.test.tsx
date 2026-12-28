import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { historyUrl, loadCabinetModes } from '../src/modules/playerStats/api/cabinetApi';
import { bindCabinetCache, dropAnswersOf, keptAnswer, loadAnswer } from '../src/modules/playerStats/api/cabinetCache';
import { gameStatsUrl } from '../src/modules/playerStats/api/gameStatsApi';
import type { HistoryGame } from '../src/modules/playerStats/model/cabinet';
import { battlegroundsGamesAsHistory } from '../src/modules/playerStats/model/cabinetBattlegrounds';
import { gamesAreStale, historyDayGroups, historyFilters, historyMode, historyModePatch, historyNarrowed } from '../src/modules/playerStats/model/cabinetGames';
import { cabinetQuery, parseCabinetFilters } from '../src/modules/playerStats/model/cabinetRoutes';
import { sortWinrateRows, winrateBreakdowns } from '../src/modules/playerStats/model/constructedCabinet';
import { formatHistoryDay } from '../src/modules/playerStats/model/format';
import { heroCombatRate, heroGamesLimit } from '../src/modules/playerStats/model/heroTable';
import { ARENA_STATS_FIXTURE, HISTORY_FIXTURE } from '../src/modules/playerStats/ui/cabinet/cabinetGamesFixtures';
import { BATTLEGROUNDS_STATS_FIXTURE } from '../src/modules/playerStats/ui/cabinet/cabinetBattlegroundsFixtures';
import { LATEST_GAMES_FIXTURE, OVERVIEW_FIXTURE } from '../src/modules/playerStats/ui/cabinet/cabinetFixtures';
import { BLOOD_DK_ID, CONSTRUCTED_FIXTURE, DECK_FIXTURE } from '../src/modules/playerStats/ui/cabinet/constructed/constructedFixtures';

// The functions of the desktop app the site repeats: boards, key cards, days, search, splits.
// The components import their stylesheets; Node has no loader for them (same stub as player-cabinet-ui).
register('data:text/javascript,export async function load(url, context, next) { return url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context); }');
const { CabinetProvider } = await import('../src/modules/playerStats/ui/cabinet/CabinetContext');
const { CabinetOverviewBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetOverviewPage');
const { CabinetBattlegroundsBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetBattlegroundsPage');
const { CabinetArenaBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetArenaPage');
const { CabinetHistoryBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetHistoryPage');
const { CabinetHistoryFilters } = await import('../src/modules/playerStats/ui/cabinet/CabinetHistoryFilters');
const { CabinetConstructedBody } = await import('../src/modules/playerStats/ui/cabinet/constructed/CabinetConstructedPage');
const { CabinetDeckBody } = await import('../src/modules/playerStats/ui/cabinet/constructed/CabinetDeckPage');

const all = parseCabinetFilters('');
const DAY = 86_400_000;
const noGames = { data: null, status: 'loading', retry: () => undefined };
const inCabinet = (element: React.ReactNode) => renderToStaticMarkup(
  <CabinetProvider value={{ modes: { battlegrounds: 24, standard: 64, wild: 3, arena: 40 }, queues: null }}>{element}</CabinetProvider>);

test('the Arena, the result and the search live in the address and only where they apply', () => {
  const address = '?mode=arena&underground=1&result=win&search=%D0%BC%D0%B0%D0%B3';
  const filters = parseCabinetFilters(address);
  assert.deepEqual([filters.underground, filters.result, filters.search], [true, 'win', 'маг']);
  assert.equal(cabinetQuery(filters), address);
  assert.equal(parseCabinetFilters('?underground=2&result=tie&search=%20%20').underground, null);
  assert.equal(cabinetQuery(parseCabinetFilters('?underground=2&result=tie&search=%20%20')), '');
  assert.equal(parseCabinetFilters(`?search=${'а'.repeat(90)}`).search?.length, 60);
  assert.equal(historyMode(parseCabinetFilters('?underground=0')), 'arena');
  assert.equal(historyFilters(parseCabinetFilters('?mode=standard&underground=1&result=loss')).underground, null);
  const kept = { ...filters, ...historyModePatch(filters, 'standard') };
  assert.deepEqual([kept.underground, kept.result, kept.search], [null, 'win', 'маг']);
  assert.equal(historyNarrowed(parseCabinetFilters('?result=loss')) && historyNarrowed(parseCabinetFilters('?search=a')), true);
});

test('the history asks for the days of the viewer, Arena for one of the two', context => {
  const zone = (timeZone: string) => context.mock.method(Intl, 'DateTimeFormat', () => ({ resolvedOptions: () => ({ timeZone }) }));
  const moscow = zone('Europe/Moscow');
  assert.equal(historyUrl(all), '/api/account/games?tz=Europe%2FMoscow');
  assert.equal(historyUrl({ page: 2 }), '/api/account/games?page=2&tz=Europe%2FMoscow');
  moscow.mock.restore();
  const utc = zone('UTC');
  assert.equal(historyUrl(all), '/api/account/games');
  utc.mock.restore();
  const arena = { mode: 'arena', period: 'all', duos: false, mmr: 'TOP_50_PERCENT' } as const;
  assert.match(gameStatsUrl({ ...arena, underground: false }), /mode=arena.*underground=0/);
  assert.doesNotMatch(gameStatsUrl(arena), /underground/);
});

test('games stand under their day with the sum of the whole day', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const games = [at(28, 9), at(27, 22), at(27, 1)].map((startedAt, index) => ({ ...LATEST_GAMES_FIXTURE[index], startedAt })) as HistoryGame[];
  const days = [{ day: '2026-12-28', games: 1, wins: 0, losses: 0, averagePlacement: 2 },
    { day: '2026-12-27', games: 5, wins: 3, losses: 2, averagePlacement: null }];
  assert.deepEqual(historyDayGroups({ games, days })?.map(group => [group.day, group.games.length, group.summary?.games]),
    [['2026-12-28', 1, 1], ['2026-12-27', 2, 5]]);
  assert.equal(historyDayGroups({ games }), null, 'an older server sends no days');
  const now = at(28, 12);
  assert.deepEqual(['2026-12-28', '2026-12-27', '2026-12-26', '2025-12-26'].map(day => formatHistoryDay(day, now)),
    ['Сегодня', 'Вчера', 'суббота, 26 декабря', '26 декабря 2025 г.']);
  const html = renderToStaticMarkup(<CabinetHistoryBody filters={all} onPage={() => undefined}
    history={{ ...HISTORY_FIXTURE, games, days, pagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 1 } }} />);
  assert.match(html, /<p>1 игра, среднее место 2,0<\/p>/);
  assert.match(html, /<p>5 игр, 3–2<\/p>/);
});

test('the history filters offer the result and the search, and the Arenas inside Arena only', () => {
  const controls = (search: string) => renderToStaticMarkup(
    <CabinetHistoryFilters filters={parseCabinetFilters(search)} names={{ hero: null, deck: null }} setFilters={() => undefined} />);
  assert.match(controls('?search=маг&result=win'), /<input type="search"[^>]*value="маг"/);
  assert.match(controls('?result=win'), /aria-pressed="true">Победы</);
  assert.match(controls('?mode=arena'), />Подпольная</);
  assert.doesNotMatch(controls('?mode=standard'), />Подпольная</);
});

test('the win rate splits by classes, archetypes and length; small samples go after the rest', () => {
  const splits = winrateBreakdowns(CONSTRUCTED_FIXTURE);
  assert.deepEqual(splits.map(split => split.value), ['classes', 'opponentClasses', 'archetypes', 'opponentArchetypes', 'lengths']);
  assert.deepEqual(splits.at(-1)?.rows.map(row => row.label), ['1–5 ходов', '6–7 ходов', '8–9 ходов', '10–11 ходов', '12 ходов и больше']);
  assert.equal(splits[0].rows[0].average, 51.8);
  assert.deepEqual(winrateBreakdowns({ ...CONSTRUCTED_FIXTURE, lengths: undefined, archetypes: [] }).map(split => split.value),
    ['classes', 'opponentClasses', 'opponentArchetypes']);
  const rates = sortWinrateRows(splits[1].rows, 'rate');
  assert.equal(rates[0].label, 'Друид');
  assert.equal(rates.at(-1)?.low, true, 'four games do not lead the list');
  assert.equal(sortWinrateRows(splits[1].rows, 'games')[0].label, 'Маг');
});

test('the combat rate weighs every turn by its rounds', () => {
  assert.equal(heroCombatRate({ combat: [{ turn: 1, winrate: 100, rounds: 1 }, { turn: 2, winrate: 50, rounds: 3 }] }), 62.5);
  assert.equal(heroCombatRate({ combat: [] }), null);
});

test('a hero limit the shown games do not reach gives way to all heroes', () => {
  assert.deepEqual(heroGamesLimit([{ games: 12 }, { games: 2 }], 10), { limits: [1, 3, 5, 10], minGames: 10 });
  assert.deepEqual(heroGamesLimit([{ games: 4 }], 10), { limits: [1, 3], minGames: 1 }, 'another period with fewer games');
  assert.deepEqual(heroGamesLimit([{ games: 2 }], 10), { limits: [1], minGames: 1 });
  assert.deepEqual(heroGamesLimit([], 3), { limits: [], minGames: 1 });
});

test('Обзор opens with the last game and the last decks and asks about old games', () => {
  const html = inCabinet(<CabinetOverviewBody overview={{ ...OVERVIEW_FIXTURE, lastGameAt: Date.now() - DAY }} filters={all} />);
  assert.match(html, /<h2 id="cabinet-last-game-title">Последняя игра<\/h2><p class="player-cabinet-stage__figure" data-tone="better">2-е место/);
  assert.match(html, /href="\/me\/standard\/decks\/AbCdEfGh12345678\/"/);
  assert.doesNotMatch(html, /вошли в этот аккаунт/);
  const old = inCabinet(<CabinetOverviewBody overview={{ ...OVERVIEW_FIXTURE, lastGameAt: Date.UTC(2025, 4, 5, 12) }} filters={all} />);
  assert.match(old, /Последняя игра пришла 5 мая 2025 г\. Если вы играли\s+позже/);
  assert.equal(gamesAreStale(1_000, 1_000 + 14 * DAY), false);
  assert.equal(gamesAreStale(1_000, 1_001 + 14 * DAY), true);
  assert.equal(gamesAreStale(null), false);
});

test('Поля сражений show the strongest board, a lane per place and the boards of the latest games', () => {
  const html = inCabinet(<CabinetBattlegroundsBody stats={BATTLEGROUNDS_STATS_FIXTURE} filters={all} />);
  assert.match(html, /Самый сильный стол/);
  assert.match(html, new RegExp(`href="/me/games/${BATTLEGROUNDS_STATS_FIXTURE.strongest?.id}/"`));
  assert.equal(html.match(/<ol class="player-cabinet-lanes"[\s\S]*?<\/ol>/)?.[0].match(/<li/g)?.length, 8);
  const rows = battlegroundsGamesAsHistory(BATTLEGROUNDS_STATS_FIXTURE);
  assert.ok(rows.every(row => row.mode === 'battlegrounds' && row.board?.length === 4 && row.tavernTier === 6));
  assert.ok(rows.some(row => row.mode === 'battlegrounds' && row.ratingAfter === null), 'a game without a rating keeps its board');
  const older = inCabinet(<CabinetBattlegroundsBody filters={all}
    stats={{ ...BATTLEGROUNDS_STATS_FIXTURE, strongest: undefined, placeGames: undefined }} />);
  assert.doesNotMatch(older, /Самый сильный стол|player-cabinet-lanes/);
  assert.match(older, /Черта — среднее место/);
});

test('a format shows its favourite deck and the cards of every deck; a deck page lists the whole deck', () => {
  const html = renderToStaticMarkup(<CabinetConstructedBody stats={CONSTRUCTED_FIXTURE} format="standard" filters={all} history={noGames} />);
  assert.match(html, /Самая частая колода/);
  assert.match(html, /aria-label="Карты колоды: Кровавый удар, Нерубский яйцеклад, Кровавый маг Талнос"/);
  assert.match(html, /<dt>Серия сейчас<\/dt><dd data-tone="better">2 победы<\/dd>/);
  const deck = renderToStaticMarkup(<CabinetDeckBody answer={DECK_FIXTURE} deck={DECK_FIXTURE.deck!} format="standard" deckId={BLOOD_DK_ID}
    filters={all} history={noGames} />);
  assert.match(deck, /aria-label="Кровавый удар, стоимость 1, 2 копии"/);
  assert.equal(deck.match(/<ul class="player-cabinet-decklist">[\s\S]*?<\/ul>/)?.[0].match(/<li/g)?.length, 3);
});

test('Арена leads with the best run when its deck is known', () => {
  const arena = (stats = ARENA_STATS_FIXTURE) => inCabinet(<CabinetArenaBody stats={stats} latest={null} filters={all} />);
  assert.match(arena(), /<h2 id="cabinet-arena-best-title">Лучший забег<\/h2><p class="player-cabinet-stage__figure" data-tone="better">12–1/);
  const { bestRun } = ARENA_STATS_FIXTURE.summary;
  assert.doesNotMatch(arena({ ...ARENA_STATS_FIXTURE, summary: { ...ARENA_STATS_FIXTURE.summary, bestRun: bestRun && { ...bestRun, keyCards: [] } } }),
    /cabinet-arena-best/);
});

test('a session the server ended or a closed profile takes every kept answer with it', async context => {
  bindCabinetCache('owner');
  await loadAnswer('/api/account/games', async () => 'games');
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 401 }));
  assert.deepEqual(await loadCabinetModes(), { status: 'signed-out' });
  assert.equal(keptAnswer('/api/account/games'), null);
  fetch.mock.restore();
  await loadAnswer('/api/profiles/7/game-stats?mode=arena', async () => 'arena');
  await loadAnswer('/api/profiles/70/game-stats?mode=arena', async () => 'another profile');
  dropAnswersOf('/api/profiles/7/game-stats?');
  assert.equal(keptAnswer('/api/profiles/7/game-stats?mode=arena'), null);
  assert.equal(keptAnswer('/api/profiles/70/game-stats?mode=arena'), 'another profile');
});
