import { CLASS_LABELS } from './format';
import type { ConstructedStats } from './stats';

type NamedDeck = Pick<ConstructedStats['decks'][number], 'playerClass' | 'deckName' | 'archetype'>;

export const deckTitle = (deck: NamedDeck): string => deck.deckName ?? deck.archetype ?? CLASS_LABELS[deck.playerClass];

/** The class and the archetype under the deck's own name; «Рыцарь смерти Крови» names its class itself. */
export function deckSubtitle(deck: NamedDeck): string {
  const label = CLASS_LABELS[deck.playerClass];
  const namesClass = deck.archetype?.toLocaleLowerCase('ru').includes(label.toLocaleLowerCase('ru'));
  // Without a name of its own the deck is titled by the archetype or the class: only what the title lacks is left.
  if (!deck.deckName) return deck.archetype && !namesClass ? label : '';
  if (!deck.archetype) return label;
  return namesClass ? deck.archetype : `${label}, ${deck.archetype}`;
}
