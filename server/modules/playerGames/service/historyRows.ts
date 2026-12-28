import type { GameHistoryFilters, HistoryDay, HistoryGame } from '../model/cabinet.js';
import type { GameEventType } from '../model/events.js';
import { gameRank, type HearthstoneClass, type PlayerGame } from '../model/game.js';
import { average } from '../model/stats.js';
import type { NameArchetype } from './archetypeNames.js';
import { constructedDeckKey, deckIdOf } from './deckIdentity.js';

/** Event types per history source; Standard and Wild share `constructed_match`, Arena runs are not games. */
export const HISTORY_SOURCES = {
  all: ['battlegrounds_match', 'constructed_match', 'arena_match'],
  battlegrounds: ['battlegrounds_match'],
  constructed: ['constructed_match'],
  arena: ['arena_match'],
} as const satisfies Record<string, readonly GameEventType[]>;
export type HistorySource = keyof typeof HISTORY_SOURCES;

const CLASS_NAMES: Record<HearthstoneClass, string> = {
  DEATHKNIGHT: 'Рыцарь смерти', DEMONHUNTER: 'Охотник на демонов', DRUID: 'Друид', HUNTER: 'Охотник', MAGE: 'Маг', PALADIN: 'Паладин',
  PRIEST: 'Жрец', ROGUE: 'Разбойник', SHAMAN: 'Шаман', WARLOCK: 'Чернокнижник', WARRIOR: 'Воин',
};

export function historyRow(game: PlayerGame, name: NameArchetype): HistoryGame {
  const base = { id: game.id, startedAt: game.startedAt, durationSeconds: game.durationSeconds, result: game.result, turns: game.turns,
    replayId: null };
  if (game.mode === 'battlegrounds') {
    const { heroCardId, placement, duos, ratingBefore, ratingAfter, tavernTier } = game.battlegrounds;
    return { ...base, mode: 'battlegrounds', heroCardId, placement, duos, ratingAfter,
      delta: ratingBefore !== null && ratingAfter !== null ? ratingAfter - ratingBefore : null, tavernTier, board: [] };
  }
  if (game.mode === 'arena') {
    const { playerClass, opponentClass, runId, gameNumber, underground } = game.arena;
    return { ...base, mode: 'arena', playerClass, opponentClass, runId, gameNumber, underground, keyCards: [] };
  }
  const detail = game.constructed;
  return { ...base, mode: game.mode, playerClass: detail.playerClass, opponentClass: detail.opponentClass,
    deckId: deckIdOf(constructedDeckKey(detail)), deckName: detail.deckName, archetype: detail.archetype && name(detail.archetype),
    opponentArchetype: detail.opponentArchetype && name(detail.opponentArchetype), ranked: detail.ranked, rankAfter: detail.rankAfter,
    rank: gameRank(detail), keyCards: [] };
}

export function sourceOf(mode: GameHistoryFilters['mode']): HistorySource {
  if (mode === null) return 'all';
  return mode === 'standard' || mode === 'wild' ? 'constructed' : mode;
}

export function matches(row: HistoryGame, filters: GameHistoryFilters): boolean {
  if (filters.mode && row.mode !== filters.mode) return false;
  if (filters.result && row.result !== filters.result) return false;
  if (filters.duos !== null && (row.mode !== 'battlegrounds' || row.duos !== filters.duos)) return false;
  if (filters.underground !== null && (row.mode !== 'arena' || row.underground !== filters.underground)) return false;
  if (filters.heroCardId && (row.mode !== 'battlegrounds' || row.heroCardId !== filters.heroCardId)) return false;
  if (filters.deckId && ((row.mode !== 'standard' && row.mode !== 'wild') || row.deckId !== filters.deckId)) return false;
  if (filters.playerClass && (row.mode === 'battlegrounds' || row.playerClass !== filters.playerClass)) return false;
  if (filters.opponentClass && (row.mode === 'battlegrounds' || row.opponentClass !== filters.opponentClass)) return false;
  return true;
}

const plain = (text: string) => text.toLocaleLowerCase('ru').replaceAll('ё', 'е');

/** Whether every word of the search is in what the row names: the hero, or the deck, both archetypes and both classes. */
export function searchMatcher(search: string, heroNames: Record<string, string>): (row: HistoryGame) => boolean {
  const words = plain(search).split(/\s+/).filter(Boolean);
  return row => {
    const named = row.mode === 'battlegrounds' ? [heroNames[row.heroCardId]]
      : [CLASS_NAMES[row.playerClass], CLASS_NAMES[row.opponentClass], ...(row.mode === 'arena' ? [] : [row.deckName, row.archetype, row.opponentArchetype])];
    const text = plain(named.filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  };
}

/** `2026-12-28` of the viewer's time zone, the key of a day in `HistoryDay`. */
function dayFormat(timeZone: string): (time: number) => string {
  // Canadian English writes a date as year-month-day.
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return time => format.format(time);
}

/**
 * The days of the rows `[start, end)` of a newest-first list. A day is summed
 * over the whole list, so its line stays the same on both pages that share it.
 */
export function historyDays(rows: readonly HistoryGame[], start: number, end: number, timeZone: string): HistoryDay[] {
  if (start >= rows.length) return [];
  const day = dayFormat(timeZone);
  let from = start;
  let to = Math.min(end, rows.length);
  while (from > 0 && day(rows[from - 1].startedAt) === day(rows[start].startedAt)) from -= 1;
  const last = day(rows[to - 1].startedAt);
  while (to < rows.length && day(rows[to].startedAt) === last) to += 1;
  const byDay = new Map<string, HistoryGame[]>();
  for (const row of rows.slice(from, to)) {
    const key = day(row.startedAt);
    byDay.set(key, [...(byDay.get(key) ?? []), row]);
  }
  return [...byDay].map(([key, games]) => {
    // A place is not a win or a loss: the app tells the two apart too.
    const places = games.flatMap(game => (game.mode === 'battlegrounds' ? [game.placement] : []));
    const duels = games.filter(game => game.mode !== 'battlegrounds');
    return { day: key, games: games.length, wins: duels.filter(game => game.result === 'win').length,
      losses: duels.filter(game => game.result === 'loss').length,
      averagePlacement: average(places.reduce((sum, place) => sum + place, 0), places.length, 1) };
  });
}
