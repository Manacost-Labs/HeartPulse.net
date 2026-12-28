import { useId, useState } from 'react';
import { pluralRu } from '../../../../../shared/text/pluralRu';
import { AnchoredImagePreview } from '../../../../../shared/ui/AnchoredImagePreview';
import type { DeckListCard } from '../../../model/cabinet';

const imageUrl = (cardId: string, variant: 'tile' | 'full' | 'thumb') => `/api/card-image/${encodeURIComponent(cardId)}/${variant}.webp`;

/** The deck's cards by cost, as a deck looks in the game; pointing at a card or pressing it shows the whole card. */
export function CabinetDeckList({ cards }: { cards: readonly DeckListCard[] }) {
  const previewId = useId();
  const [open, setOpen] = useState<{ card: DeckListCard; rect: DOMRect } | null>(null);
  const show = (card: DeckListCard, target: HTMLElement) => setOpen({ card, rect: target.getBoundingClientRect() });
  const close = () => setOpen(null);
  return (
    <>
      <ul className="player-cabinet-decklist">
        {cards.map(card => (
          <li key={card.cardId}>
            <button type="button" aria-describedby={open?.card === card ? previewId : undefined}
              aria-label={`${card.name}, стоимость ${card.cost}${card.count > 1 ? `, ${card.count} ${pluralRu(card.count, 'копия', 'копии', 'копий')}` : ''}`}
              onPointerEnter={event => { if (event.pointerType !== 'touch') show(card, event.currentTarget); }} onPointerLeave={close}
              onFocus={event => show(card, event.currentTarget)} onBlur={close} onClick={event => show(card, event.currentTarget)}>
              <span className="player-cabinet-decklist__cost">{card.cost}</span>
              <span className="player-cabinet-decklist__name">{card.name}</span>
              <img src={imageUrl(card.cardId, 'tile')} alt="" width={256} height={59} loading="lazy" decoding="async" />
              <span className="player-cabinet-decklist__count" data-legendary={card.legendary || undefined}>{card.legendary ? '★' : card.count}</span>
            </button>
          </li>
        ))}
      </ul>
      {open ? <AnchoredImagePreview key={open.card.cardId} id={previewId} previewId={previewId} source={imageUrl(open.card.cardId, 'full')}
        fallbackSource={imageUrl(open.card.cardId, 'thumb')} name={open.card.name} accessibleName={open.card.name} anchorRect={open.rect} bare /> : null}
    </>
  );
}
