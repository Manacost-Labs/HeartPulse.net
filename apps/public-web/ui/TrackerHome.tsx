import '@/src/app/shell/graphite-heading.css';
import '@/src/app/shell/graphite-shell.css';
import './tracker-landing.css';
import './tracker-menu.css';
import { preload } from 'react-dom';
import { TrackerFilm } from './TrackerFilm';
import { TrackerHeader } from './TrackerHeader';
import { TrackerPanels } from './TrackerPanels';
import { TrackerProfile } from './TrackerProfile';
import { TrackerProfileLink } from './TrackerProfileLink';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { TrackerScene } from './TrackerScene';
import { TrackerWindow } from './TrackerWindow';
import { FEATURES_COPY } from './trackerFeaturesCopy';
import { TRACKER_COPY, type TrackerCopy } from './trackerLandingCopy';
import { menuCopy } from './trackerMenuCopy';
import { BOARD_SIZES, boardSrcSet, sceneFile, type LandingLang } from './trackerScenes';

const HEADING_FONT = '/fonts/tracker/rubik-600-2026-12.woff2';

function Actions({ copy }: { copy: TrackerCopy }) {
  return (
    <div className="tl-actions">
      <TrackerProfileLink className="tl-button tracker-profile" create={copy.profile} mine={copy.mine} />
      <a className="tl-link" href="https://t.me/manacost_ru" target="_blank" rel="noopener">{copy.news}</a>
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
  const features = FEATURES_COPY[lang];
  if (lang === 'ru') {
    // React does not preload pictures inside <picture>, and the table is what the first screen paints.
    preload(sceneFile('mulligan-ru-1080.avif'), {
      as: 'image', type: 'image/avif', fetchPriority: 'high',
      imageSrcSet: boardSrcSet('mulligan', 'ru', 'avif'), imageSizes: BOARD_SIZES,
    });
    preload(HEADING_FONT, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }

  return (
    <div className="tl" id={`tracker-${lang}`}>
      <TrackerHeader lang={lang} copy={menuCopy(lang)} />
      <section className="tl-band tl-band--hero">
        <TrackerFilm lang={lang} copy={copy.film} title={<>
          {lang === 'ru' ? <h1>{copy.title}</h1> : <div className="tl-hero__title" role="heading" aria-level={1}>{copy.title}</div>}
          <p className="tl-lead">{copy.lead}</p>
        </>}>
          <Actions copy={copy} />
          <p className="tl-launch">{copy.launch}</p>
        </TrackerFilm>
      </section>

      <section id={`tracker-overlay-${lang}`} className="tl-band tl-band--match">
        <Head title={copy.match.title} lead={copy.match.lead} />
        <TrackerScene scene="match" lang={lang} copy={copy.match.scene} stops={copy.match.stops} />
      </section>

      <section id={`tracker-bg-${lang}`} className="tl-band tl-band--battlegrounds">
        <Head title={copy.battlegrounds.title} lead={copy.battlegrounds.lead} />
        <TrackerScene scene="battlegrounds" lang={lang} copy={copy.battlegrounds.scene} stops={copy.battlegrounds.stops} />
      </section>

      <section id={`tracker-panels-${lang}`} className="tl-band tl-band--panels">
        <Head title={features.panels.title} lead={features.panels.lead} />
        <TrackerPanels lang={lang} copy={features.panels} />
      </section>

      <section id={`tracker-replay-${lang}`} className="tl-band tl-band--replay">
        <Head title={copy.replay.title} lead={copy.replay.lead} />
        <TrackerReplayDemo lang={lang} copy={copy.replay.demo} />
      </section>

      <section id={`tracker-after-${lang}`} className="tl-band tl-band--after">
        <Head title={features.window.title} lead={features.window.lead} />
        <TrackerWindow lang={lang} copy={features.window} />
      </section>

      <section id={`tracker-profile-${lang}`} className="tl-band tl-band--profile">
        <Head title={features.profile.title} lead={features.profile.lead} />
        <TrackerProfile copy={features.profile} />
        <Actions copy={copy} />
      </section>

      <section id={`tracker-move-${lang}`} className="tl-band tl-band--move">
        <div className="tl-move">
          <div>
            <h2>{copy.move.title}</h2>
            <p className="tl-proof"><strong>{copy.move.proof.value}</strong> {copy.move.proof.text}</p>
            {copy.move.text.map(text => <p key={text}>{text}</p>)}
          </div>
          <img src={sceneFile(`move-${lang}.webp`)} width={920} height={454} alt={copy.move.alt} loading="lazy" decoding="async" />
        </div>
      </section>

      <section id={`tracker-themes-${lang}`} className="tl-band tl-band--themes">
        <Head title={copy.themes.title} lead={copy.themes.lead} />
        <div className="tl-themes" role="region" aria-label={copy.themes.title} tabIndex={0}>
          <ul>
            {copy.themes.names.map(({ id, name }) => (
              <li key={id}>
                <img
                  src={sceneFile(id === 'graphite' ? `match-deck-${lang}.webp` : `theme-${id}-${lang}.webp`)}
                  width={520} height={1468} alt={copy.themes.alt(name)} loading="lazy" decoding="async"
                />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id={`tracker-all-${lang}`} className="tl-band tl-band--all">
        <Head title={features.all.title} lead={features.all.lead} />
        <div className="tl-all" role="region" aria-label={features.all.title} tabIndex={0}>
          {features.all.groups.map(group => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              <ul>{group.items.map(item => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section id={`tracker-questions-${lang}`} className="tl-band tl-band--questions">
        <div className="tl-questions">
          <div>
            <h2>{copy.questions.title}</h2>
            <a className="tl-link" href="/faq/">{copy.questions.more}</a>
          </div>
          <div>
            {copy.questions.items.map((item, index) => (
              <details key={item.title} name={`tracker-questions-${lang}`} open={index === 0}>
                <summary>{item.title}</summary>
                <p>{item.text}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="tl-band tl-band--final">
        <picture>
          <source type="image/avif" srcSet={boardSrcSet('fight', lang, 'avif')} sizes="100vw" />
          <img className="tl-final__board" src={sceneFile(`fight-${lang}-1920.webp`)} width={1920} height={1080} alt="" loading="lazy" decoding="async" />
        </picture>
        <div className="tl-final">
          <h2>{copy.final.title}</h2>
          <p className="tl-lead">{copy.final.text}</p>
          <Actions copy={copy} />
          <p className="tl-launch">{copy.launch}</p>
        </div>
      </section>
    </div>
  );
}
