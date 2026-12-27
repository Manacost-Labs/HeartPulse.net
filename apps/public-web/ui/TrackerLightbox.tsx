'use client';

import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import type { TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { TrackerCopy, TrackerScreen } from './trackerLandingTypes';

const SWIPE_THRESHOLD_PX = 42;
const SWIPE_AXIS_RATIO = 1.2;

type LightboxProps = {
  items: TrackerScreen[];
  index: number | null;
  ui: TrackerCopy['ui'];
  onClose: () => void;
  onSelect: (nextIndex: number) => void;
};

/** Accessible native `<dialog>` Graphite lightbox with keyboard arrows and axis-filtered touch swipe. */
export function TrackerLightbox({ items, index, ui, onClose, onSelect }: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const current = index !== null ? items[index] : null;
  const isOpen = current !== null;

  const step = useCallback((delta: number) => {
    if (index === null || items.length < 2) return;
    onSelect((index + delta + items.length) % items.length);
  }, [index, items.length, onSelect]);

  const onDialogKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
  });

  const onBackdropClick = useEffectEvent((event: MouseEvent) => {
    if (event.target === dialogRef.current) onClose();
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;
    dialog.addEventListener('keydown', onDialogKeyDown);
    dialog.addEventListener('click', onBackdropClick);
    return () => {
      dialog.removeEventListener('keydown', onDialogKeyDown);
      dialog.removeEventListener('click', onBackdropClick);
    };
  }, [isOpen]);

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) { touchStart.current = null; return; }
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const onTouchCancel = () => { touchStart.current = null; };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.touches.length > 0) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * SWIPE_AXIS_RATIO) {
      step(dx < 0 ? 1 : -1);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="tracker-lightbox"
      aria-label={current?.label ?? ui.tablistLabel}
      onClose={onClose}
    >
      {current && (
        <div className="tracker-lightbox__panel">
          <div className="tracker-lightbox__bar">
            <div className="tracker-lightbox__title" aria-live="polite">
              <span className="tracker-badge">{current.badge}</span>
              <strong>{current.label}</strong>
              {items.length > 1 && index !== null && (
                <span className="tracker-lightbox__counter">{index + 1} / {items.length}</span>
              )}
            </div>
            <button type="button" className="tracker-lightbox__close" onClick={onClose} aria-label={ui.closeLabel}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="tracker-lightbox__stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={onTouchCancel}>
            {items.length > 1 && (
              <button type="button" className="tracker-lightbox__nav tracker-lightbox__nav--prev" onClick={() => step(-1)} aria-label={ui.prevLabel}>
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
            )}
            <img key={current.id} className="tracker-lightbox__img" src={current.src} width={current.width} height={current.height} alt={current.caption} />
            {items.length > 1 && (
              <button type="button" className="tracker-lightbox__nav tracker-lightbox__nav--next" onClick={() => step(1)} aria-label={ui.nextLabel}>
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="tracker-lightbox__caption">{current.caption}</p>
        </div>
      )}
    </dialog>
  );
}
