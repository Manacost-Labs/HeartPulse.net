import type { BoardCardMeta } from '../../../shared/minionBoard.js';
import type { BattlegroundsStats } from '../model/stats.js';

type Answer = Omit<BattlegroundsStats, 'cards' | 'cardMeta'>;

export type CardReaders = {
  /** Localized names for card ids; missing names fall back to the id on the page. */
  resolveCardNames?: (cardIds: string[]) => Promise<Record<string, string>>;
  /** Printed base stats, rarity and mechanics for Battlegrounds board tokens. */
  resolveCardMeta?: (cardIds: string[]) => Promise<Record<string, BoardCardMeta>>;
};

function boardIds(stats: Answer): string[] {
  const boards = [...stats.ratingSeries.map(point => point.board), ...stats.recentGames.map(game => game.board), stats.strongest?.board ?? []];
  return [...new Set(boards.flat().map(minion => minion.cardId))];
}

/** Localized card names, or none when the lookup is missing or fails. */
export async function cardNames({ resolveCardNames }: CardReaders, cardIds: string[]): Promise<Record<string, string>> {
  return resolveCardNames && cardIds.length ? resolveCardNames(cardIds).catch(() => ({})) : {};
}

/** Board card metadata, or undefined when the lookup is missing or fails. */
export async function cardMeta({ resolveCardMeta }: CardReaders, cardIds: string[]): Promise<Record<string, BoardCardMeta> | undefined> {
  const found = resolveCardMeta && cardIds.length ? await resolveCardMeta(cardIds).catch(() => null) : null;
  return found && Object.keys(found).length ? found : undefined;
}

/** The names of every card the Battlegrounds answer shows and what its boards need to draw the minions. */
export async function withBattlegroundsCards(readers: CardReaders, stats: Answer): Promise<BattlegroundsStats> {
  const boards = boardIds(stats);
  const named = new Set([...boards, ...stats.heroes.map(hero => hero.heroCardId), ...stats.recentGames.map(game => game.heroCardId)]);
  for (const point of stats.ratingSeries) {
    named.add(point.heroCardId);
    if (point.anomalyCardId) named.add(point.anomalyCardId);
  }
  const [cards, meta] = await Promise.all([cardNames(readers, [...named]), cardMeta(readers, boards)]);
  return { ...stats, cards, ...(meta ? { cardMeta: meta } : {}) };
}
