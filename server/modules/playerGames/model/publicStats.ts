import type { ArenaRun, BattlegroundsStats, PlayerStats } from './stats.js';

const DAY_MS = 86_400_000;

/** The UTC start of the day: a visitor sees on which days someone played, not at what time. */
const day = (time: number): number => Math.floor(time / DAY_MS) * DAY_MS;

/** Names and metadata of the cards the public copy still shows: the owner's answer also names those of the boards left out. */
function publicCards({ cards, cardMeta, ratingSeries, heroes }: BattlegroundsStats): Pick<BattlegroundsStats, 'cards' | 'cardMeta'> {
  const shown = new Set(heroes.map(hero => hero.heroCardId));
  for (const { heroCardId, anomalyCardId, board } of ratingSeries) {
    for (const id of [heroCardId, anomalyCardId, ...board.map(minion => minion.cardId)]) if (id) shown.add(id);
  }
  const only = <T>(byId: Record<string, T>) => Object.fromEntries(Object.entries(byId).filter(([id]) => shown.has(id)));
  return { cards: only(cards), ...(cardMeta ? { cardMeta: only(cardMeta) } : {}) };
}

/**
 * The statistics as anyone may see them on `/id/<n>/`. The owner's own view
 * keeps tracker event ids and exact start times; the public copy replaces the
 * ids with positions and rounds every time to the day, so it reveals neither
 * stored identifiers nor when the person is usually online. There is no
 * global comparison (`availability: 'none'`): it would depend on the viewer's
 * subscription, and a visitor should not be offered one on someone's page.
 */
export function publicPlayerStats(stats: PlayerStats): PlayerStats {
  switch (stats.mode) {
    case 'battlegrounds':
      return {
        ...stats,
        ...publicCards(stats),
        global: { ...stats.global, availability: 'none' },
        recentGames: [],
        // The strongest board and the lanes link to the owner's games.
        strongest: null,
        placeGames: [],
        ratingSeries: stats.ratingSeries.map((game, index) => ({ ...game, id: String(index + 1), startedAt: day(game.startedAt) })),
      };
    case 'arena': {
      // The best run is one of the runs; it keeps the same public position.
      const position = new Map(stats.runs.map((run, index) => [run.runId, String(index + 1)]));
      const project = (run: ArenaRun): ArenaRun => ({
        ...run, runId: position.get(run.runId) ?? '0', startedAt: day(run.startedAt), lastPlayedAt: day(run.lastPlayedAt),
        deckCode: null, keyCards: [],
      });
      const { bestRun } = stats.summary;
      return {
        ...stats,
        summary: { ...stats.summary, bestRun: bestRun ? project(bestRun) : null },
        recentGames: [],
        cards: {},
        runs: stats.runs.map(project),
      };
    }
    default:
      return {
        ...stats,
        global: { availability: 'none' },
        recentGames: [],
        // The cabinet's opponent archetypes stay private, as they were in `recentGames`.
        opponentArchetypes: [],
        rankSeries: stats.rankSeries.map((game, index) => ({ ...game, id: String(index + 1), startedAt: day(game.startedAt) })),
        decks: stats.decks.map(deck => ({ ...deck, lastPlayedAt: day(deck.lastPlayedAt) })),
      };
  }
}
