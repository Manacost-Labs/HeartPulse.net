/** What the page of one game shows, computed from its answer (docs/specs/player-stats-pages.md «Game»). */
import type { ArenaRunGame, BattlegroundsGameDetail } from './cabinet';

/** The tribes of a game's tavern, as the game names them. */
const TRIBES: Record<string, string> = {
  ABERRATION: 'Аберрации', BEAST: 'Звери', DEMON: 'Демоны', DRAGON: 'Драконы', ELEMENTAL: 'Элементали', MECHANICAL: 'Механизмы',
  MURLOC: 'Мурлоки', NAGA: 'Наги', PIRATE: 'Пираты', QUILBOAR: 'Свинобразы', UNDEAD: 'Нежить',
};
export const tribeNames = (races: readonly string[]): string[] => races.flatMap(race => TRIBES[race] ?? []).sort((left, right) => left.localeCompare(right, 'ru'));

type Offer = BattlegroundsGameDetail['offers'][number];
const OFFER_KINDS: Record<string, string> = { discover: 'Раскопка', trinket: 'Аксессуар', quest: 'Квест', reward: 'Награда', buddy: 'Компаньон' };
export const offerKind = (kind: string): string => OFFER_KINDS[kind] ?? 'Выбор';
/** The picks after the hero, in the order they were made; the offered heroes have their own block. */
export const tavernPicks = (offers: readonly Offer[]): Offer[] => offers.filter(offer => offer.kind !== 'hero' && offer.offered.length > 0);

/** The heroes offered at the start with the chosen one first; empty while the app sent only the chosen one. */
export function heroChoices({ heroCardId, heroOptions }: Pick<BattlegroundsGameDetail, 'heroCardId' | 'heroOptions'>): string[] {
  const others = [...new Set(heroOptions)].filter(option => option !== heroCardId);
  return others.length ? [heroCardId, ...others] : [];
}

/** Which cards of a hand were sent back: as many copies of a card as the list of the replaced ones names. */
export function replacedInHand(hand: readonly string[], replaced: readonly string[]): boolean[] {
  const left = new Map<string, number>();
  for (const cardId of replaced) left.set(cardId, (left.get(cardId) ?? 0) + 1);
  return hand.map(cardId => {
    const copies = left.get(cardId) ?? 0;
    if (copies) left.set(cardId, copies - 1);
    return copies > 0;
  });
}

export const runScore = (run: readonly ArenaRunGame[]): string =>
  `${run.filter(game => game.result === 'win').length}–${run.filter(game => game.result === 'loss').length}`;
