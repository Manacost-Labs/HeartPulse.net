/** One card of a deck, as a card row shows it. */
export type DeckCardInfo = { cardId: string; name: string; cost: number; legendary: boolean };
/** One line of a deck list, cheapest first. */
export type DeckListCard = DeckCardInfo & { count: number };

/** The cards a deck is known by, in one row. */
export const KEY_CARDS = 6;

/** Deck code → its cards; an unreadable code gives none. */
export type ReadDeckCards = (deckCode: string) => Array<{ dbfId: number; count: number }>;
export type ResolveDeckCards = (dbfIds: number[]) => Promise<Record<number, DeckCardInfo>>;
/** Card ids → their cards; unknown ids are left out. */
export type ResolveCards = (cardIds: string[]) => Promise<Record<string, DeckCardInfo>>;
