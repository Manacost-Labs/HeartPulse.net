import './tracker-computers.css';
import { ModeStats } from './TrackerMode';
import { SceneWorld } from './SceneWorld';
import { TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions, TrackerStart, preloadBoard } from './TrackerParts';
import { TrackerPlatforms } from './TrackerPlatforms';
import { COMPUTERS_COPY } from './trackerComputersCopy';
import { computersPhone, computersScene, sceneFile, type LandingLang } from './trackerScenes';

/** The tracker on a Mac and on Linux (`/tracker/mac-linux/`): what each system needs and what it lacks. */
export function TrackerComputers({ lang }: { lang: LandingLang }) {
  const copy = COMPUTERS_COPY[lang];
  const { data, stop } = computersScene(lang);
  const phone = sceneFile(computersPhone(lang, 'avif'));
  preloadBoard('match', lang, phone);
  return (
    <TrackerFrame lang={lang} page="mac-linux">
      <section className="tl-band tl-band--computers">
        <div className="tc-hero">
          <div>
            <h1>{copy.title}</h1>
            <p className="tl-lead">{copy.lead}</p>
            <TrackerStart lang={lang} />
          </div>
          {/* The camera stands still here, so a phone gets its part of the table as one picture. Each width shows one
              of the two and, as both are lazy, loads only that one; the hints above fetch it early. */}
          <div className="tc-screen">
            <SceneWorld still data={data} lang={lang} stop={stop.id} alt={copy.alt} />
            <picture className="tc-phone">
              <source type="image/avif" srcSet={phone} />
              <img src={sceneFile(computersPhone(lang, 'webp'))} width={853} height={853} alt={copy.alt} loading="lazy" fetchPriority="high" decoding="async" />
            </picture>
          </div>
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
