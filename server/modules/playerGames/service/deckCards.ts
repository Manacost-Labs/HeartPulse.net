import { KEY_CARDS, type DeckListCard, type ReadDeckCards, type ResolveCards, type ResolveDeckCards } from '../model/deckCards.js';
import type { ArenaStats, ConstructedStats } from '../model/stats.js';

type Card = DeckListCard;
const byName = (left: Card, right: Card) => left.name.localeCompare(right.name, 'ru');
const byCost = (left: Card, right: Card) => left.cost - right.cost || byName(left, right);

/** The cards a deck is known by, as the desktop app picks them: its legendaries, then its most expensive cards; cheapest first. */
export function keyCardsOf(deck: readonly Card[]): Card[] {
  return [...deck].sort((left, right) => Number(right.legendary) - Number(left.legendary) || right.cost - left.cost || byName(left, right))
    .slice(0, KEY_CARDS).sort(byCost);
}

export type KeyCards = {
  /** Card ids of the deck's row; empty for no code, an unreadable one or cards the site does not know. */
  of: (deckCode: string | null | undefined) => string[];
  names: Record<string, string>;
};

/**
 * Deck codes as cards. Without the readers, or when the card data does not
 * answer, every deck simply has no cards: the statistics never fail with it.
 */
export function createDeckCards(read: ReadDeckCards | undefined, resolve: ResolveDeckCards | undefined,
  resolveCards?: ResolveCards) {
  async function lists(deckCodes: Iterable<string>): Promise<Map<string, Card[]>> {
    const decks = new Map([...new Set(deckCodes)].map(code => [code, read?.(code) ?? []]));
    const dbfIds = [...new Set([...decks.values()].flat().map(card => card.dbfId))];
    if (!resolve || !dbfIds.length) return new Map();
    const known = await resolve(dbfIds).catch(() => null);
    if (!known) return new Map();
    return new Map([...decks].map(([code, cards]) => [code,
      cards.flatMap(({ dbfId, count }) => (known[dbfId] ? [{ ...known[dbfId], count }] : [])).sort(byCost)]));
  }

  return {
    /** A whole deck, cheapest card first. */
    list: async (deckCode: string | null): Promise<Card[]> => (deckCode ? (await lists([deckCode])).get(deckCode) ?? [] : []),

    /** A list of card ids with copies as a deck list, cheapest card first; cards the site does not know are left out. */
    async listOf(cardIds: readonly string[]): Promise<Card[]> {
      if (!resolveCards || !cardIds.length) return [];
      const counts = new Map<string, number>();
      for (const id of cardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
      const known = await resolveCards([...counts.keys()]).catch((): Record<string, never> => ({}));
      return [...counts].flatMap(([id, count]) => (Object.hasOwn(known, id) ? [{ ...known[id], count }] : [])).sort(byCost);
    },

    async keyCards(deckCodes: Iterable<string | null | undefined>): Promise<KeyCards> {
      const known = await lists([...deckCodes].filter((code): code is string => Boolean(code)));
      const rows = new Map([...known].map(([code, deck]) => [code, keyCardsOf(deck)]));
      return {
        of: code => (code ? rows.get(code)?.map(card => card.cardId) ?? [] : []),
        names: Object.fromEntries([...rows.values()].flat().map(card => [card.cardId, card.name])),
      };
    },
  };
}

export type DeckCards = ReturnType<typeof createDeckCards>;

export async function withDeckKeyCards(stats: ConstructedStats, deckCards: DeckCards): Promise<ConstructedStats> {
  const keyCards = await deckCards.keyCards(stats.decks.map(deck => deck.deckCode));
  return { ...stats, cards: keyCards.names, decks: stats.decks.map(deck => ({ ...deck, keyCards: keyCards.of(deck.deckCode) })) };
}

export async function withRunKeyCards(stats: ArenaStats, deckCards: DeckCards): Promise<ArenaStats> {
  const { bestRun } = stats.summary;
  const keyCards = await deckCards.keyCards([...stats.runs, ...(bestRun ? [bestRun] : [])].map(run => run.deckCode));
  const shown = <T extends ArenaStats['runs'][number]>(run: T): T => ({ ...run, keyCards: keyCards.of(run.deckCode) });
  return { ...stats, cards: keyCards.names, runs: stats.runs.map(shown), summary: { ...stats.summary, bestRun: bestRun && shown(bestRun) } };
}
