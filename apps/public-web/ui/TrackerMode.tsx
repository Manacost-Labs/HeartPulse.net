import './tracker-mode.css';
import type { ReactNode } from 'react';
import { TrackerHead } from './TrackerParts';
import type { Point, ShotCopy } from './trackerModeCopy';
import type { LandingLang } from './trackerScenes';

/** Facts of a mode page: a name and a sentence each. */
export function ModePoints({ points }: { points: Point[] }) {
  return (
    <ul className="tm-points">
      {points.map(({ title, text }) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
    </ul>
  );
}

/** A picture on one side and the facts about it on the other. */
export function ModeStory({ picture, points, children }: { picture: ReactNode; points: Point[]; children?: ReactNode }) {
  return (
    <div className="tm-story">
      {picture}
      <div><ModePoints points={points} />{children}</div>
    </div>
  );
}

/** The page of the mode in the program, with what it counts. */
export function ModeStats({ page, lang, copy }: { page: 'battlegrounds' | 'arena' | 'standard' | 'history'; lang: LandingLang; copy: ShotCopy }) {
  const file = (width: number, type: string) => `/main_assets/app/window/${page}-${lang}-${width}.${type}`;
  return (
    <section id={`tracker-after-${lang}`} className="tl-band tl-band--after">
      <TrackerHead title={copy.title} lead={copy.lead} />
      <div className="tm-window">
        <a href={file(2520, 'avif')} target="_blank" rel="noopener" aria-label={copy.open}>
          <picture>
            <source type="image/avif" srcSet={[1260, 2520].map(width => `${file(width, 'avif')} ${width}w`).join(', ')} sizes="(max-width: 767px) 230vw, (max-width: 1440px) 92vw, 1296px" />
            <img src={file(1260, 'webp')} width={1260} height={840} alt={copy.alt} loading="lazy" decoding="async" />
          </picture>
        </a>
        <ModePoints points={copy.points} />
        <p className="tm-note">{copy.note}</p>
      </div>
    </section>
  );
}
