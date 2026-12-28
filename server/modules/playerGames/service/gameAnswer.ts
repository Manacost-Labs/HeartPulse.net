import type { GameAnswer, GameDetail, HistoryGame } from '../model/cabinet.js';
import type { StatisticsEvent } from '../model/events.js';
import type { PlayerGame } from '../model/game.js';
import { v1Lists } from '../schema/v1Lists.js';
import { NO_ARCHETYPES, archetypesOf } from './archetypeNames.js';
import { constructedDeckKey, deckIdOf } from './deckIdentity.js';
import type { PlayerStatsService } from './playerStats.js';

/** Every card id a game page may show, for one name lookup. */
function cardIdsOf(game: PlayerGame, lists: GameDetail['cardLists']): string[] {
  const ids = new Set<string>([...lists.opponentCards, ...lists.finalDeck, ...Object.values(lists.mulligan ?? {}).flat()]);
  if (game.mode === 'battlegrounds') {
    const detail = game.battlegrounds;
    ids.add(detail.heroCardId);
    if (detail.anomalyCardId) ids.add(detail.anomalyCardId);
    for (const minion of detail.finalBoard) ids.add(minion.cardId);
    for (const id of detail.heroOptions) ids.add(id);
    for (const combat of detail.combats) if (combat.opponentHeroCardId) ids.add(combat.opponentHeroCardId);
    for (const offer of detail.offers) for (const id of [...offer.offered, offer.picked]) if (id) ids.add(id);
  } else if (game.mode !== 'arena') {
    for (const id of [game.constructed.heroCardId, game.constructed.opponentHeroCardId]) if (id) ids.add(id);
  }
  return [...ids];
}

function cardListsOf(payload: Record<string, unknown>): GameDetail['cardLists'] {
  const lists = v1Lists(payload) as { playerMulligan?: GameDetail['cardLists']['mulligan']; opponentDeck?: { observedCards?: string[] };
    finalDeckCardIds?: string[] };
  const mulligan = lists.playerMulligan && Object.keys(lists.playerMulligan).length ? lists.playerMulligan : null;
  return { mulligan, opponentCards: lists.opponentDeck?.observedCards ?? [], finalDeck: lists.finalDeckCardIds ?? [] };
}

/** The own deck and what the opponent showed, as deck lists; the deck code first, then the cards the app listed. */
async function deckListsOf(stats: PlayerStatsService, read: PlayerGame, lists: GameDetail['cardLists']): Promise<GameAnswer['decks']> {
  if (read.mode === 'battlegrounds') return { own: [], opponent: [] };
  const code = read.mode === 'arena' ? read.arena.deckCode : read.constructed.deckCode;
  const [coded, opponent] = await Promise.all([stats.deckCards.list(code), stats.deckCards.listOf(lists.opponentCards)]);
  return { own: coded.length ? coded : await stats.deckCards.listOf(lists.finalDeck), opponent };
}

/** One stored game as its page shows it, without the games around it. */
export async function gameAnswer(stats: PlayerStatsService, userId: string, { event, read }: { event: StatisticsEvent; read: PlayerGame }):
Promise<Omit<GameAnswer, keyof ReturnType<typeof gamesAround>>> {
  const constructed = read.mode === 'standard' || read.mode === 'wild';
  const name = (constructed ? await stats.dictionary() : NO_ARCHETYPES).naming(archetypesOf([read]));
  const cardLists = cardListsOf(event.payload);
  const replayId = stats.replaysOf(userId, [read.id])[read.id] ?? null;
  const base = { id: read.id, startedAt: read.startedAt, durationSeconds: read.durationSeconds, result: read.result, turns: read.turns,
    replayId, cardLists };
  const game: GameDetail = read.mode === 'battlegrounds' ? { ...base, mode: 'battlegrounds', battlegrounds: read.battlegrounds }
    : read.mode === 'arena' ? { ...base, mode: 'arena', arena: read.arena }
      : { ...base, mode: read.mode, deckId: deckIdOf(constructedDeckKey(read.constructed)), constructed: { ...read.constructed,
        archetype: read.constructed.archetype && name(read.constructed.archetype),
        opponentArchetype: read.constructed.opponentArchetype && name(read.constructed.opponentArchetype) } };
  const boardIds = read.mode === 'battlegrounds' ? [...new Set(read.battlegrounds.finalBoard.map(minion => minion.cardId))] : [];
  const [cards, cardMeta, decks] = await Promise.all([
    stats.cardNames(cardIdsOf(read, cardLists)),
    boardIds.length ? stats.cardMeta(boardIds) : Promise.resolve(undefined),
    deckListsOf(stats, read, cardLists),
  ]);
  return { game, decks, cards, ...(cardMeta ? { cardMeta } : {}) };
}

/**
 * The games played right before and after this one, and every game of its
 * Arena run, oldest first. `rows` is the whole history, newest first; a game
 * older than its bound stands alone.
 */
export function gamesAround(rows: readonly HistoryGame[], read: PlayerGame): Pick<GameAnswer, 'previousId' | 'nextId' | 'run'> {
  const at = rows.findIndex(row => row.id === read.id);
  const runId = read.mode === 'arena' ? read.arena.runId : null;
  const run = runId === null ? [] : rows.flatMap(row => (row.mode === 'arena' && row.runId === runId
    ? [{ id: row.id, opponentClass: row.opponentClass, result: row.result }] : [])).reverse();
  return { previousId: at < 0 ? null : rows[at + 1]?.id ?? null, nextId: at < 1 ? null : rows[at - 1].id, run };
}
