import '@/src/app/shell/graphite-heading.css';
import '@/src/app/shell/graphite-shell.css';
import './tracker-landing.css';
import './tracker-menu.css';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import type { TrackerPage } from '@/src/app/routing/trackerPages';
import { TrackerHeader } from './TrackerHeader';
import { TrackerProfileLink } from './TrackerProfileLink';
import { TRACKER_COPY } from './trackerLandingCopy';
import { menuCopy } from './trackerMenuCopy';
import { BOARD_SIZES, PHONE, boardSrcSet, phoneBoard, sceneFile, type BoardId, type LandingLang } from './trackerScenes';

const HEADING_FONT = '/fonts/tracker/rubik-600-2026-12.woff2';

/** What every tracker page has: its language, the bar with the menu and the font of the headings. */
export function TrackerFrame({ lang, page, children }: { lang: LandingLang; page: TrackerPage; children: ReactNode }) {
  preload(HEADING_FONT, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <div className="tracker-home" lang={lang}>
      <div className="tl" id={`tracker-${lang}`}>
        <TrackerHeader lang={lang} page={page} copy={menuCopy(lang, page)} />
        {children}
      </div>
    </div>
  );
}

/** React does not preload pictures inside <picture>, and the table is what the first screen paints. */
export function preloadBoard(board: BoardId, lang: LandingLang, phone = phoneBoard(board, lang)) {
  preload(phone, { as: 'image', type: 'image/avif', fetchPriority: 'high', media: PHONE });
  preload(sceneFile(`${board}-${lang}-1080.avif`), {
    as: 'image', type: 'image/avif', fetchPriority: 'high', media: '(min-width: 768px)',
    imageSrcSet: boardSrcSet(board, lang, 'avif'), imageSizes: BOARD_SIZES,
  });
}

export function TrackerActions({ lang }: { lang: LandingLang }) {
  const copy = TRACKER_COPY[lang];
  return (
    <div className="tl-actions">
      <TrackerProfileLink className="tl-button tracker-profile" create={copy.profile} mine={copy.mine} />
      <a className="tl-link" href="https://t.me/manacost_ru" target="_blank" rel="noopener">{copy.news}</a>
    </div>
  );
}

/** What the first and the last screen end with: when the tracker comes out and what to do now. */
export function TrackerStart({ lang }: { lang: LandingLang }) {
  return <><p className="tl-launch">{TRACKER_COPY[lang].launch}</p><TrackerActions lang={lang} /></>;
}

export function TrackerHead({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="tl-head">
      <h2>{title}</h2>
      <p>{lead}</p>
    </div>
  );
}

export type QuestionsCopy = { title: string; links: { label: string; href: string }[]; items: { title: string; text: string }[] };

export function TrackerQuestions({ lang, copy }: { lang: LandingLang; copy: QuestionsCopy }) {
  return (
    <section id={`tracker-questions-${lang}`} className="tl-band tl-band--questions">
      <div className="tl-questions">
        <div>
          <h2>{copy.title}</h2>
          {copy.links.map(({ label, href }) => <a key={href} className="tl-link" href={href}>{label}</a>)}
        </div>
        <div>
          {copy.items.map((item, index) => (
            <details key={item.title} name={`tracker-questions-${lang}`} open={index === 0}>
              <summary>{item.title}</summary>
              <p>{item.text}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The last screen: a table again, dark enough to read over, and the button. */
export function TrackerFinal({ lang, copy }: { lang: LandingLang; copy: { title: string; text: string } }) {
  return (
    <section className="tl-band tl-band--final">
      <picture>
        <source type="image/avif" srcSet={boardSrcSet('fight', lang, 'avif')} sizes="100vw" />
        <img className="tl-final__board" src={sceneFile(`fight-${lang}-1920.webp`)} width={1920} height={1080} alt="" loading="lazy" decoding="async" />
      </picture>
      <div className="tl-final">
        <h2>{copy.title}</h2>
        <p className="tl-lead">{copy.text}</p>
        <TrackerStart lang={lang} />
      </div>
    </section>
  );
}
