'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { SceneWorld } from './SceneWorld';
import { BOARD_SIZES, SHOW_STOP_EVENT, TOUR_SIZES, filmScenes, sceneAnchor, type LandingLang, type ShowStop } from './trackerScenes';

export type FilmCopy = {
  alt: string;
  overlay: string;
  pause: string;
  play: string;
  /** What a player asks at the table and what the overlay answers. One per shot of `filmScenes`, in its order. */
  shots: { question: string; answer: string }[];
};

/** The title stays long enough to be read before the film leaves it. */
const TITLE_MS = 3600;
const SHOT_MS = 3000;
/** The bare table and the question first, then the overlay with the answer. */
const ANSWER_MS = 800;
/** A picture that is still on its way holds the film. */
const PICTURE_MS = 300;
/** The film stops while less of it is on the screen. */
const SEEN_SHARE = 0.4;

const Words = ({ text }: { text: string }) => text.split(' ').map((word, index) => (
  <span key={index} className="tf-word" style={{ '--i': index } as CSSProperties}><span>{word}</span>{' '}</span>
));

/**
 * The first screen as an advertisement: the title, then the questions of a game one after another over its
 * tables, each answered by the overlay, and the title again. It plays once; the buttons lead to any shot.
 * Without JavaScript or motion the title and the first table with its overlay stay.
 */
export function TrackerFilm({ lang, copy, title, children }: {
  lang: LandingLang;
  copy: FilmCopy;
  title: ReactNode;
  children: ReactNode;
}) {
  const { scenes, shots } = useMemo(() => filmScenes(lang), [lang]);
  const stageRef = useRef<HTMLDivElement>(null);
  /** 0 is the title, 1… are the questions. */
  const [shot, setShot] = useState(0);
  const [answered, setAnswered] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [overlay, setOverlay] = useState(true);
  /** Somebody already took the film over: it must not start by itself. */
  const taken = useRef(false);
  const current = shot ? shots[shot - 1] : undefined;
  const sceneId = current?.scene ?? 'mulligan';

  // The other tables wait until the page has loaded: they must not slow the first screen down.
  useEffect(() => {
    let timer = 0;
    const begin = () => {
      timer = window.setTimeout(() => {
        setLoaded(true);
        if (!taken.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
      }, PICTURE_MS);
    };
    if (document.readyState === 'complete') begin();
    else addEventListener('load', begin, { once: true });
    return () => {
      clearTimeout(timer);
      removeEventListener('load', begin);
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let visible = false;
    const update = () => setSeen(visible && !document.hidden);
    const observer = new IntersectionObserver(entries => {
      visible = (entries.at(-1)?.intersectionRatio ?? 0) >= SEEN_SHARE;
      update();
    }, { threshold: [0, SEEN_SHARE] });
    observer.observe(stage);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (answered) return;
    const timer = setTimeout(() => setAnswered(true), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answered, shot]);

  useEffect(() => {
    if (!playing || !seen) return;
    let timer = 0;
    const next = shot < shots.length ? shot + 1 : 0;
    const cut = () => {
      const board = next && stageRef.current?.querySelector<HTMLImageElement>(
        `[data-scene="${shots[next - 1].scene}"] [data-board="${shots[next - 1].board}"] img`,
      );
      if (board && !board.naturalWidth) {
        timer = window.setTimeout(cut, PICTURE_MS);
        return;
      }
      setShot(next);
      setAnswered(next === 0);
      if (next === 0) setPlaying(false);
    };
    timer = window.setTimeout(cut, shot ? SHOT_MS : TITLE_MS);
    return () => clearTimeout(timer);
  }, [playing, seen, shot, shots]);

  const choose = useCallback((index: number, play = false) => {
    taken.current = true;
    setLoaded(true);
    setPlaying(play);
    setAnswered(index === 0);
    setShot(index);
  }, []);
  const toggle = () => {
    // Somebody who asks for the film has already read the title.
    if (!playing && !shot) return choose(1, true);
    taken.current = true;
    setPlaying(!playing);
  };
  // «Муллиган» in the menu of the page opens the first shot; the other tables have scenes of their own below.
  useEffect(() => {
    const onShow = (event: Event) => {
      const { scene, lang: shown } = (event as CustomEvent<ShowStop>).detail;
      if (scene === 'mulligan' && shown === lang) choose(1);
    };
    addEventListener(SHOW_STOP_EVENT, onShow);
    return () => removeEventListener(SHOW_STOP_EVENT, onShow);
  }, [choose, lang]);
  const switchOverlay = () => {
    taken.current = true;
    setPlaying(false);
    setAnswered(true);
    setOverlay(value => !value);
  };

  return (
    <div id={sceneAnchor('mulligan', lang)} className="ts ts--hero tf" data-entrance="load" data-shot={shot} data-playing={(playing && seen) || undefined}
      style={{ '--shot': `${SHOT_MS}ms` } as CSSProperties}>
      <div className="ts-stage tf-stage" ref={stageRef}>
        {scenes.map(({ id, data }, index) => (index === 0 || loaded) && (
          <div key={id} className="tf-layer" data-scene={id} data-shown={id === sceneId}>
            <SceneWorld data={data} lang={lang} stop={id === sceneId ? current?.id : undefined} alt={index === 0 ? copy.alt : ''}
              first={index === 0 && lang === 'ru'} overlay={overlay && answered && id === sceneId}
              sizes={index === 0 ? BOARD_SIZES : TOUR_SIZES} />
          </div>
        ))}
      </div>
      <div className="tf-words">
        <div className="tf-title" data-shown={shot === 0}>{title}</div>
        {/* The same questions are the names of the buttons below. */}
        <div className="tf-questions" aria-hidden="true">
          {copy.shots.map(({ question, answer }, index) => (
            <div key={question} data-shown={shot === index + 1}>
              <p><Words text={question} /></p>
              <p className="tf-answer" data-shown={answered}>{answer}</p>
            </div>
          ))}
        </div>
        {children}
      </div>
      <div className="tf-controls">
        <button type="button" className="tf-play" aria-label={playing ? copy.pause : copy.play} onClick={toggle}>
          {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
        </button>
        <ul>
          {copy.shots.map(({ question }, index) => (
            <li key={question} data-state={shot === index + 1 ? 'now' : shot > index + 1 ? 'past' : undefined}>
              <button type="button" aria-label={question} aria-pressed={shot === index + 1} onClick={() => choose(shot === index + 1 && !playing ? 0 : index + 1)} />
            </li>
          ))}
        </ul>
        <button type="button" role="switch" aria-checked={overlay} className="ts-switch" onClick={switchOverlay}>
          <span>{copy.overlay}</span><i aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
