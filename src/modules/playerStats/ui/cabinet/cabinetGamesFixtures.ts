/*
 * Fixed answers for the Арена, История игр and game pages (Storybook and the
 * markup tests): a few readable rows instead of a recorded payload.
 */
import type { GameDetailAnswer, GameHistoryPage, HistoryGame } from '../../model/cabinet';
import type { ArenaRun, ArenaStats } from '../../model/stats';
import { LATEST_GAMES_FIXTURE } from './cabinetFixtures';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 9, 20);

const run = (index: number, playerClass: ArenaRun['playerClass'], wins: number, losses: number, extra: Partial<ArenaRun> = {}): ArenaRun => ({
  runId: `arena-${String(index).padStart(4, '0')}`, playerClass, wins, losses, games: wins + losses,
  startedAt: NOW - (12 - index) * DAY, lastPlayedAt: NOW - (12 - index) * DAY + 5 * 3_600_000,
  complete: true, underground: false, ...extra,
});
const underground = { underground: true };

/** The regular Arena ends at 5 wins or 2 losses, Underground at 12 or 3; the newest run is still played. */
const RUNS: ArenaRun[] = [
  run(1, 'MAGE', 3, 2), run(2, 'PALADIN', 9, 3, underground), run(3, 'ROGUE', 5, 1), run(4, 'PALADIN', 12, 1, { underground: true, keyCards: ['CORE_EX1_008', 'CORE_EX1_012'] }),
  run(5, 'WARLOCK', 1, 2), run(6, 'MAGE', 6, 3, underground), run(7, 'HUNTER', 4, 2), run(8, 'PALADIN', 5, 0),
  run(9, 'DRUID', 2, 2), run(10, 'MAGE', 8, 3, underground), run(11, 'ROGUE', 4, 2), run(12, 'PALADIN', 3, 1, { complete: false }),
].reverse();

const total = (runs: readonly ArenaRun[], pick: (entry: ArenaRun) => number) => runs.reduce((sum, entry) => sum + pick(entry), 0);
const averageWins = (runs: readonly ArenaRun[]) => {
  const finished = runs.filter(entry => entry.complete);
  return finished.length ? Math.round((total(finished, entry => entry.wins) / finished.length) * 100) / 100 : null;
};
const kind = (own: boolean) => {
  const runs = RUNS.filter(entry => entry.underground === own);
  return { runs: runs.length, averageWins: averageWins(runs) };
};
const GAMES = total(RUNS, entry => entry.games);
const WINS = total(RUNS, entry => entry.wins);

export const ARENA_STATS_FIXTURE: ArenaStats = {
  mode: 'arena', period: 'all', games: GAMES,
  summary: { runs: RUNS.length, averageWins: averageWins(RUNS), bestRun: RUNS.find(entry => entry.wins === 12) ?? null, twelveWinRuns: 1, fullRuns: 3,
    byArena: { regular: kind(false), underground: kind(true) }, wins: WINS, losses: GAMES - WINS,
    gameWinrate: Math.round((WINS / GAMES) * 1_000) / 10, timePlayedSeconds: GAMES * 720 },
  runs: RUNS,
  classes: (['PALADIN', 'MAGE', 'ROGUE', 'HUNTER', 'DRUID', 'WARLOCK'] as const).map(playerClass => {
    const runs = RUNS.filter(entry => entry.playerClass === playerClass);
    return { playerClass, runs: runs.length, averageWins: averageWins(runs), games: total(runs, entry => entry.games), wins: total(runs, entry => entry.wins) };
  }),
  recentGames: [],
  global: { availability: 'none' },
  cards: { CORE_EX1_008: 'Серебряный оруженосец', CORE_EX1_012: 'Кровавый маг Талнос' },
};

