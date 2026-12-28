import { trackerPath } from '@/src/app/routing/trackerPages';
import { TrackerFilm } from './TrackerFilm';
import { TrackerMove } from './TrackerMove';
import { HOME_PANELS, TrackerPanels } from './TrackerPanels';
import { TrackerActions, TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions, TrackerStart, preloadBoard } from './TrackerParts';
import { TrackerPlatforms } from './TrackerPlatforms';
import { TrackerProfile } from './TrackerProfile';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { TrackerScene } from './TrackerScene';
import { TrackerWindow } from './TrackerWindow';
import { FEATURES_COPY, type FeaturesCopy } from './trackerFeaturesCopy';
import { TRACKER_COPY, type TrackerCopy } from './trackerLandingCopy';
import { sceneFile, type LandingLang } from './trackerScenes';

function Themes({ lang, copy }: { lang: LandingLang; copy: TrackerCopy['themes'] }) {
  return (
    <section id={`tracker-themes-${lang}`} className="tl-band tl-band--themes">
      <TrackerHead title={copy.title} lead={copy.lead} />
      <div className="tl-themes" role="region" aria-label={copy.title} tabIndex={0}>
        <ul>
          {copy.names.map(({ id, name }) => (
            <li key={id}>
              <img
                src={sceneFile(id === 'graphite' ? `match-deck-${lang}.webp` : `theme-${id}-${lang}.webp`)}
                width={520} height={1468} alt={copy.alt(name)} loading="lazy" decoding="async"
              />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function AllFeatures({ lang, copy }: { lang: LandingLang; copy: FeaturesCopy['all'] }) {
  return (
    <section id={`tracker-all-${lang}`} className="tl-band tl-band--all">
      <TrackerHead title={copy.title} lead={copy.lead} />
      <div className="tl-all" role="region" aria-label={copy.title} tabIndex={0}>
        {copy.groups.map(group => (
          <div key={group.title}>
            <h3>{group.title}</h3>
            <ul>{group.items.map(item => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The tracker landing in one language: game scenes first, words second. The modes have pages of their own. */
export function TrackerHome({ lang }: { lang: LandingLang }) {
  const copy = TRACKER_COPY[lang];
  const features = FEATURES_COPY[lang];
  preloadBoard('mulligan', lang);

  return (
    <TrackerFrame lang={lang} page="home">
      <section className="tl-band tl-band--hero">
        <TrackerFilm film="home" lang={lang} copy={copy.film} title={<><h1>{copy.title}</h1><p className="tl-lead">{copy.lead}</p></>}>
          <TrackerStart lang={lang} />
        </TrackerFilm>
      </section>

      <section id={`tracker-overlay-${lang}`} className="tl-band tl-band--match">
        <TrackerHead title={copy.match.title} lead={copy.match.lead} />
        <TrackerScene scene="match" lang={lang} copy={copy.match.scene} stops={copy.match.stops} />
      </section>

      <section id={`tracker-bg-${lang}`} className="tl-band tl-band--battlegrounds">
        <TrackerHead title={copy.battlegrounds.title} lead={copy.battlegrounds.lead} />
        <TrackerScene scene="battlegrounds" lang={lang} copy={copy.battlegrounds.scene} stops={copy.battlegrounds.stops} />
        <p className="tl-more"><a className="tl-link" href={trackerPath('battlegrounds', lang)}>{copy.battlegrounds.more}</a></p>
      </section>

      <section id={`tracker-panels-${lang}`} className="tl-band tl-band--panels">
        <TrackerHead title={features.panels.title} lead={features.panels.lead} />
        <TrackerPanels lang={lang} copy={features.panels} columns={HOME_PANELS} />
        <p className="tl-more"><a className="tl-link" href={trackerPath('arena', lang)}>{features.panels.more}</a></p>
      </section>

      <section id={`tracker-replay-${lang}`} className="tl-band tl-band--replay">
        <TrackerHead title={copy.replay.title} lead={copy.replay.lead} />
        <TrackerReplayDemo lang={lang} copy={copy.replay.demo} />
      </section>

      <section id={`tracker-after-${lang}`} className="tl-band tl-band--after">
        <TrackerHead title={features.window.title} lead={features.window.lead} />
        <TrackerWindow lang={lang} copy={features.window} />
      </section>

      <section id={`tracker-profile-${lang}`} className="tl-band tl-band--profile">
        <TrackerHead title={features.profile.title} lead={features.profile.lead} />
        <TrackerProfile copy={features.profile} />
        <TrackerActions lang={lang} />
      </section>

      <section id={`tracker-move-${lang}`} className="tl-band tl-band--move">
        <TrackerHead title={copy.move.title} lead={copy.move.lead} />
        <TrackerMove copy={copy.move} />
      </section>

      <Themes lang={lang} copy={copy.themes} />
      <AllFeatures lang={lang} copy={features.all} />
      <TrackerPlatforms lang={lang} />
      <TrackerQuestions lang={lang} copy={copy.questions} />
      <TrackerFinal lang={lang} copy={copy.final} />
    </TrackerFrame>
  );
}
