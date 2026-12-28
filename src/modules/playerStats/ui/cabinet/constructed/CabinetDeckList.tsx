import { pluralRu } from '../../../../../shared/text/pluralRu';
import type { DeckListCard } from '../../../model/cabinet';
import { useCardPreview } from '../useCardPreview';
import './CabinetConstructed.css';

/** The deck's cards by cost, as a deck looks in the game; pointing at a card or pressing it shows the whole card. */
export function CabinetDeckList({ cards }: { cards: readonly DeckListCard[] }) {
  const { list, trigger, preview } = useCardPreview<HTMLUListElement>();
  return (
    <>
      <ul className="player-cabinet-decklist" ref={list}>
        {cards.map(card => (
          <li key={card.cardId}>
            <button {...trigger(card)}
              aria-label={`${card.name}, стоимость ${card.cost}${card.count > 1 ? `, ${card.count} ${pluralRu(card.count, 'копия', 'копии', 'копий')}` : ''}`}>
              <span className="player-cabinet-decklist__cost">{card.cost}</span>
              <span className="player-cabinet-decklist__name">{card.name}</span>
              <img src={`/api/card-image/${encodeURIComponent(card.cardId)}/tile.webp`} alt="" width={256} height={59} loading="lazy" decoding="async" />
              <span className="player-cabinet-decklist__count" data-legendary={card.legendary && card.count === 1 || undefined}>
                {card.legendary && card.count === 1 ? '★' : card.count}</span>
            </button>
          </li>
        ))}
      </ul>
      {preview}
    </>
  );
}
