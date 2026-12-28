'use client';

import { useRef, useState } from 'react';
import type { FeaturesCopy, WindowPage } from './trackerFeaturesCopy';
import type { LandingLang } from './trackerScenes';

const windowFile = (page: WindowPage, lang: LandingLang, width: number, type: 'avif' | 'webp') => `/main_assets/app/window/${page}-${lang}-${width}.${type}`;
/** On a phone only the main part of the window is shown, 2.3 times wider than the screen. */
const SIZES = '(max-width: 767px) 230vw, (max-width: 1023px) 92vw, 900px';

/** The window of the program: one picture and the list of its pages. A page's picture loads when somebody points at it, and the previous one stays until it is ready. */
export function TrackerWindow({ lang, copy }: { lang: LandingLang; copy: FeaturesCopy['window'] }) {
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(0);
  const [wanted, setWanted] = useState<number[]>([0]);
  const ready = useRef(new Set([0]));
  const want = (index: number) => setWanted(list => (list.includes(index) ? list : [...list, index]));
  const choose = (index: number) => {
    want(index);
    setActive(index);
    if (ready.current.has(index)) setShown(index);
  };
  const settle = (index: number) => {
    ready.current.add(index);
    if (index === active) setShown(index);
  };
  const page = copy.pages[active] ?? copy.pages[0];
  if (!page) return null;
  return (
    <div className="tl-window">
      <a className="tl-window__stage" href={windowFile(page.id, lang, 2520, 'avif')} target="_blank" rel="noopener" aria-label={`${copy.open}: ${page.title}`}>
        {copy.pages.map(({ id, title }, index) => wanted.includes(index) && (
          <picture key={id} data-shown={index === shown}>
            <source type="image/avif" srcSet={[1260, 2520].map(width => `${windowFile(id, lang, width, 'avif')} ${width}w`).join(', ')} sizes={SIZES} />
            <img src={windowFile(id, lang, 1260, 'webp')} width={1260} height={840} alt={index === shown ? `${copy.alt}: ${title}` : ''} loading="lazy" decoding="async"
              onLoad={() => settle(index)} onError={() => settle(index)} />
          </picture>
        ))}
      </a>
      <div>
        <ul className="tl-window__pages">
          {copy.pages.map(({ id, title, text }, index) => (
            <li key={id} data-active={index === active || undefined}>
              <button
                type="button" aria-pressed={index === active}
                onPointerEnter={() => want(index)} onFocus={() => want(index)}
                onClick={() => choose(index)}
              >{title}</button>
              <div><p>{text}</p></div>
            </li>
          ))}
        </ul>
        <p className="tl-window__note">{copy.note}</p>
      </div>
    </div>
  );
}
