'use client';

import { useEffect, useRef } from 'react';

const CHAPTERS = ['overlay', 'bg', 'features'] as const;

/**
 * Progressive presentation choreography for the HearthPulse landing:
 * - Drives the 2px top scroll-progress beam via GPU `scaleX`
 * - Highlights the active chapter link in the sticky desktop topbar
 * - Arms and reveals below-the-fold `[data-reveal]` items on scroll
 *   (desktop & mobile), while keeping SSR, reduced-motion, and RU/EN switches visible
 */
export function TrackerPresentationMotion() {
  const beamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.tracker-home');
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = [...root.querySelectorAll<HTMLElement>('[data-reveal]')];

    let observer: IntersectionObserver | null = null;
    if (!reduced && 'IntersectionObserver' in window) {
      const thresholdY = window.innerHeight * 0.94;
      observer = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const target = entry.target as HTMLElement;
            target.dataset.revealState = 'visible';
            observer?.unobserve(target);
          }
        },
        { threshold: 0.01, rootMargin: '0px' },
      );

      for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        if (rect.height > 0 && rect.top > thresholdY) {
          node.dataset.revealState = 'armed';
          observer.observe(node);
        } else {
          node.dataset.revealState = 'visible';
        }
      }
    } else {
      for (const node of nodes) node.dataset.revealState = 'visible';
    }

    let rafId = 0;
    const syncPassedNodes = () => {
      const cutoff = window.innerHeight * 0.98;
      for (const node of nodes) {
        if (node.dataset.revealState !== 'armed') continue;
        const rect = node.getBoundingClientRect();
        if (rect.height > 0 && rect.top <= cutoff) {
          node.dataset.revealState = 'visible';
          observer?.unobserve(node);
        }
      }
    };

    const updateScroll = () => {
      rafId = 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      beamRef.current?.style.setProperty('--hp-scroll-progress', progress.toFixed(4));

      const activeLang = root.querySelector<HTMLInputElement>('#app-landing-en')?.checked ? 'en' : 'ru';
      let currentChapter = '';
      const probeY = window.innerHeight * 0.38;
      for (const chapter of CHAPTERS) {
        const section = document.getElementById(`tracker-${chapter}-${activeLang}`);
        if (section && section.getBoundingClientRect().top <= probeY) currentChapter = chapter;
      }
      for (const link of root.querySelectorAll<HTMLAnchorElement>('.tracker-topbar-nav a')) {
        const href = link.getAttribute('href') ?? '';
        const active = Boolean(currentChapter) && href.includes(`-${currentChapter}-`);
        if (active) link.dataset.active = 'true';
        else delete link.dataset.active;
      }
      syncPassedNodes();
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    root.addEventListener('change', onScroll);

    return () => {
      observer?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      root.removeEventListener('change', onScroll);
    };
  }, []);

  return (
    <div className="tracker-scroll-track" aria-hidden="true">
      <div ref={beamRef} className="tracker-scroll-beam" />
    </div>
  );
}