const arenaGame = (index: number, result: HistoryGame['result']): HistoryGame => ({
  id: `0199b2d2-7cc7-7d75-bcea-7d28b628f1${String(index).padStart(2, '0')}`, mode: 'arena', startedAt: NOW - index * 2_400_000,
  durationSeconds: 600 + index * 20, result, turns: 9 + (index % 4), replayId: index === 1 ? 'Ar3naRep1a' : null, playerClass: 'PALADIN',
  opponentClass: (['MAGE', 'ROGUE', 'HUNTER', 'PRIEST'] as const)[index % 4], runId: 'arena-0012', gameNumber: 5 - index, underground: false,
});

export const ARENA_HISTORY_FIXTURE: GameHistoryPage = {
  games: [arenaGame(1, 'loss'), arenaGame(2, 'win'), arenaGame(3, 'win'), arenaGame(4, 'win')],
  pagination: { page: 1, pageSize: 20, totalItems: 4, totalPages: 1 },
  truncated: false,
  cards: {},
};

/** Page 3 of a long history: every mode, with the 5 000 bound reached. */
export const HISTORY_FIXTURE: GameHistoryPage = {
  games: [...LATEST_GAMES_FIXTURE, ...ARENA_HISTORY_FIXTURE.games],
  pagination: { page: 3, pageSize: 20, totalItems: 5000, totalPages: 250 },
  truncated: true,
  cards: { BG20_HERO_242: 'Гафф Рунический Тотем', BG20_HERO_101: 'Зирелла' },
};

export const EMPTY_HISTORY_FIXTURE: GameHistoryPage = {
  games: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }, truncated: false, cards: {},
};

const CARD_NAMES: Record<string, string> = {
  CORE_EX1_012: 'Кровавый маг Талнос', CORE_CS2_024: 'Ледяная стрела', CORE_EX1_279: 'Огненный шар', TOY_377: 'Ледяная статуэтка',
  CORE_CS2_029: 'Огненный шар', RLK_224: 'Нерубский яйцеклад', RLK_025: 'Кровавый удар', CORE_EX1_008: 'Серебряный оруженосец',
  HERO_11: 'Артас', HERO_08: 'Джайна',
};

export const CONSTRUCTED_GAME_FIXTURE: GameDetailAnswer = {
  game: {
    id: '0199b2d2-7cc7-7d75-bcea-7d28b628ef02', mode: 'standard', startedAt: NOW - 3 * 3_600_000, durationSeconds: 540, result: 'win', turns: 9,
    replayId: 'Ab3dE5gH9k', deckId: 'AbCdEfGh12345678',
    constructed: {
      ranked: true, playerClass: 'DEATHKNIGHT', opponentClass: 'MAGE', heroCardId: 'HERO_11', opponentHeroCardId: 'HERO_08',
      deckCode: 'AAECAfHhBAS9+wXH+wXt/wXL/gYN', deckName: 'Blood DK', archetype: 'Blood Death Knight', opponentArchetype: 'Spell Mage',
      wentFirst: false, rankBefore: { starLevel: 46, stars: 2, legendRank: null }, rankAfter: { starLevel: 46, stars: 3, legendRank: null },
    },
    cardLists: {
      mulligan: { initial: ['RLK_224', 'RLK_025', 'CORE_EX1_008', 'CORE_EX1_012'], kept: ['RLK_224', 'RLK_025'],
        replaced: ['CORE_EX1_008', 'CORE_EX1_012'], after: ['RLK_224', 'RLK_025', 'RLK_224', 'CORE_EX1_008'] },
      opponentCards: ['CORE_CS2_024', 'CORE_EX1_279', 'TOY_377', 'CORE_CS2_024'],
      finalDeck: ['RLK_224', 'RLK_224', 'RLK_025', 'CORE_EX1_008', 'CORE_EX1_012'],
    },
  },
  decks: {
    own: [{ cardId: 'CORE_EX1_008', name: 'Серебряный оруженосец', cost: 1, count: 1, legendary: false },
      { cardId: 'CORE_EX1_012', name: 'Кровавый маг Талнос', cost: 2, count: 1, legendary: true },
      { cardId: 'RLK_224', name: 'Нерубский яйцеклад', cost: 3, count: 2, legendary: false }],
    opponent: [{ cardId: 'CORE_CS2_024', name: 'Ледяная стрела', cost: 2, count: 2, legendary: false }],
  },
  previousId: '0199b2d2-7cc7-7d75-bcea-7d28b628ef03', nextId: '0199b2d2-7cc7-7d75-bcea-7d28b628ef01',
  cards: CARD_NAMES,
};

