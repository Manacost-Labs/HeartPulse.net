import './tracker-computers.css';
import { ModeStats } from './TrackerMode';
import { SceneWorld } from './SceneWorld';
import { TrackerActions, TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions, preloadBoard } from './TrackerParts';
import { TrackerPlatforms } from './TrackerPlatforms';
import { COMPUTERS_COPY } from './trackerComputersCopy';
import { TRACKER_COPY } from './trackerLandingCopy';
import { filmScenes, type LandingLang } from './trackerScenes';

/** The tracker on a Mac and on Linux (`/tracker/mac-linux/`): what each system needs and what it lacks. */
export function TrackerComputers({ lang }: { lang: LandingLang }) {
  const copy = COMPUTERS_COPY[lang];
  // The camera of the home film that has the deck list and the opponent's likely deck in view.
  const table = filmScenes('home', lang).scenes.find(({ id }) => id === 'match')?.data;
  preloadBoard('match', lang);
  return (
    <TrackerFrame lang={lang} page="mac-linux">
      <section className="tl-band tl-band--computers">
        <div className="tc-hero">
          <div>
            <h1>{copy.title}</h1>
            <p className="tl-lead">{copy.lead}</p>
            <TrackerActions lang={lang} />
            <p className="tl-launch">{TRACKER_COPY[lang].launch}</p>
          </div>
          <div className="tc-screen">{table && <SceneWorld first data={table} lang={lang} stop="likely" alt={copy.alt} />}</div>
        </div>
      </section>

      <section id={`tracker-systems-${lang}`} className="tl-band tl-band--match">
        <TrackerHead title={copy.systems.title} lead={copy.systems.lead} />
        <div className="tc-systems">
          {copy.systems.items.map(({ name, facts }) => (
            <div key={name}>
              <h3>{name}</h3>
              <dl>{facts.map(({ title, text }) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
            </div>
          ))}
        </div>
      </section>

      <TrackerPlatforms lang={lang} more={false} />
      <ModeStats page="history" lang={lang} copy={copy.stats} />
      <TrackerQuestions lang={lang} copy={copy.questions} />
      <TrackerFinal lang={lang} copy={copy.final} />
    </TrackerFrame>
  );
}
