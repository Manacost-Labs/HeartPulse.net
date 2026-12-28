'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play } from 'lucide-react';
import { SceneWorld } from './SceneWorld';
import { BOARD_SIZES, SHOW_STOP_EVENT, TOUR_SIZES, sceneAnchor, sceneData, type LandingLang, type SceneId, type ShowStop } from './trackerScenes';

export type SceneStopCopy = { title: string; text: string };
export type SceneCopy = { alt: string; pause: string; play: string; overlay: string };

/** Reading time of one stop in the automatic tour, camera move included. */
export const TOUR_STEP_MS = 4600;
/** How much of a scene must be on the screen before its overlay switches on and the tour starts. */
const SEEN_SHARE = 0.55;
const PHONE = '(max-width: 767px)';

type Props = {
  scene: SceneId;
  lang: LandingLang;
  copy: SceneCopy;
  stops?: SceneStopCopy[];
  /** The first scene of the page: loads at once and can switch the overlay off. */
  hero?: boolean;
};

/**
 * One table of the game with the overlay on it. The camera moves between the parts of the overlay: by
 * itself once, when the scene is first seen, and on every press. Without JavaScript or motion the whole
 * table and every text stay readable.
 */
export function TrackerScene({ scene, lang, copy, stops = [], hero = false }: Props) {
  const data = useMemo(() => sceneData(scene, lang), [scene, lang]);
  const stageRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [touring, setTouring] = useState(false);
  const [entrance, setEntrance] = useState<'still' | 'waiting' | 'shown'>('still');
  const [overlay, setOverlay] = useState(true);
  const stopCount = stops.length;
  /** Somebody already chose a stop: the automatic tour must not take the camera back. */
  const taken = useRef(false);

  useEffect(() => {
    const stage = stageRef.current;
    if (hero || !stage || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // A scene that is already on the screen (a reload in the middle of the page) keeps its overlay as painted.
    if (stage.getBoundingClientRect().top > innerHeight) setEntrance('waiting');
    const observer = new IntersectionObserver(entries => {
      // `isIntersecting` alone is already true in some browsers when only the edge of the scene shows.
      if (!entries.some(entry => entry.intersectionRatio >= SEEN_SHARE)) return;
      observer.disconnect();
      setEntrance('shown');
      if (stopCount && !taken.current) setTouring(true);
    }, { threshold: SEEN_SHARE });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [hero, stopCount]);

  // The menu of the page opens a scene at the stop it names.
  useEffect(() => {
    const onShow = (event: Event) => {
      const detail = (event as CustomEvent<ShowStop>).detail;
      const index = detail.scene === scene && detail.lang === lang ? data.stops.findIndex(item => item.id === detail.stop) : -1;
      if (index < 0) return;
      taken.current = true;
      setEntrance(value => (value === 'waiting' ? 'shown' : value));
      setTouring(false);
      setActive(index);
    };
    addEventListener(SHOW_STOP_EVENT, onShow);
    return () => removeEventListener(SHOW_STOP_EVENT, onShow);
  }, [scene, lang, data]);

  useEffect(() => {
    if (!touring) return;
    const timer = setTimeout(() => {
      const next = active === null ? 0 : active + 1;
      if (next < stopCount) return setActive(next);
      setTouring(false);
      // The whole table fits a wide screen; on a phone it is only the middle, so rest on the first stop.
      setActive(matchMedia(PHONE).matches ? 0 : null);
    }, active === null ? 1400 : TOUR_STEP_MS);
    return () => clearTimeout(timer);
  }, [touring, active, stopCount]);

  const choose = useCallback((index: number) => {
    taken.current = true;
    setEntrance(value => (value === 'waiting' ? 'shown' : value));
    setTouring(false);
    // Pressed during the tour, the current stop stays: the reader wants to keep looking at it.
    setActive(value => (value === index && !touring ? null : index));
  }, [touring]);
  const toggleTour = () => {
    if (!touring && active === stopCount - 1) setActive(null);
    setTouring(value => !value);
  };

  return (
    <div id={sceneAnchor(scene, lang)} className={hero ? 'ts ts--hero' : 'ts'} data-entrance={hero ? 'load' : entrance} data-touring={touring || undefined}>
      <div className="ts-stage" ref={stageRef}>
        <SceneWorld data={data} lang={lang} stop={active === null ? undefined : data.stops[active]?.id} alt={copy.alt}
          first={hero && lang === 'ru'} overlay={overlay}
          sizes={stopCount ? TOUR_SIZES : BOARD_SIZES} />
        {hero && (
          <button type="button" role="switch" aria-checked={overlay} className="ts-switch" onClick={() => setOverlay(value => !value)}>
            <span>{copy.overlay}</span><i aria-hidden="true" />
          </button>
        )}
        {stopCount > 0 && (
          <button type="button" className="ts-tour" aria-label={touring ? copy.pause : copy.play} onClick={toggleTour}>
            {touring ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
          </button>
        )}
      </div>
      {stopCount > 0 && (
        <ul className="ts-stops" style={{ '--stops': stopCount, '--step': `${TOUR_STEP_MS}ms` } as CSSProperties}>
          {stops.map((stop, index) => (
            <li key={stop.title} data-active={active === index || undefined} data-default={(active === null && index === 0) || undefined}>
              <button type="button" aria-pressed={active === index} onClick={() => choose(index)}>{stop.title}</button>
              <p>{stop.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
