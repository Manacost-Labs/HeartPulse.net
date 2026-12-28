/**
 * Pure helpers of the Арена, История игр and game pages of `/me/`
 * (docs/specs/player-stats-pages.md, P4). The server owns every number; these
 * only order, group and normalize what it answered.
 */
import type { GameHistoryPage, HistoryDay, HistoryGame } from './cabinet';
import type { CabinetFilters } from './cabinetRoutes';
import type { ArenaRun, ArenaStats, HearthstoneClass, PlayerStatsMode } from './stats';

/** Class names after «против» («Рыцарь смерти против Мага»). */
export const CLASS_GENITIVE: Record<HearthstoneClass, string> = {
  DEATHKNIGHT: 'Рыцаря смерти',
  DEMONHUNTER: 'Охотника на демонов',
  DRUID: 'Друида',
  HUNTER: 'Охотника',
  MAGE: 'Мага',
  PALADIN: 'Паладина',
  PRIEST: 'Жреца',
  ROGUE: 'Разбойника',
  SHAMAN: 'Шамана',
  WARLOCK: 'Чернокнижника',
  WARRIOR: 'Воина',
};

/** A run worth marking: four of the regular Arena's five wins, or seven in Underground and in runs by its longer rules. */
export function arenaRunIsGood({ wins, losses, underground }: Pick<ArenaRun, 'wins' | 'losses' | 'underground'>): boolean {
  return wins >= (underground || wins > 5 || losses > 2 ? 7 : 4);
}

/**
 * Average wins per run after each finished run, oldest first: the last point
 * equals the summary's `averageWins`, which leaves out the run still being
 * played too. The answer lists the newest runs only: the wins of the older ones
 * come from the summary.
 */
export function arenaAverageWinsTrend(runs: readonly ArenaRun[], summary: Pick<ArenaStats['summary'], 'runs' | 'averageWins'>): Array<{ id: string; startedAt: number; value: number; run: ArenaRun }> {
  const finished = runs.filter(run => run.complete);
  const older = summary.averageWins === null ? 0 : Math.max(0, summary.runs - runs.length);
  let wins = older ? Math.max(0, (summary.averageWins ?? 0) * (older + finished.length) - finished.reduce((sum, run) => sum + run.wins, 0)) : 0;
  return finished.sort((left, right) => left.startedAt - right.startedAt).map((run, index) => {
    wins += run.wins;
    return { id: run.runId, startedAt: run.startedAt, value: wins / (older + index + 1), run };
  });
}

/** Repeated card ids as one entry with a count, in the order the list first shows them. */
export function cardCounts(cardIds: readonly string[]): Array<{ cardId: string; count: number }> {
  const counts = new Map<string, number>();
  for (const cardId of cardIds) counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
  return [...counts].map(([cardId, count]) => ({ cardId, count }));
}

/** The mode the history shows: a hero, Solo or Duos imply Battlegrounds and one of the Arenas Arena, as the API reads them. */
export function historyMode(filters: CabinetFilters): PlayerStatsMode | null {
  return filters.mode ?? (filters.heroCardId || filters.duos !== null ? 'battlegrounds' : filters.underground !== null ? 'arena' : null);
}

/**
 * The history filters the API accepts: values that cannot apply to the mode
 * (a class in Battlegrounds, a hero outside it, a deck in Arena) are dropped
 * instead of sending a query the API answers with 400. Applied to the address
 * too, so a hand-edited link still shows games.
 */
export function historyFilters(filters: CabinetFilters): CabinetFilters {
  const mode = historyMode(filters);
  const battlegrounds = mode === 'battlegrounds';
  return {
    ...filters,
    duos: battlegrounds ? filters.duos : null,
    heroCardId: battlegrounds ? filters.heroCardId : null,
    playerClass: battlegrounds ? null : filters.playerClass,
    opponentClass: battlegrounds ? null : filters.opponentClass,
    deckId: mode === null || mode === 'standard' || mode === 'wild' ? filters.deckId : null,
    underground: mode === 'arena' ? filters.underground : null,
  };
}

/** The patch of a mode switch: it keeps the period and drops what the new mode cannot filter by. */
export function historyModePatch(filters: CabinetFilters, mode: PlayerStatsMode | null): Partial<CabinetFilters> {
  const next = historyFilters({ ...filters, mode, heroCardId: mode === 'battlegrounds' ? filters.heroCardId : null,
    duos: mode === 'battlegrounds' ? filters.duos : null, underground: mode === 'arena' ? filters.underground : null });
  return { mode, duos: next.duos, heroCardId: next.heroCardId, playerClass: next.playerClass, opponentClass: next.opponentClass,
    deckId: next.deckId, underground: next.underground };
}

/** Whether anything but the page narrows the history (so «Сбросить фильтры» has something to reset). */
export function historyNarrowed(filters: CabinetFilters): boolean {
  return filters.period !== 'all' || filters.mode !== null || filters.duos !== null || filters.playerClass !== null
    || filters.opponentClass !== null || filters.heroCardId !== null || filters.deckId !== null
    || filters.underground !== null || filters.result !== null || filters.search !== null;
}

export type HistoryDayGroup = { day: string; games: HistoryGame[]; summary: HistoryDay | null };

/** The page's games by day, newest day first; null when the server sent no days (an older one). */
export function historyDayGroups({ games, days }: Pick<GameHistoryPage, 'games' | 'days'>): HistoryDayGroup[] | null {
  if (!days) return null;
  // The day of the viewer's time zone, the one the server was asked to use; Canadian English writes it as year-month-day.
  const dayOf = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const summaries = new Map(days.map(day => [day.day, day]));
  const groups: HistoryDayGroup[] = [];
  for (const game of games) {
    const day = dayOf.format(game.startedAt);
    const last = groups.at(-1);
    if (last?.day === day) last.games.push(game);
    else groups.push({ day, games: [game], summary: summaries.get(day) ?? null });
  }
  return groups;
}

const STALE_AFTER_MS = 14 * 86_400_000;
/** Whether the newest game is old enough to ask if the app still sends games to this account. */
export const gamesAreStale = (lastGameAt: number | null | undefined, now = Date.now()) => Boolean(lastGameAt) && now - Number(lastGameAt) > STALE_AFTER_MS;

/** Page numbers around the current one, with the first and the last and `null` for a gap: 1 … 4 5 6 … 20. */
export function pageWindow(page: number, totalPages: number): Array<number | null> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter(value => value >= 1 && value <= totalPages));
  const sorted = [...pages].sort((left, right) => left - right);
  return sorted.flatMap((value, index) => (index > 0 && value - sorted[index - 1] > 1 ? [null, value] : [value]));
}
