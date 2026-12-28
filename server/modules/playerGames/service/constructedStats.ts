import { OVERVIEW_LATEST_DECKS } from '../model/cabinet.js';
import { gameRank, ladderValue, type HearthstoneClass, type LadderRank, type PlayerGame } from '../model/game.js';
import { archetypeKey, classKey, type GlobalArchetype } from '../model/globalSources.js';
import { GAME_LENGTHS, MAX_DECK_RESULTS, MAX_SERIES_POINTS, average, rate, type ConstructedStats, type WinLoss } from '../model/stats.js';
import { asSent, type NameArchetype } from './archetypeNames.js';
import { constructedDeckKey, deckIdOf } from './deckIdentity.js';
import { recentConstructedGames } from './recentGames.js';

type ConstructedGame = Extract<PlayerGame, { mode: 'standard' | 'wild' }>;
const MAX_ROWS = 40;

function tally<K, T extends WinLoss>(map: Map<K, T>, key: K, create: () => T, game: ConstructedGame): T {
  const entry = map.get(key) ?? create();
  entry.games += 1;
  if (game.result === 'win') entry.wins += 1;
  if (game.result === 'tie') entry.ties = (entry.ties ?? 0) + 1;
  map.set(key, entry);
  return entry;
}

/** Legend beats every star level; among legend ranks the smaller number is better. */
function betterRank(left: LadderRank | null, right: LadderRank): LadderRank {
  if (!left) return right;
  if (left.starLevel === 51 && right.starLevel === 51) {
    return (right.legendRank ?? Infinity) < (left.legendRank ?? Infinity) ? right : left;
  }
  return ladderValue(right) > ladderValue(left) ? right : left;
}

/** The newest games' run of equal results; ties are skipped. `games` come newest first. */
function streakOf(games: readonly ConstructedGame[]): ConstructedStats['summary']['streak'] {
  const decided = games.flatMap(game => (game.result === 'tie' ? [] : [game.result]));
  if (!decided.length) return null;
  const end = decided.findIndex(result => result !== decided[0]);
  return { result: decided[0], games: end < 0 ? decided.length : end };
}

function byLength(games: readonly ConstructedGame[]): ConstructedStats['lengths'] {
  return GAME_LENGTHS.map(({ from, to }) => {
    const own = games.filter(({ turns }) => turns !== null && turns >= from && (to === null || turns <= to));
    const ties = own.filter(game => game.result === 'tie').length;
    return { from, to, games: own.length, wins: own.filter(game => game.result === 'win').length, ...(ties ? { ties } : {}) };
  });
}

const byGames = <T extends WinLoss>(map: Map<unknown, T>): T[] => [...map.values()]
  .sort((left, right) => right.games - left.games || right.wins - left.wins).slice(0, MAX_ROWS);

/** The decks with the most games, and after them the newest ones that did not get in: «Последние колоды» must have them. */
function shownDecks(decks: Map<string, ConstructedStats['decks'][number]>): ConstructedStats['decks'] {
  const latest = [...decks.values()].sort((left, right) => right.lastPlayedAt - left.lastPlayedAt).slice(0, OVERVIEW_LATEST_DECKS);
  return [...new Set([...byGames(decks), ...latest])];
}

function globalWinrates(global: readonly GlobalArchetype[] | null) {
  const byArchetype = new Map<string, number>();
  const byClass = new Map<string, { wins: number; games: number }>();
  for (const item of global ?? []) {
    if (item.winrate === null) continue;
    byArchetype.set(archetypeKey(item.archetype), item.winrate);
    if (item.label) byArchetype.set(archetypeKey(item.label), item.winrate);
    if (!item.playerClass || item.games <= 0) continue;
    const entry = byClass.get(item.playerClass) ?? { wins: 0, games: 0 };
    entry.wins += item.winrate * item.games;
    entry.games += item.games;
    byClass.set(item.playerClass, entry);
  }
  return {
    archetype: (name: string) => global ? byArchetype.get(archetypeKey(name)) ?? null : null,
    playerClass: (name: string) => {
      const entry = byClass.get(classKey(name));
      return entry ? Math.round((entry.wins / entry.games) * 10) / 10 : null;
    },
  };
}

/**
 * Aggregates Standard or Wild games (newest first). Casual games count in the
 * totals; only ranked games with a reported rank (`gameRank`) draw the rank line.
 * `name` gives the archetype names shown; decks and the comparison are told apart by the names as sent.
 */
