/*
 * What the Standard and Wild pages of `/me/` draw (docs/specs/player-stats-pages.md
 * «Стандарт / Вольный», «Deck»), computed from one constructed answer. The
 * components only render.
 */
import { CLASS_LABELS, winrate } from './format';
import { deckCards, winrateTone, type DeckCard, type Tone } from './profileView';
import type { ConstructedStats, HearthstoneClass, RecentConstructedGame, WinLoss } from './stats';

/** Same threshold as the deck cards and the heat grid: fewer games and a rate is muted. */
const LOW_SAMPLE = 5;
/** The win rate line starts once the deck has this many games behind it, like the deck cards' line. */
const MIN_LINE_GAMES = 5;

export type CabinetDeckRow = DeckCard & { id: string | null; keyCards?: string[] };
export type DeckSortKey = 'games' | 'winrate' | 'lastPlayed' | 'name';
export type SortDirection = 'asc' | 'desc';

/** The account's decks with their address; a deck from a server before the cabinet has no `id` and no page. */
export function cabinetDeckRows(stats: ConstructedStats): CabinetDeckRow[] {
  // `deckCards` keeps the order of `stats.decks`, so the index pairs each card with its deck.
  return deckCards(stats).map((card, index) => ({ ...card, id: stats.decks[index]?.id ?? null, keyCards: stats.decks[index]?.keyCards }));
}

/** The direction a column sorts in on its first click: numbers from the largest, names from А. */
export const DEFAULT_SORT_DIRECTION: Record<DeckSortKey, SortDirection> = { games: 'desc', winrate: 'desc', lastPlayed: 'desc', name: 'asc' };

/**
 * Decks in the chosen order. A deck without a win rate goes last either way;
 * equal values keep the more played deck first.
 */
export function sortDeckRows(rows: readonly CabinetDeckRow[], key: DeckSortKey, direction: SortDirection): CabinetDeckRow[] {
  const sign = direction === 'asc' ? 1 : -1;
  const value = (row: CabinetDeckRow) => (key === 'games' ? row.games : key === 'winrate' ? row.rate : key === 'lastPlayed' ? row.lastPlayedAt : null);
  return [...rows].sort((left, right) => {
    if (key === 'name') return sign * left.title.localeCompare(right.title, 'ru') || right.games - left.games;
    const a = value(left);
    const b = value(right);
    if (a === null || b === null) return a === b ? right.games - left.games : a === null ? 1 : -1;
    return sign * (a - b) || right.games - left.games;
  });
}

/** `playerClass` null: the row is not about a class. `average` is the global win rate, when the answer may compare. */
export type WinrateRow = { key: string; label: string; playerClass: HearthstoneClass | null; average?: number | null; games: number; wins: number; ties?: number; rate: number | null;
  tone: Tone; low: boolean };

const row = (key: string, label: string, playerClass: HearthstoneClass | null, entry: WinLoss): WinrateRow => {
  const rate = winrate(entry);
  return { key, label, playerClass, games: entry.games, wins: entry.wins, ties: entry.ties, rate, tone: entry.games < LOW_SAMPLE ? 0 : winrateTone(rate),
    low: entry.games < LOW_SAMPLE };
};

/** Every opponent class of the answer, most met first. */
export function opponentClassRows(stats: ConstructedStats): WinrateRow[] {
  return stats.opponentClasses.map(entry => row(entry.opponentClass, CLASS_LABELS[entry.opponentClass], entry.opponentClass, entry));
}

/**
 * Opponent archetypes over every game of the answer (the server's
 * `opponentArchetypes`), most met first. Games whose archetype the tracker
 * did not recognise are not in it.
 */
export function opponentArchetypeRows(stats: Pick<ConstructedStats, 'opponentArchetypes'>): WinrateRow[] {
  return (stats.opponentArchetypes ?? [])
    .map(entry => row(`${entry.opponentClass}:${entry.opponentArchetype}`, entry.opponentArchetype, entry.opponentClass, entry))
    .sort((left, right) => right.games - left.games || (right.rate ?? 0) - (left.rate ?? 0));
}

