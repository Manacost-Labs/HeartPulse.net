'use client';

import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import type { LandingLang, TrackerCopy, TrackerScreen } from './trackerLandingTypes';
import { TrackerLightbox } from './TrackerLightbox';

const SWIPE_THRESHOLD_PX = 42;
const SWIPE_AXIS_RATIO = 1.2;
const HERO_SIZES = '(max-width: 768px) 92vw, (max-width: 1200px) 52vw, 720px';

const responsiveSrcSet = (screen: TrackerScreen) => (
  screen.previewSrc && screen.previewWidth
    ? `${screen.previewSrc} ${screen.previewWidth}w, ${screen.src} ${screen.width}w`
    : undefined
);

/** Interactive Graphite presentation showcase with 3D desktop tilt, mobile touch swipe, ARIA tablist and lightbox. */
export function TrackerShowcase({ lang, screens, ui }: {
  lang: LandingLang;
  screens: TrackerScreen[];
  ui: TrackerCopy['ui'];
}) {
  const [slide, setSlide] = useState<{ active: number; visitedMask: number; direction: 'next' | 'prev' }>({
    active: 0,
    visitedMask: 1,
    direction: 'next',
  });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const frameRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const { active, visitedMask, direction } = slide;
  const current = screens[active] ?? screens[0];

  const resetTilt = useCallback(() => {
    if (!frameRef.current) return;
    frameRef.current.style.setProperty('--tilt-x', '0deg');
    frameRef.current.style.setProperty('--tilt-y', '0deg');
  }, []);

  const selectSlide = useCallback((nextIndex: number, explicitDir?: 'next' | 'prev') => {
    const normalized = (nextIndex + screens.length) % screens.length;
    setSlide(prev => ({
      active: normalized,
      visitedMask: prev.visitedMask | (1 << normalized),
      direction: explicitDir ?? (normalized >= prev.active ? 'next' : 'prev'),
    }));
  }, [screens.length]);

  const stepSlide = useCallback((delta: number) => {
    setSlide(prev => {
      const next = (prev.active + delta + screens.length) % screens.length;
      return {
        active: next,
        visitedMask: prev.visitedMask | (1 << next),
        direction: delta >= 0 ? 'next' : 'prev',
      };
    });
  }, [screens.length]);

  const openLightbox = (index: number) => {
    resetTilt();
    setLightboxIndex(index);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    let dir: 'next' | 'prev' = 'next';
    if (event.key === 'ArrowRight') { next = (index + 1) % screens.length; dir = 'next'; }
    else if (event.key === 'ArrowLeft') { next = (index - 1 + screens.length) % screens.length; dir = 'prev'; }
    else if (event.key === 'Home') { next = 0; dir = 'prev'; }
    else if (event.key === 'End') { next = screens.length - 1; dir = 'next'; }
    else return;
    event.preventDefault();
    selectSlide(next, dir);
    tabRefs.current[next]?.focus();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || !frameRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = frameRef.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const y = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    frameRef.current.style.setProperty('--tilt-x', `${(-y * 4).toFixed(2)}deg`);
    frameRef.current.style.setProperty('--tilt-y', `${(x * 4.5).toFixed(2)}deg`);
    frameRef.current.style.setProperty('--glare-x', `${((x + 0.5) * 100).toFixed(1)}%`);
    frameRef.current.style.setProperty('--glare-y', `${((y + 0.5) * 100).toFixed(1)}%`);
  };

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
      stepSlide(dx < 0 ? 1 : -1);
    }
  };

  return (
    <div className="tracker-showcase">
      <div
        ref={frameRef}
        className="tracker-window"
        onPointerMove={onPointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
      >
        <div className="tracker-window__glare" aria-hidden="true" />
        <div className="tracker-window__bar">
          <span className="tracker-window__dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="tracker-window__title">{ui.windowStatus}</span>
          <span className="tracker-window__counter">{active + 1} / {screens.length}</span>
          <div className="tracker-window__controls">
            <button type="button" className="tracker-window__step" onClick={() => stepSlide(-1)} aria-label={ui.prevLabel}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button type="button" className="tracker-window__step" onClick={() => stepSlide(1)} aria-label={ui.nextLabel}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="tracker-window__zoom" onClick={() => openLightbox(active)}>
              <Maximize2 size={14} aria-hidden="true" />
              <span>{ui.zoomLabel}</span>
            </button>
          </div>
        </div>
        <div
          className="tracker-window__viewport"
          data-dir={direction}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
        >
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
                onClick={() => openLightbox(index)}
                aria-label={`${ui.zoomLabel}: ${screen.label}`}
              >
                {(visitedMask & (1 << index)) !== 0 && (
                  <img
                    src={screen.src}
                    srcSet={responsiveSrcSet(screen)}
                    sizes={screen.previewSrc ? HERO_SIZES : undefined}
                    width={screen.width}
                    height={screen.height}
                    loading={lang === 'ru' && index === 0 ? 'eager' : 'lazy'}
                    decoding={lang === 'ru' && index === 0 ? 'sync' : 'async'}
                    fetchPriority={lang === 'ru' && index === 0 ? 'high' : undefined}
                    alt={screen.caption}
                  />
                )}
              </button>
            </div>
          ))}
        </div>
        <div className="tracker-window__mobile-rail" aria-hidden="true">
          <div className="tracker-window__pips">
            {screens.map((screen, index) => (
              <span key={screen.id} className={index === active ? 'tracker-pip tracker-pip--active' : 'tracker-pip'} />
            ))}
          </div>
          <span className="tracker-window__swipe-hint">{ui.swipeHint}</span>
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
            onClick={() => selectSlide(index)}
            onKeyDown={event => onTabKeyDown(event, index)}
          >
            {screen.label}
          </button>
        ))}
      </div>
      <p className="tracker-showcase__caption" aria-live="polite">{current.caption}</p>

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
        <img
          src={shot.src}
          srcSet={responsiveSrcSet(shot)}
          sizes={shot.previewSrc ? (panoramic ? '(max-width: 768px) 94vw, 1120px' : '(max-width: 768px) 94vw, 640px') : undefined}
          width={shot.width}
          height={shot.height}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          alt={shot.caption}
        />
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
