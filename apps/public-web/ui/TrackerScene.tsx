'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play } from 'lucide-react';
import { BOARD_SIZES, boardSrcSet, sceneData, sceneFile, type LandingLang, type SceneId, type Shot } from './trackerScenes';

export type SceneStopCopy = { title: string; text: string };
export type SceneCopy = { alt: string; pause: string; play: string; overlay: string };

/** Reading time of one stop in the automatic tour, camera move included. */
export const TOUR_STEP_MS = 4600;
/** How much of a scene must be on the screen before its overlay switches on and the tour starts. */
const SEEN_SHARE = 0.55;
const PHONE = '(max-width: 767px)';

const cameraStyle = ({ wide, phone }: Shot) => ({
  '--x': wide.x, '--y': wide.y, '--z': wide.zoom,
  '--px': phone.x, '--py': phone.y, '--pz': phone.zoom,
}) as CSSProperties;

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
  const data = sceneData(scene, lang);
  const stageRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [touring, setTouring] = useState(false);
  const [entrance, setEntrance] = useState<'still' | 'waiting' | 'shown'>('still');
  const [overlay, setOverlay] = useState(true);
  const stopCount = stops.length;
  const current = active === null ? null : data.stops[active];
  const shot = current?.shot ?? data.rest;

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
      if (stopCount) setTouring(true);
    }, { threshold: SEEN_SHARE });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [hero, stopCount]);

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
    setTouring(false);
    // Pressed during the tour, the current stop stays: the reader wants to keep looking at it.
    setActive(value => (value === index && !touring ? null : index));
  }, [touring]);
  const toggleTour = () => {
    if (!touring && active === stopCount - 1) setActive(null);
    setTouring(value => !value);
  };

  return (
    <div className={hero ? 'ts ts--hero' : 'ts'} data-entrance={hero ? 'load' : entrance} data-touring={touring || undefined}>
      <div className="ts-stage" ref={stageRef}>
        <div className="ts-world" style={cameraStyle(shot)} data-overlay={overlay ? 'on' : 'off'}>
          {/* The first table never leaves: the next one fades in over it, so a slow picture shows no hole. */}
          {data.boards.map(board => {
            const first = hero && lang === 'ru';
            return (
              <picture key={board} className="ts-board" data-shown={board === data.rest.board || board === shot.board}>
                <source type="image/avif" srcSet={boardSrcSet(board, lang, 'avif')} sizes={BOARD_SIZES} />
                <img
                  src={sceneFile(`${board}-${lang}-1920.webp`)}
                  srcSet={boardSrcSet(board, lang, 'webp')}
                  sizes={BOARD_SIZES}
                  width={1920}
                  height={1080}
                  alt={board === data.rest.board ? copy.alt : ''}
                  loading={first ? 'eager' : 'lazy'}
                  fetchPriority={first ? 'high' : undefined}
                  decoding="async"
                />
              </picture>
            );
          })}
          {data.pieces.map((piece, index) => (
            <img
              key={piece.id}
              className="ts-piece"
              data-piece={piece.id}
              data-enter={piece.enter}
              data-shown={piece.board === shot.board && (!piece.onlyAt || piece.onlyAt === current?.id)}
              style={{ left: `${piece.x}%`, top: `${piece.y}%`, width: `${piece.w}%`, '--i': index } as CSSProperties}
              src={piece.src}
              width={piece.width}
              height={piece.height}
              alt=""
              loading={hero && lang === 'ru' ? undefined : 'lazy'}
              fetchPriority="low"
              decoding="async"
            />
          ))}
        </div>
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
