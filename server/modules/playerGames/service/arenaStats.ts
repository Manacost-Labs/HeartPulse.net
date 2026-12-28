import { arenaRunIsFull, arenaRunIsOver, type ArenaRunRecord, type HearthstoneClass, type PlayerGame } from '../model/game.js';
import { average, rate, type ArenaKindTotals, type ArenaRun, type ArenaStats } from '../model/stats.js';
import { recentArenaGames } from './recentGames.js';

type ArenaGame = Extract<PlayerGame, { mode: 'arena' }>;
const MAX_WINS = 12;
const MAX_LOSSES = 3;
const MAX_RUNS = 100;

/** The deck of the run's newest game: the draft may have changed on the way. */
function deckOf(games: readonly ArenaGame[]): Pick<ArenaRun, 'deckCode' | 'keyCards'> {
  const newest = games.reduce<ArenaGame | null>((last, game) => (game.arena.deckCode && (!last || game.startedAt > last.startedAt) ? game : last), null);
  return { deckCode: newest?.arena.deckCode ?? null, keyCards: [] };
}

/** A run with an `arena_run` record: the record's score, the games only for dates. */
function runFromRecord(record: ArenaRunRecord, games: ArenaGame[]): ArenaRun {
  const times = games.map(game => game.startedAt);
  return {
    runId: record.runId,
    playerClass: record.playerClass,
    wins: record.wins,
    losses: record.losses,
    games: Math.max(games.length, record.wins + record.losses),
    startedAt: times.length ? Math.min(...times) : record.occurredAt,
    lastPlayedAt: Math.max(record.occurredAt, ...times),
    // The client's «complete» is trusted only when it says yes: it may still count by the rules of the longer Arena.
    complete: record.complete === true || arenaRunIsOver(record),
    underground: record.underground,
    ...deckOf(games),
  };
}

/**
 * Builds a run from its games. When the client reported the record before a
 * game, it wins over counting, so a run whose early games were never uploaded
 * still shows its real score.
 */
function buildRun(games: ArenaGame[]): ArenaRun {
  const ordered = [...games].sort((left, right) => left.arena.gameNumber - right.arena.gameNumber
    || left.startedAt - right.startedAt);
  let wins = ordered.filter(game => game.result === 'win').length;
  let losses = ordered.filter(game => game.result === 'loss').length;
  const last = ordered.at(-1) as ArenaGame;
  if (last.arena.winsBefore !== null && last.arena.lossesBefore !== null) {
    wins = Math.max(wins, last.arena.winsBefore + (last.result === 'win' ? 1 : 0));
    losses = Math.max(losses, last.arena.lossesBefore + (last.result === 'loss' ? 1 : 0));
  }
  wins = Math.min(wins, MAX_WINS);
  losses = Math.min(losses, MAX_LOSSES);
  return {
    runId: last.arena.runId,
    playerClass: last.arena.playerClass,
    wins,
    losses,
    games: ordered.length,
    startedAt: Math.min(...ordered.map(game => game.startedAt)),
    lastPlayedAt: Math.max(...ordered.map(game => game.startedAt)),
    complete: arenaRunIsOver({ wins, losses, underground: last.arena.underground }),
    underground: last.arena.underground,
    ...deckOf(ordered),
  };
}

/**
 * A player holds one run per Arena at a time, so a run followed by a newer one
 * in the same Arena is over (retired, or its last games were not recorded).
 * Runs come newest first.
 */
function closeOlderRuns(runs: ArenaRun[]): ArenaRun[] {
  const newer = new Set<boolean>();
  return runs.map(run => {
    const complete = run.complete || newer.has(run.underground);
    newer.add(run.underground);
    return { ...run, complete };
  });
}

/** Average wins of the finished runs: the run still being played would pull it down. */
function averageWins(runs: readonly ArenaRun[]): number | null {
  const finished = runs.filter(run => run.complete);
  return average(finished.reduce((sum, run) => sum + run.wins, 0), finished.length);
}

function kindTotals(runs: readonly ArenaRun[], underground: boolean): ArenaKindTotals {
  const own = runs.filter(run => run.underground === underground);
  return { runs: own.length, averageWins: averageWins(own) };
}

/**
 * Aggregates Arena games (newest first) into runs, classes and totals. An
 * `arena_run` record is the run's authoritative score; its newest record wins.
 * `underground` limits the answer to one Arena; `byArena` always tells both.
 */
export function buildArenaStats(
  allGames: readonly ArenaGame[],
  records: readonly ArenaRunRecord[],
  options: Pick<ArenaStats, 'period' | 'global'>,
  underground?: boolean,
): ArenaStats {
  const byRun = new Map<string, ArenaGame[]>();
  for (const game of allGames) {
    const run = byRun.get(game.arena.runId);
    if (run) run.push(game);
    else byRun.set(game.arena.runId, [game]);
  }
  const latestRecord = new Map<string, ArenaRunRecord>();
  for (const record of records) {
    const known = latestRecord.get(record.runId);
    if (!known || record.occurredAt > known.occurredAt) latestRecord.set(record.runId, record);
  }
  const runIds = new Set([...byRun.keys(), ...latestRecord.keys()]);
  const allRuns = closeOlderRuns([...runIds].map(runId => {
    const record = latestRecord.get(runId);
    const runGames = byRun.get(runId) ?? [];
    return record ? runFromRecord(record, runGames) : buildRun(runGames);
  }).sort((left, right) => right.lastPlayedAt - left.lastPlayedAt));
  const runs = underground === undefined ? allRuns : allRuns.filter(run => run.underground === underground);
  const games = underground === undefined ? allGames : allGames.filter(game => game.arena.underground === underground);
  const classes = new Map<HearthstoneClass, ArenaStats['classes'][number]>();
  for (const run of runs) {
    const entry = classes.get(run.playerClass) ?? { playerClass: run.playerClass, runs: 0, averageWins: null, games: 0, wins: 0 };
    entry.runs += 1;
    classes.set(run.playerClass, entry);
  }
  for (const game of games) {
    const entry = classes.get(game.arena.playerClass);
    if (!entry) continue;
    entry.games += 1;
    if (game.result === 'win') entry.wins += 1;
    if (game.result === 'tie') entry.ties = (entry.ties ?? 0) + 1;
  }
  const wins = games.filter(game => game.result === 'win').length;
  const losses = games.filter(game => game.result === 'loss').length;
  const bestRun = [...runs].sort((left, right) => right.wins - left.wins || left.losses - right.losses)[0] ?? null;
  return {
    mode: 'arena',
    period: options.period,
    games: games.length,
    summary: {
      runs: runs.length,
      averageWins: averageWins(runs),
      bestRun,
      twelveWinRuns: runs.filter(run => run.wins >= MAX_WINS).length,
      fullRuns: runs.filter(arenaRunIsFull).length,
      byArena: { regular: kindTotals(allRuns, false), underground: kindTotals(allRuns, true) },
      wins,
      losses,
      gameWinrate: rate(wins, games.length),
      timePlayedSeconds: games.reduce((sum, game) => sum + game.durationSeconds, 0),
    },
    runs: runs.slice(0, MAX_RUNS),
    classes: [...classes.values()]
      .map(entry => ({ ...entry, averageWins: averageWins(runs.filter(run => run.playerClass === entry.playerClass)) }))
      .sort((left, right) => right.runs - left.runs || (right.averageWins ?? 0) - (left.averageWins ?? 0)),
    recentGames: recentArenaGames(games),
    global: options.global,
    cards: {},
  };
}
