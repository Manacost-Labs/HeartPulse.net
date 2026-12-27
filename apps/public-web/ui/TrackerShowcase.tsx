'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import type { LandingLang, TrackerCopy, TrackerScreen } from './trackerLandingContent';

type LightboxProps = {
  items: TrackerScreen[];
  index: number | null;
  ui: TrackerCopy['ui'];
  onClose: () => void;
  onSelect: (nextIndex: number) => void;
};

function TrackerLightbox({ items, index, ui, onClose, onSelect }: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = index !== null ? items[index] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) dialog.showModal();
    if (!current && dialog.open) dialog.close();
  }, [current]);

  const step = useCallback((delta: number) => {
    if (index === null || items.length < 2) return;
    onSelect((index + delta + items.length) % items.length);
  }, [index, items.length, onSelect]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
  };

  return (
    <dialog
      ref={dialogRef}
      className="tracker-lightbox"
      aria-label={current?.label ?? ui.tablistLabel}
      onClose={onClose}
      onKeyDown={handleKeyDown}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      {current && (
        <div className="tracker-lightbox__panel">
          <div className="tracker-lightbox__bar">
            <div className="tracker-lightbox__title">
              <span className="tracker-badge">{current.badge}</span>
              <strong>{current.label}</strong>
            </div>
            <button type="button" className="tracker-lightbox__close" onClick={onClose} aria-label={ui.closeLabel}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="tracker-lightbox__stage">
            {items.length > 1 && (
              <button type="button" className="tracker-lightbox__nav tracker-lightbox__nav--prev" onClick={() => step(-1)} aria-label={ui.prevLabel}>
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
            )}
            <img src={current.src} width={current.width} height={current.height} alt={current.caption} />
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

/** Interactive Graphite showcase with ARIA tablist, zero-CLS 3:2 stage and in-page lightbox. */
export function TrackerShowcase({ lang, screens, ui }: {
  lang: LandingLang;
  screens: TrackerScreen[];
  ui: TrackerCopy['ui'];
}) {
  const [active, setActive] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = screens[active] ?? screens[0];

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % screens.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + screens.length) % screens.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = screens.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="tracker-showcase">
      <div className="tracker-window">
        <div className="tracker-window__bar">
          <span className="tracker-window__dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="tracker-window__title">{ui.windowStatus}</span>
          <button type="button" className="tracker-window__zoom" onClick={() => setLightboxIndex(active)}>
            <Maximize2 size={14} aria-hidden="true" />
            <span>{ui.zoomLabel}</span>
          </button>
        </div>
        <div className="tracker-window__viewport">
          {screens.map((screen, index) => (
            <div
              key={screen.id}
              id={`tracker-panel-${lang}-${screen.id}`}
              role="tabpanel"
              aria-labelledby={`tracker-tab-${lang}-${screen.id}`}
              hidden={index !== active}
              className="tracker-window__slide"
            >
              <button
                type="button"
                className="tracker-shot-trigger"
                onClick={() => setLightboxIndex(index)}
                aria-label={`${ui.zoomLabel}: ${screen.label}`}
              >
                <img
                  src={screen.src}
                  width={screen.width}
                  height={screen.height}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : undefined}
                  alt={screen.caption}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="tracker-tabs" role="tablist" aria-label={ui.tablistLabel}>
        {screens.map((screen, index) => (
          <button
            key={screen.id}
            ref={node => { tabRefs.current[index] = node; }}
            id={`tracker-tab-${lang}-${screen.id}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls={`tracker-panel-${lang}-${screen.id}`}
            tabIndex={index === active ? 0 : -1}
            className="tracker-tab"
            onClick={() => setActive(index)}
            onKeyDown={event => onTabKeyDown(event, index)}
          >
            {screen.label}
          </button>
        ))}
      </div>
      <p className="tracker-showcase__caption">{current.caption}</p>

      <TrackerLightbox items={screens} index={lightboxIndex} ui={ui} onClose={() => setLightboxIndex(null)} onSelect={setLightboxIndex} />
    </div>
  );
}

/** Single clickable spotlight screenshot backed by the same Graphite lightbox. */
export function TrackerSpotlightShot({ shot, ui, panoramic = false }: {
  shot: TrackerScreen;
  ui: TrackerCopy['ui'];
  panoramic?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <figure className={panoramic ? 'tracker-spotlight__figure tracker-spotlight__figure--panoramic' : 'tracker-spotlight__figure'}>
      <button
        type="button"
        className="tracker-shot-trigger tracker-shot-trigger--card"
        onClick={() => setOpen(true)}
        aria-label={`${ui.zoomLabel}: ${shot.label}`}
      >
        <img src={shot.src} width={shot.width} height={shot.height} loading="lazy" alt={shot.caption} />
        <span className="tracker-shot-trigger__hint" aria-hidden="true">
          <Maximize2 size={14} />
          {ui.zoomLabel}
        </span>
      </button>
      <figcaption>{shot.caption}</figcaption>
      <TrackerLightbox items={[shot]} index={open ? 0 : null} ui={ui} onClose={() => setOpen(false)} onSelect={() => {}} />
    </figure>
  );
}
