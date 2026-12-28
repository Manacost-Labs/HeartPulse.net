import './tracker-mulligan.css';
import type { CSSProperties } from 'react';
import { ModeStats, ModeStory } from './TrackerMode';
import { SceneWorld } from './SceneWorld';
import { TrackerFilm } from './TrackerFilm';
import { TrackerPanels } from './TrackerPanels';
import { TrackerActions, TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions, preloadBoard } from './TrackerParts';
import { TRACKER_COPY } from './trackerLandingCopy';
import { MULLIGAN_COPY, type MulliganCopy } from './trackerMulliganCopy';
import { filmScenes, sceneFile, type LandingLang } from './trackerScenes';

/** Where a letter starts, in points of win rate, and its colour, both as in the program (`MulliganGuide.Tiers.cs`, `Theme.axaml`). */
const LETTERS = [
  { letter: 'D', color: '#ff5a4e' }, { letter: 'C', color: '#8790a0', from: -1.5 }, { letter: 'B', color: '#7cc0ff', from: 1.5 },
  { letter: 'A', color: '#8ccf63', from: 5 }, { letter: 'S', color: '#ffc857', from: 8 },
];
/** The part of the line that is drawn. */
const LOW = -9;
const HIGH = 11;
const place = (points: number) => `${((points - LOW) / (HIGH - LOW)) * 100}%`;

/** The letters on one line of points, with the three cards of the first screen standing on it. */
function Scale({ copy }: { copy: MulliganCopy['scale'] }) {
  return (
    <div className="tg-scale">
      <ul className="tg-cards">
        {copy.cards.map(({ name, edge, grade }, index) => (
          <li key={name} data-side={edge > 0 ? 'left' : 'right'} style={{ '--at': place(edge), '--n': index } as CSSProperties}>
            <span>{name}</span>
            <img src={sceneFile(`mull-${grade}.webp`)} width={160} height={198} alt={copy.card(grade.toUpperCase(), edge)} loading="lazy" decoding="async" />
          </li>
        ))}
      </ul>
      <ol className="tg-letters" style={{ gridTemplateColumns: LETTERS.map(({ from = LOW }, index) => `${(LETTERS[index + 1]?.from ?? HIGH) - from}fr`).join(' ') }}>
        {LETTERS.map(({ letter, color, from }) => (
          <li key={letter} style={{ '--grade': color } as CSSProperties}><b>{letter}</b><small>{from === undefined ? copy.below : copy.from(from)}</small></li>
        ))}
      </ol>
    </div>
  );
}

/** The mulligan (`/tracker/mulligan/`): three real cards, then what their grades mean and what they are made of. */
export function TrackerMulligan({ lang }: { lang: LandingLang }) {
  const copy = MULLIGAN_COPY[lang];
  const table = filmScenes('mulligan', lang).scenes[0]?.data;
  preloadBoard('mulligan', lang);

  return (
    <TrackerFrame lang={lang} page="mulligan">
      <section className="tl-band tl-band--hero">
        <TrackerFilm film="mulligan" lang={lang} copy={copy.film} title={<><h1>{copy.title}</h1><p className="tl-lead">{copy.lead}</p></>}>
          <TrackerActions lang={lang} />
          <p className="tl-launch">{TRACKER_COPY[lang].launch}</p>
        </TrackerFilm>
      </section>

      <section id={`tracker-scale-${lang}`} className="tl-band tl-band--scale">
        <TrackerHead title={copy.scale.title} lead={copy.scale.lead} />
        <Scale copy={copy.scale} />
      </section>

      <section id={`tracker-counts-${lang}`} className="tl-band tl-band--match">
        <TrackerHead title={copy.counts.title} lead={copy.counts.lead} />
        <ModeStory points={copy.counts.points} picture={table && (
          <div className="tm-odds"><SceneWorld data={table} lang={lang} stop="hand" alt={copy.counts.alt} sizes="(max-width: 1023px) 225vw, 110vw" /></div>
        )}>
          <p className="tm-note">{copy.counts.note}</p>
        </ModeStory>
      </section>

      <section id={`tracker-panels-${lang}`} className="tl-band tl-band--panels">
        <TrackerHead title={copy.panels.title} lead={copy.panels.lead} />
        <TrackerPanels lang={lang} copy={copy.panels} columns={[['archetype'], ['pool'], ['secrets', 'counters']]} />
      </section>

      <ModeStats page="standard" lang={lang} copy={copy.stats} />
      <TrackerQuestions lang={lang} copy={copy.questions} />
      <TrackerFinal lang={lang} copy={copy.final} />
    </TrackerFrame>
  );
}
