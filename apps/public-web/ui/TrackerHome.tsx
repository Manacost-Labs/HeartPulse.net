import './tracker-shell-graphite.css';
import './tracker-landing.css';
import { preload } from 'react-dom';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { TrackerScene } from './TrackerScene';
import { TRACKER_COPY, type TrackerCopy } from './trackerLandingCopy';
import { BOARD_SIZES, boardSrcSet, sceneFile, type LandingLang } from './trackerScenes';

const HEADING_FONT = '/fonts/tracker/rubik-600-2026-12.woff2';

function Actions({ copy }: { copy: TrackerCopy }) {
  return (
    <div className="tl-actions">
      <a className="tl-button tracker-profile" href="/?login">{copy.profile}</a>
      <a className="tl-link" href="https://hs-manacost.ru/meta/">{copy.stats}</a>
    </div>
  );
}

function Head({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="tl-head">
      <h2>{title}</h2>
      <p>{lead}</p>
    </div>
  );
}

/** The tracker landing in one language: game scenes first, words second. */
export function TrackerHome({ lang }: { lang: LandingLang }) {
  const copy = TRACKER_COPY[lang];
  if (lang === 'ru') {
    // React does not preload pictures inside <picture>, and the table is what the first screen paints.
    preload(sceneFile('mulligan-ru-1080.avif'), {
      as: 'image', type: 'image/avif', fetchPriority: 'high',
      imageSrcSet: boardSrcSet('mulligan', 'ru', 'avif'), imageSizes: BOARD_SIZES,
    });
    preload(HEADING_FONT, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }

  return (
    <div className="tl">
      <section className="tl-band tl-band--hero">
        <header className="tl-hero">
          <div>
            {lang === 'ru' ? <h1>{copy.title}</h1> : <div className="tl-hero__title" role="heading" aria-level={1}>{copy.title}</div>}
            <p className="tl-launch">{copy.launch}</p>
          </div>
          <div>
            <p className="tl-lead">{copy.lead}</p>
            <Actions copy={copy} />
          </div>
        </header>
        <TrackerScene scene="mulligan" lang={lang} copy={copy.hero.scene} hero />
        <p className="tl-under"><b>{copy.hero.title}.</b> {copy.hero.text}</p>
      </section>

      <section id={`tracker-overlay-${lang}`} className="tl-band tl-band--match">
        <Head title={copy.match.title} lead={copy.match.lead} />
        <TrackerScene scene="match" lang={lang} copy={copy.match.scene} stops={copy.match.stops} />
      </section>

      <section id={`tracker-bg-${lang}`} className="tl-band tl-band--battlegrounds">
        <Head title={copy.battlegrounds.title} lead={copy.battlegrounds.lead} />
        <TrackerScene scene="battlegrounds" lang={lang} copy={copy.battlegrounds.scene} stops={copy.battlegrounds.stops} />
      </section>

      <section id={`tracker-replay-${lang}`} className="tl-band tl-band--replay">
        <Head title={copy.replay.title} lead={copy.replay.lead} />
        <TrackerReplayDemo lang={lang} copy={copy.replay.demo} />
      </section>

      <section className="tl-band tl-band--after">
        <Head title={copy.after.title} lead={copy.after.lead} />
        <div className="tl-shots">
          {copy.after.shots.map(shot => (
            <figure key={shot.src}>
              <a href={shot.src} target="_blank" rel="noopener" aria-label={`${copy.after.open}: ${shot.title}`}>
                <img src={shot.src} width={shot.width} height={shot.height} alt={shot.alt} loading="lazy" decoding="async" />
              </a>
              <figcaption><b>{shot.title}</b>{shot.text}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="tl-band tl-band--themes">
        <Head title={copy.themes.title} lead={copy.themes.lead} />
        <div className="tl-themes" role="region" aria-label={copy.themes.title} tabIndex={0}>
          <ul>
            {copy.themes.names.map(({ id, name }) => (
              <li key={id}>
                <img
                  src={sceneFile(id === 'graphite' ? `match-deck-${lang}.webp` : `theme-${id}-${lang}.webp`)}
                  width={390} height={1101} alt={copy.themes.alt(name)} loading="lazy" decoding="async"
                />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="tl-band tl-band--facts">
        <h2>{copy.facts.title}</h2>
        <dl>
          {copy.facts.items.map(item => (
            <div key={item.title}><dt>{item.title}</dt><dd>{item.text}</dd></div>
          ))}
        </dl>
      </section>

      <section className="tl-band tl-band--final">
        <h2>{copy.final.title}</h2>
        <p className="tl-lead">{copy.final.text}</p>
        <Actions copy={copy} />
      </section>
    </div>
  );
}
