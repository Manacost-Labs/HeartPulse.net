/*
 * The statistics of what the Hearthpulse app really sends (its docs/profile-upload.md):
 * the rank before a game only, a rating that may be missing after it, Duos places 1–4,
 * and Arena runs whose «complete» follows other limits than the game's.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArenaRunRecord, PlayerGame } from '../server/modules/playerGames/model/game.js';
import { buildArenaStats } from '../server/modules/playerGames/service/arenaStats.js';
import { buildBattlegroundsStats, ratingMoves } from '../server/modules/playerGames/service/battlegroundsStats.js';
import { buildConstructedStats } from '../server/modules/playerGames/service/constructedStats.js';
import { createPlayerStatsService } from '../server/modules/playerGames/service/playerStats.js';
import { buildYearReview } from '../server/modules/playerGames/service/yearReview.js';
import type { GameDetail, HistoryGame } from '../src/modules/playerStats/model/cabinet';
import { arenaAverageWinsTrend, arenaRunIsGood } from '../src/modules/playerStats/model/cabinetGames';
import { parseCabinetFilters } from '../src/modules/playerStats/model/cabinetRoutes';
import { formatRecord } from '../src/modules/playerStats/model/format';
import { deckCards, summaryItems } from '../src/modules/playerStats/model/profileView';
import { PROFILE_STATS_TEXT } from '../src/modules/playerStats/model/profileText';
import { rankLine } from '../src/modules/playerStats/model/rankLine';
import { roundTicks } from '../src/modules/playerStats/model/timelineTicks';
import type { ArenaStats } from '../src/modules/playerStats/model/stats';
import { BATTLEGROUNDS_GAME_FIXTURE, CONSTRUCTED_GAME_FIXTURE } from '../src/modules/playerStats/ui/cabinet/cabinetGamesFixtures';

register('data:text/javascript,export async function load(url, context, next) { return url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context); }');
const { CabinetGameBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetGamePage');
const { CabinetGameRow } = await import('../src/modules/playerStats/ui/cabinet/CabinetGameRow');
const { CabinetProvider, useBattlegroundsQueue } = await import('../src/modules/playerStats/ui/cabinet/CabinetContext');

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 1, 12);
const noGlobal = { availability: 'none' as const };

type BattlegroundsGame = Extract<PlayerGame, { mode: 'battlegrounds' }>;
const battlegrounds = (index: number, ratingBefore: number | null, ratingAfter: number | null): BattlegroundsGame => ({
  id: `bg-${index}`, mode: 'battlegrounds', startedAt: START + index * HOUR, durationSeconds: 1_200, result: 'win', turns: 12,
  battlegrounds: { heroCardId: 'BG20_HERO_242', placement: 2, duos: false, ratingBefore, ratingAfter, anomalyCardId: null, races: [],
    tavernTier: null, finalBoard: [], combats: [], heroOptions: [], offers: [] },
});

test('a rating the app missed after a game is taken from the next one', () => {
  const games = [battlegrounds(1, 6_000, 6_050), battlegrounds(2, 6_050, null), battlegrounds(3, 6_120, null)].reverse();
  const { summary, ratingSeries } = buildBattlegroundsStats(games, { period: 'all', duos: false, global: { availability: 'none', mmr: 'TOP_50_PERCENT' } }, null);
  assert.deepEqual([summary.currentRating, summary.highestRating, summary.ratingChange], [6_120, 6_120, 120]);
  assert.equal(ratingSeries.length, 1, 'the line shows only ratings after a game');
  assert.equal(buildYearReview(games, 2026, () => null).battlegrounds.bestRating, 6_120);
});

test('the rating change agrees with the rating shown when a game in between has no rating after it', () => {
  const options = { period: 'all' as const, duos: false, global: { availability: 'none' as const, mmr: 'TOP_50_PERCENT' as const } };
  const lost = [battlegrounds(1, 6_000, 6_020), battlegrounds(2, 6_020, null), battlegrounds(3, 5_940, 5_960)];
  const stats = buildBattlegroundsStats(lost, options, null);
  assert.deepEqual([stats.summary.currentRating, stats.summary.ratingChange, stats.heroes[0].netRating], [5_960, -40, -40]);
  assert.equal(buildBattlegroundsStats([lost[1]], options, null, ratingMoves(lost)).heroes[0].netRating, -80, 'one hero reads the next game of any hero');
  const reset = [battlegrounds(1, 6_000, 6_020), battlegrounds(2, 6_020, null), battlegrounds(3, 0, 80)];
  assert.equal(buildBattlegroundsStats(reset, options, null).summary.ratingChange, 100, 'a season reset is not a loss');
  const lowReset = [battlegrounds(1, 400, 420), battlegrounds(2, 420, null), battlegrounds(3, 0, 80)];
  assert.equal(buildBattlegroundsStats(lowReset, options, null).summary.ratingChange, 100, 'nor from a low rating');
});

test('the page of one hero counts the rating up to the next game of another hero', async () => {
  const event = (index: number, heroCardId: string, ratingBefore: number, ratingAfter: number | null) => ({
    eventId: `0199b2d2-7cc7-7d75-bcea-7d28b628ef0${index}`, type: 'battlegrounds_match' as const, schemaVersion: 2 as const,
    occurredAt: new Date(START + index * HOUR).toISOString(), payload: { durationSeconds: 1_200, heroCardId, placement: 6, duos: false, ratingBefore, ratingAfter },
  });
  const service = createPlayerStatsService({ now: () => START + 10 * HOUR, global: {}, countEventsByField: () => ({}),
    loadEvents: () => [event(2, 'BG22_HERO_000', 5_940, 5_960), event(1, 'BG20_HERO_242', 6_020, null)] });
  const stats = await service.load('user-1', { mode: 'battlegrounds', period: 'all', duos: false, mmr: 'TOP_50_PERCENT' }, false, null, { heroCardId: 'BG20_HERO_242' });
  assert.ok(stats.mode === 'battlegrounds');
  assert.deepEqual([stats.games, stats.heroes[0].netRating], [1, -80]);
});

const record = (index: number, wins: number, losses: number, extra: Partial<ArenaRunRecord> = {}): ArenaRunRecord => ({
  runId: `run-${index}`, playerClass: 'MAGE', wins, losses, complete: null, underground: false, occurredAt: START + index * HOUR, ...extra,
});
const arena = (records: ArenaRunRecord[]) => buildArenaStats([], records, { period: 'all', global: noGlobal });

test('the regular Arena ends at 5 wins or 2 losses, Underground at 12 or 3, whatever the app says', () => {
  const complete = (wins: number, losses: number, extra: Partial<ArenaRunRecord> = {}) => arena([record(1, wins, losses, extra)]).runs[0].complete;
  assert.deepEqual([complete(5, 1, { complete: false }), complete(3, 2, { complete: false }), complete(4, 1)], [true, true, false]);
  const underground = { underground: true };
  assert.deepEqual([complete(5, 2, underground), complete(12, 0, underground), complete(4, 3, underground)], [false, true, true]);
  assert.equal(complete(7, 1), false, 'a run past 5 wins is played by the longer rules');
  assert.equal(complete(2, 1, { complete: true }), true, 'a retired run the app closed stays closed');
});

test('average wins cover finished runs only, and each Arena has its own', () => {
  const stats = arena([record(5, 1, 0), record(4, 8, 3, { underground: true }), record(3, 5, 1), record(2, 0, 1), record(1, 3, 2)]);
  assert.deepEqual(stats.runs.map(run => run.complete), [false, true, true, true, true], 'a newer run of the same Arena closes the 0–1 one');
  assert.equal(stats.summary.averageWins, 4);
  assert.deepEqual(stats.summary.byArena, { regular: { runs: 4, averageWins: 2.67 }, underground: { runs: 1, averageWins: 8 } });
  assert.equal(stats.summary.fullRuns, 1);
  assert.equal(stats.classes[0].averageWins, 4);
  assert.equal(arenaAverageWinsTrend(stats.runs as ArenaStats['runs'], stats.summary).at(-1)?.value, 4, 'the line ends at the summary');
  const many = arena(Array.from({ length: 120 }, (_, index) => record(index, index < 20 ? 0 : 4, 2)));
  assert.equal(many.runs.length, 100);
  assert.equal(arenaAverageWinsTrend(many.runs as ArenaStats['runs'], many.summary).at(-1)?.value.toFixed(2), '3.33', 'runs beyond the list still count');
  assert.deepEqual(arena([record(2, 1, 0, { underground: true }), record(1, 1, 0)]).runs.map(run => run.complete), [false, false],
    'a newer Underground run does not close a regular one');
  const playing = arena([record(1, 2, 0)]);
  assert.deepEqual([playing.summary.averageWins, playing.classes[0].averageWins], [null, null], 'nothing finished yet');
  assert.deepEqual([[4, 2, false], [3, 2, false], [6, 3, true], [7, 3, true]].map(([wins, losses, underground]) =>
    arenaRunIsGood({ wins: Number(wins), losses: Number(losses), underground: underground === true })), [true, false, false, true]);
});

test('a tie is counted apart from losses in every record', () => {
  const game = (index: number, result: 'win' | 'loss' | 'tie'): Extract<PlayerGame, { mode: 'standard' | 'wild' }> => ({
    id: `std-${index}`, mode: 'standard', startedAt: START + index * HOUR, durationSeconds: 500, result, turns: 8,
    constructed: { ranked: true, playerClass: 'MAGE', opponentClass: 'ROGUE', heroCardId: null, opponentHeroCardId: null, deckCode: null,
      deckName: 'Маг', archetype: null, opponentArchetype: null, wentFirst: true, rankBefore: { starLevel: 20, stars: 0, legendRank: null }, rankAfter: null },
  });
  const stats = buildConstructedStats([game(3, 'tie'), game(2, 'loss'), game(1, 'win')], { mode: 'standard', period: 'all', global: noGlobal }, null);
  assert.deepEqual(stats.summary.first, { games: 3, wins: 1, ties: 1 });
  assert.equal(formatRecord(stats.opponentClasses[0]), '1–1–1');
  assert.equal(deckCards(stats)[0].record, '1–1–1');
  assert.equal(formatRecord({ games: 5, wins: 3 }), '3–2');
  const played = arena([record(1, 3, 2)]);
  const tied = { ...played, games: 5, summary: { ...played.summary, wins: 3, losses: 1 } } as ArenaStats;
  assert.equal(summaryItems(tied, PROFILE_STATS_TEXT.ru).find(item => item.id === 'winrate')?.caption, '3–1–1', 'also in the profile header');
  assert.deepEqual(stats.summary.currentRank, { starLevel: 20, stars: 0, legendRank: null });
});

const ranked = (starLevel: number, legendRank: number | null = null) => ({ rank: { starLevel, stars: 0, legendRank }, value: starLevel * 4 });

test('the rank axis always has labels, and a Legend series shows the place', () => {
  const climb = rankLine([ranked(12), ranked(31)]);
  assert.deepEqual(climb.ticks(48, 124).map(climb.formatValue), ['Серебро 5', 'Золото 10', 'Золото 5', 'Платина 10']);
  const still = rankLine([ranked(42), ranked(44)]);
  assert.deepEqual(still.ticks(166, 178).map(still.formatValue), ['Алмаз 9', 'Алмаз 8', 'Алмаз 7']);
  const legend = rankLine([ranked(51, 4_200), ranked(51, 1_100)]);
  assert.deepEqual(legend.points.map(point => point.value), [-4_200, -1_100], 'a better place is higher');
  assert.deepEqual(rankLine([ranked(51, 3_000), ranked(51), ranked(51, 500)]).points.map(point => point.value), [-3_000, -500], 'an unread place is left out');
  assert.equal(rankLine([ranked(51, 3_000), ranked(51)]).points.length, 2, 'one known place is no line: the ladder scale stays');
  assert.match(legend.formatValue(-4_200), /^№4\s200$/u);
  assert.ok(rankLine([ranked(51, 40), ranked(51, 3)]).ticks(-43, 1).every(tick => tick < 0), 'no place 0');
  assert.ok(roundTicks(-1, 7).every(tick => !Object.is(tick, -0)), 'the axis never says «-0»');
  assert.equal(rankLine([ranked(50), ranked(51, 900)]).points[1].value, 204, 'a climb into Legend stays on the ladder scale');
  const beyond = rankLine([ranked(46), ranked(51, 4_000), ranked(51), ranked(51, 1_000), ranked(51, 2_500)]);
  const [diamond, worst, best, middle] = beyond.points.map(point => point.value);
  assert.equal(beyond.points.length, 4, 'a Legend game without a place is left out once others have one');
  assert.ok(diamond < worst && worst < middle && middle < best, 'a climb goes on through the places of Legend');
  const labels = beyond.ticks(diamond - 2, best + 2).map(beyond.formatValue);
  assert.deepEqual(labels.slice(0, 2), ['Алмаз 5', 'Легенда']);
  assert.match(labels.at(-1) ?? '', /^№1\s000$/u);
});

test('labels of a climb into Legend never touch, whether it starts in Bronze or a star below', () => {
  const places = [ranked(51, 4_000), ranked(51, 1_000)];
  const starBelow = { rank: { starLevel: 50, stars: 3, legendRank: null }, value: 203 };
  for (const series of [[ranked(1), ...places], [...places, ranked(1)], [ranked(50), ...places], [starBelow, ...places]]) {
    const line = rankLine(series);
    const values = line.points.map(point => point.value);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const ticks = line.ticks(low, high);
    const pixels = 216 / ((high - low) * 1.16); // GameTimeline's plot and its padding
    ticks.slice(1).forEach((tick, index) => assert.ok((tick - ticks[index]) * pixels >= 16, ticks.map(line.formatValue).join(' ')));
    assert.ok(ticks.map(line.formatValue).includes('Легенда'));
    const worst = line.points.find(point => point.rank.legendRank === 4_000);
    assert.ok(worst && (high - worst.value) / (high - low) >= 0.5, 'the places take the upper half');
  }
});

const gamePage = (game: GameDetail) => renderToStaticMarkup(<CabinetGameBody answer={{ game, cards: {} }} />);

test('a game shows the rank and the rating known only before it', () => {
  const standard = CONSTRUCTED_GAME_FIXTURE.game;
  assert.ok(standard.mode === 'standard');
  const constructed = { ...standard.constructed, rankBefore: { starLevel: 51, stars: 0, legendRank: 820 }, rankAfter: null };
  assert.match(gamePage({ ...standard, constructed }), /<dt>Ранг до игры<\/dt><dd[^>]*>Легенда<\/dd>[\s\S]*?№820/);
  assert.doesNotMatch(gamePage({ ...standard, constructed: { ...constructed, ranked: false } }), /Ранг/);
  const row: HistoryGame = { id: standard.id, startedAt: START, durationSeconds: 500, result: 'win', turns: 8, replayId: null, mode: 'wild',
    playerClass: 'MAGE', opponentClass: 'ROGUE', deckId: 'AbCdEfGh12345678', deckName: null, archetype: null, opponentArchetype: null,
    ranked: true, rankAfter: null, rank: { starLevel: 31, stars: 0, legendRank: null } };
  assert.match(renderToStaticMarkup(<ul><CabinetGameRow game={row} names={{}} /></ul>), /Платина 10/);

  const bg = BATTLEGROUNDS_GAME_FIXTURE.game;
  assert.ok(bg.mode === 'battlegrounds');
  assert.match(gamePage({ ...bg, battlegrounds: { ...bg.battlegrounds, duos: true } }), /heroes\/[A-Za-z0-9_]+\/\?duos=1"[^>]*>Статистика героя/, 'a Duos game opens the Duos statistics');
  const rating = (ratingBefore: number | null, ratingAfter: number | null) => gamePage({ ...bg, battlegrounds: { ...bg.battlegrounds, ratingBefore, ratingAfter } });
  assert.match(rating(6_100, null), /<dt>Рейтинг до игры<\/dt><dd[^>]*>6\s100<\/dd>/u);
  assert.match(rating(null, 6_100), /<dt>Рейтинг<\/dt><dd[^>]*>6\s100<\/dd>/u);
});

test('Battlegrounds open on Duos for a player with Duos games only, and Solo can still be chosen', () => {
  const written: unknown[] = [];
  const shown = (queues: { solo: number; duos: number } | null, search: string) => {
    let duos: boolean | null = null;
    function Probe() {
      const queue = useBattlegroundsQueue(parseCabinetFilters(search), patch => written.push(patch));
      duos = queue.duos;
      queue.setDuos(false);
      return null;
    }
    renderToStaticMarkup(<CabinetProvider value={{ modes: { battlegrounds: 5, standard: 0, wild: 0, arena: 0 }, queues }}><Probe /></CabinetProvider>);
    return duos;
  };
  assert.equal(shown({ solo: 0, duos: 5 }, ''), true);
  assert.equal(shown({ solo: 0, duos: 5 }, '?duos=0'), false);
  assert.equal(shown({ solo: 1, duos: 5 }, ''), false);
  assert.equal(shown(null, ''), false, 'an older server sends no queue counts');
  assert.deepEqual(written, [{ duos: false }, { duos: false }, { duos: null }, { duos: null }], 'the address names Solo when it is not the default');
});