export type BreakdownKey = 'classes' | 'opponentClasses' | 'archetypes' | 'opponentArchetypes' | 'lengths';

/** Every way «Подробнее» splits the games of one answer; a split without games is left out. */
export function winrateBreakdowns(stats: ConstructedStats): Array<{ value: BreakdownKey; label: string; rows: WinrateRow[] }> {
  const turns = ({ from, to }: { from: number; to: number | null }) => (to === null ? `${from} ходов и больше` : `${from}–${to} ходов`);
  const all = [
    { value: 'classes' as const, label: 'Мои классы', rows: stats.classes.map(entry =>
      ({ ...row(entry.playerClass, CLASS_LABELS[entry.playerClass], entry.playerClass, entry), average: entry.globalWinrate })) },
    { value: 'opponentClasses' as const, label: 'Классы соперников', rows: opponentClassRows(stats) },
    { value: 'archetypes' as const, label: 'Мои архетипы', rows: stats.archetypes.map(entry =>
      ({ ...row(`${entry.playerClass}:${entry.archetype}`, entry.archetype, entry.playerClass, entry), average: entry.globalWinrate })) },
    { value: 'opponentArchetypes' as const, label: 'Архетипы соперников', rows: opponentArchetypeRows(stats) },
    { value: 'lengths' as const, label: 'Длина игры', rows: (stats.lengths ?? []).filter(entry => entry.games > 0)
      .map(entry => row(String(entry.from), turns(entry), null, entry)) },
  ];
  return all.filter(item => item.rows.length > 0);
}

/** The most played first, or the best win rate first with the small samples after the rest. */
export function sortWinrateRows(rows: readonly WinrateRow[], order: 'games' | 'rate'): WinrateRow[] {
  return [...rows].sort((left, right) => (order === 'rate' ? Number(left.low) - Number(right.low) || (right.rate ?? 0) - (left.rate ?? 0) : 0)
    || right.games - left.games);
}

export type SideSplit = Array<{ side: 'first' | 'coin'; label: string; games: number; wins: number; ties?: number; rate: number | null; tone: Tone }>;

/** Going first against the coin; empty when the tracker sent the turn order for no game. */
export function firstCoinSplit(summary: ConstructedStats['summary']): SideSplit {
  if (summary.first.games + summary.coin.games === 0) return [];
  return [
    { side: 'first' as const, label: 'Первый ход', ...summary.first },
    { side: 'coin' as const, label: 'С монетой', ...summary.coin },
  ].map(item => {
    const rate = winrate(item);
    return { ...item, rate, tone: item.games < LOW_SAMPLE ? 0 : winrateTone(rate) };
  });
}

export type DeckLinePoint = { id: string; startedAt: number; value: number; result: RecentConstructedGame['result'] };

/**
 * The deck's win rate after each of its latest games (at most 50, oldest
 * first). The games before that window are known only as a total, so each
 * point is the deck's real win rate in the period up to that game, not a
 * rate of the window alone. Starts at the deck's fifth game; empty when
 * fewer than two points remain.
 */
export function deckWinrateLine(deck: { games: number; wins: number }, recentGames: readonly RecentConstructedGame[]): DeckLinePoint[] {
  const window = [...recentGames].sort((left, right) => left.startedAt - right.startedAt);
  let games = Math.max(0, deck.games - window.length);
  let wins = Math.max(0, deck.wins - window.filter(game => game.result === 'win').length);
  const points: DeckLinePoint[] = [];
  for (const game of window) {
    games += 1;
    if (game.result === 'win') wins += 1;
    if (games >= MIN_LINE_GAMES) points.push({ id: game.id, startedAt: game.startedAt, value: Math.round((wins / games) * 1_000) / 10, result: game.result });
  }
  return points.length > 1 ? points : [];
}

/** The archetype's win rate of all players, when the answer may compare (`global.availability` «available»). */
export function deckGlobalRate(stats: ConstructedStats, deck: Pick<ConstructedStats['decks'][number], 'archetype' | 'playerClass'>): number | null {
  if (!deck.archetype) return null;
  return stats.archetypes.find(item => item.playerClass === deck.playerClass && item.archetype === deck.archetype)?.globalWinrate ?? null;
}
