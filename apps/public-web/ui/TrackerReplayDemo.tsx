'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Play } from 'lucide-react';
import { browserHasWebGl, replayFrameFallback, replayPanelHeight } from '@/apps/public-web/lib/replay3dFrame';
import { sceneFile, type LandingLang } from './trackerScenes';

/** A made-up Battlegrounds turn 11: the demo carries no player's data. Step 3 is the start of the fight.
 *  The file is an `.hpr` replay named `.txt`: production serves `public/` by known file types and answers 404 to the rest. */
const demoSrc = (lang: LandingLang) =>
  `/replay-player/app.html?src=${encodeURIComponent('/main_assets/app/scenes/demo-fight.txt')}&assets=%2Freplay-assets%2F&lang=${lang}&step=3&autoplay=1`;

type Props = { lang: LandingLang; copy: { alt: string; play: string; title: string; failed: string } };

/** The picture of the 3D player; a press replaces it with the player itself, so nobody downloads it unasked. */
export function TrackerReplayDemo({ lang, copy }: Props) {
  const [state, setState] = useState<'poster' | 'playing' | 'failed'>('poster');
  const [panel, setPanel] = useState<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    // The pressed button is gone or disabled now: keep the keyboard where the result is.
    if (state === 'failed') statusRef.current?.focus({ preventScroll: true });
    if (state !== 'playing') return;
    frameRef.current?.focus();
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (replayFrameFallback(event.data)) setState('failed');
      const height = replayPanelHeight(event.data);
      if (height !== null) setPanel(height);
    };
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, [state]);

  return (
    <div className="tl-replay" data-state={state}>
      {state === 'playing' ? (
        <iframe
          ref={frameRef}
          className="tl-replay__frame"
          src={demoSrc(lang)}
          title={copy.title}
          allow="fullscreen; autoplay"
          style={panel === null ? undefined : { '--panel': `${panel}px` } as CSSProperties}
        />
      ) : (
        <button type="button" className="tl-replay__poster" onClick={() => setState(browserHasWebGl(document) ? 'playing' : 'failed')} disabled={state === 'failed'}>
          <picture>
            <source type="image/avif" srcSet={`${sceneFile(`replay-${lang}.avif`)} 1600w, ${sceneFile(`replay-${lang}-2592.avif`)} 2592w`} sizes="(max-width: 767px) 200vw, 1296px" />
            <img src={sceneFile(`replay-${lang}.webp`)} width={1600} height={1010} alt={copy.alt} loading="lazy" decoding="async" />
          </picture>
          <span className="tl-replay__play"><Play size={20} fill="currentColor" aria-hidden="true" />{copy.play}</span>
        </button>
      )}
      <p ref={statusRef} className="tl-replay__status" role="status" tabIndex={-1}>{state === 'failed' ? copy.failed : ''}</p>
    </div>
  );
}