export const BATTLEGROUNDS_GAME_FIXTURE: GameDetailAnswer = {
  game: {
    id: '0199b2d2-7cc7-7d75-bcea-7d28b628ef01', mode: 'battlegrounds', startedAt: NOW - 3_600_000, durationSeconds: 1260, result: 'win', turns: 13,
    replayId: null,
    battlegrounds: {
      heroCardId: 'BG20_HERO_242', placement: 2, duos: false, ratingBefore: 6412, ratingAfter: 6451, anomalyCardId: 'BG27_Anomaly_000',
      races: ['BEAST', 'DRAGON', 'MURLOC', 'NAGA', 'UNDEAD'],
      tavernTier: 6,
      finalBoard: [
        { cardId: 'BG25_008', attack: 24, health: 31, golden: true }, { cardId: 'BG26_172', attack: 18, health: 18, golden: false },
        { cardId: 'BG21_013', attack: 12, health: 9, golden: false },
      ],
      combats: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((turn, index) => ({ turn, result: index % 3 === 2 ? 'loss' as const : 'win' as const,
        damageDealt: index % 3 === 2 ? 0 : 4 + index, damageTaken: index % 3 === 2 ? 6 + index : 0, opponentHeroCardId: 'BG20_HERO_101' })),
      heroOptions: ['BG20_HERO_242', 'BG20_HERO_101'],
      offers: [{ turn: 5, kind: 'discover', offered: ['BG25_008', 'BG26_172', 'BG21_013'], picked: 'BG26_172' },
        { turn: 6, kind: 'trinket', offered: ['BG30_MagicItem_301', 'BG30_MagicItem_303'], picked: null }],
    },
    cardLists: { mulligan: null, opponentCards: [], finalDeck: [] },
  },
  cards: { BG20_HERO_242: 'Гафф Рунический Тотем', BG20_HERO_101: 'Зирелла', BG25_008: 'Элементаль-драконоид', BG26_172: 'Сварливый рокочун',
    BG21_013: 'Бронированный змей', BG27_Anomaly_000: 'Прибыльный матч', BG30_MagicItem_301: 'Портрет вечности',
    BG30_MagicItem_303: 'Портрет механизма' },
};

export const ARENA_GAME_FIXTURE: GameDetailAnswer = {
  game: {
    id: '0199b2d2-7cc7-7d75-bcea-7d28b628f103', mode: 'arena', startedAt: NOW - 7_200_000, durationSeconds: 660, result: 'win', turns: 12,
    replayId: null,
    arena: { runId: 'arena-0012', playerClass: 'PALADIN', opponentClass: 'ROGUE', gameNumber: 3, winsBefore: 2, lossesBefore: 0, underground: true,
      wentFirst: true, deckCode: null },
    cardLists: { mulligan: null, opponentCards: ['CORE_CS2_024'], finalDeck: [] },
  },
  run: [{ id: '0199b2d2-7cc7-7d75-bcea-7d28b628f101', opponentClass: 'MAGE', result: 'win' },
    { id: '0199b2d2-7cc7-7d75-bcea-7d28b628f102', opponentClass: 'HUNTER', result: 'win' },
    { id: '0199b2d2-7cc7-7d75-bcea-7d28b628f103', opponentClass: 'ROGUE', result: 'win' },
    { id: '0199b2d2-7cc7-7d75-bcea-7d28b628f104', opponentClass: 'PRIEST', result: 'loss' }],
  cards: CARD_NAMES,
};