export function buildConstructedStats(
  games: readonly ConstructedGame[],
  options: Pick<ConstructedStats, 'mode' | 'period' | 'global'>,
  global: readonly GlobalArchetype[] | null,
  name: NameArchetype = asSent,
): ConstructedStats {
  const globalRate = globalWinrates(global);
  const decks = new Map<string, ConstructedStats['decks'][number]>();
  const archetypes = new Map<string, ConstructedStats['archetypes'][number]>();
  const classes = new Map<HearthstoneClass, ConstructedStats['classes'][number]>();
  const opponents = new Map<HearthstoneClass, ConstructedStats['opponentClasses'][number]>();
  const opponentArchetypes = new Map<string, ConstructedStats['opponentArchetypes'][number]>();
  const matchups = new Map<string, ConstructedStats['matchups'][number]>();
  const first: WinLoss = { games: 0, wins: 0 };
  const coin: WinLoss = { games: 0, wins: 0 };
  let turns = 0;
  let turnGames = 0;

  for (const game of games) {
    const detail = game.constructed;
    const deckKey = constructedDeckKey(detail);
    const deck = tally(decks, deckKey, () => ({ key: deckKey, id: deckIdOf(deckKey), deckCode: detail.deckCode, deckName: detail.deckName,
      archetype: detail.archetype && name(detail.archetype), playerClass: detail.playerClass, lastPlayedAt: game.startedAt, games: 0, wins: 0, results: [], keyCards: [] }), game);
    deck.lastPlayedAt = Math.max(deck.lastPlayedAt, game.startedAt);
    // Games arrive newest first, so the first results seen are the latest ones; reversed below.
    if (deck.results.length < MAX_DECK_RESULTS) deck.results.push(game.result);
    const archetype = detail.archetype && name(detail.archetype);
    if (detail.archetype && archetype && archetypeKey(archetype)) {
      const row = tally(archetypes, `${detail.playerClass}:${archetypeKey(archetype)}`, () => ({ archetype,
        playerClass: detail.playerClass, globalWinrate: null, games: 0, wins: 0 }), game);
      row.globalWinrate ??= globalRate.archetype(detail.archetype);
    }
    tally(classes, detail.playerClass, () => ({ playerClass: detail.playerClass,
      globalWinrate: globalRate.playerClass(detail.playerClass), games: 0, wins: 0 }), game);
    tally(opponents, detail.opponentClass, () => ({ opponentClass: detail.opponentClass, games: 0, wins: 0 }), game);
    const opponentArchetype = detail.opponentArchetype && name(detail.opponentArchetype).trim();
    if (opponentArchetype && archetypeKey(opponentArchetype)) {
      tally(opponentArchetypes, `${detail.opponentClass}:${archetypeKey(opponentArchetype)}`, () => ({ opponentArchetype,
        opponentClass: detail.opponentClass, games: 0, wins: 0 }), game);
    }
    tally(matchups, `${detail.playerClass}:${detail.opponentClass}`, () => ({ playerClass: detail.playerClass,
      opponentClass: detail.opponentClass, games: 0, wins: 0 }), game);
    if (detail.wentFirst !== null) {
      const side = detail.wentFirst ? first : coin;
      side.games += 1;
      if (game.result === 'win') side.wins += 1;
      if (game.result === 'tie') side.ties = (side.ties ?? 0) + 1;
    }
    if (game.turns !== null) {
      turns += game.turns;
      turnGames += 1;
    }
  }

  const wins = games.filter(game => game.result === 'win').length;
  const ties = games.filter(game => game.result === 'tie').length;
  // The best and current rank and the rank line read one list: each ranked game with its rank, oldest first.
  const ranked = games.flatMap(game => {
    const rank = gameRank(game.constructed);
    return rank ? [{ game, rank }] : [];
  }).sort((left, right) => left.game.startedAt - right.game.startedAt);
  const bestRank = ranked.reduce<LadderRank | null>((best, entry) => betterRank(best, entry.rank), null);
  return {
    mode: options.mode,
    period: options.period,
    games: games.length,
    summary: {
      wins,
      losses: games.length - wins - ties,
      ties,
      winrate: rate(wins, games.length),
      rankedGames: games.filter(game => game.constructed.ranked).length,
      averageDurationSeconds: average(games.reduce((sum, game) => sum + game.durationSeconds, 0), games.length, 0),
      averageTurns: average(turns, turnGames, 1),
      timePlayedSeconds: games.reduce((sum, game) => sum + game.durationSeconds, 0),
      currentRank: ranked.at(-1)?.rank ?? null,
      bestRank,
      first,
      coin,
      streak: streakOf(games),
    },
    rankSeries: ranked.slice(-MAX_SERIES_POINTS).map(({ game, rank }) => ({
      id: game.id,
      startedAt: game.startedAt,
      result: game.result,
      playerClass: game.constructed.playerClass,
      rank,
      value: ladderValue(rank),
    })),
    decks: shownDecks(decks).map(deck => ({ ...deck, results: deck.results.reverse() })),
    archetypes: byGames(archetypes),
    classes: byGames(classes),
    opponentClasses: byGames(opponents),
    opponentArchetypes: byGames(opponentArchetypes),
    matchups: [...matchups.values()],
    lengths: byLength(games),
    recentGames: recentConstructedGames(games, name),
    global: options.global,
    cards: {},
  };
}
