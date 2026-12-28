import { ModeStats, ModeStory } from './TrackerMode';
import { SceneWorld } from './SceneWorld';
import { TrackerFilm } from './TrackerFilm';
import { TrackerPanels } from './TrackerPanels';
import { TrackerActions, TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions, preloadBoard } from './TrackerParts';
import { TrackerPlatforms } from './TrackerPlatforms';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { BATTLEGROUNDS_COPY } from './trackerBattlegroundsCopy';
import { TRACKER_COPY } from './trackerLandingCopy';
import { sceneData, type LandingLang } from './trackerScenes';

/** The tracker for Battlegrounds (`/tracker/battlegrounds/`): one fight told in four questions, then how it is counted. */
export function TrackerBattlegrounds({ lang }: { lang: LandingLang }) {
  const copy = BATTLEGROUNDS_COPY[lang];
  const home = TRACKER_COPY[lang];
  preloadBoard('fight', lang);

  return (
    <TrackerFrame lang={lang} page="battlegrounds">
      <section className="tl-band tl-band--hero">
        <TrackerFilm film="battlegrounds" lang={lang} copy={copy.film} title={<><h1>{copy.title}</h1><p className="tl-lead">{copy.lead}</p></>}>
          <TrackerActions lang={lang} />
          <p className="tl-launch">{home.launch}</p>
        </TrackerFilm>
      </section>

      <section id={`tracker-odds-${lang}`} className="tl-band tl-band--battlegrounds">
        <TrackerHead title={copy.odds.title} lead={copy.odds.lead} />
        <ModeStory points={copy.odds.points} picture={(
          <div className="tm-odds">
            <SceneWorld data={sceneData('battlegrounds', lang)} lang={lang} stop="odds" alt={copy.odds.alt} sizes="(max-width: 1023px) 225vw, 130vw" />
          </div>
        )} />
      </section>

      <section id={`tracker-panels-${lang}`} className="tl-band tl-band--panels">
        <TrackerHead title={copy.panels.title} lead={copy.panels.lead} />
        <TrackerPanels lang={lang} copy={copy.panels} columns={[['strategy'], ['library'], ['warband', 'lobby']]} />
      </section>

      <section id={`tracker-replay-${lang}`} className="tl-band tl-band--replay">
        <TrackerHead title={copy.replay.title} lead={copy.replay.lead} />
        <TrackerReplayDemo lang={lang} copy={home.replay.demo} />
      </section>

      <ModeStats page="battlegrounds" lang={lang} copy={copy.stats} />
      <TrackerPlatforms lang={lang} />
      <TrackerQuestions lang={lang} copy={copy.questions} />
      <TrackerFinal lang={lang} copy={copy.final} />
    </TrackerFrame>
  );
}
