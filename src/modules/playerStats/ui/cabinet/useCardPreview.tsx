import { useEffect, useId, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { AnchoredImagePreview } from '../../../../shared/ui/AnchoredImagePreview';
import { cardRenderUrl } from '../../../../shared/ui/cardRenderUrl';

type Card = { cardId: string; name: string };

/**
 * The whole card beside the list it was pointed at, focused or pressed in.
 * `trigger(card)` goes on each card's button, `list` on the list around them,
 * `preview` anywhere in the output.
 */
export function useCardPreview<List extends HTMLElement>(): {
  list: RefObject<List | null>; trigger: (card: Card, key?: string) => object; preview: ReactNode;
} {
  const previewId = useId();
  const [open, setOpen] = useState<{ card: Card; key: string; rect: DOMRect } | null>(null);
  const list = useRef<List>(null);
  const shown = open !== null;
  const close = () => setOpen(null);
  // The preview hides itself on Escape, scroll and resize: the list forgets it too, so the same card opens again.
  // A tap does not focus a button everywhere, so a press outside the cards closes it as well as a blur.
  useEffect(() => {
    if (!shown) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(null); };
    const onPress = (event: globalThis.PointerEvent) => {
      const button = (event.target as Element).closest?.('button');
      if (!button || !list.current?.contains(button)) setOpen(null);
    };
    const onMove = () => setOpen(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPress);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPress);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [shown]);
  /** `key` tells copies of one card apart. */
  const trigger = (card: Card, key = card.cardId) => {
    const openAt = (element: HTMLElement) => setOpen({ card, key, rect: element.getBoundingClientRect() });
    const show = (event: MouseEvent<HTMLElement>) => openAt(event.currentTarget);
    // The focus may scroll the card into view, and a scroll closes the preview: it opens once that scroll is reported.
    const showFocused = ({ currentTarget: element }: FocusEvent<HTMLElement>) => window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => { if (document.activeElement === element) openAt(element); }));
    return {
      type: 'button' as const,
      'aria-describedby': open?.key === key ? previewId : undefined,
      onPointerEnter: (event: PointerEvent<HTMLElement>) => { if (event.pointerType !== 'touch') show(event); },
      onPointerLeave: close, onFocus: showFocused, onBlur: close, onClick: show,
    };
  };
  const preview = open ? (
    <AnchoredImagePreview key={open.key} id={previewId} previewId={previewId} source={cardRenderUrl(open.card.cardId)}
      fallbackSource={`/api/card-image/${encodeURIComponent(open.card.cardId)}/full.webp`} name={open.card.name} accessibleName={open.card.name}
      anchorRect={open.rect} bare />
  ) : null;
  return { list, trigger, preview };
}
