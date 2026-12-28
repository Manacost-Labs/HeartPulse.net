import './tracker-arena.css';
import { ModeStats, ModeStory } from './TrackerMode';
import { TrackerPanels } from './TrackerPanels';
import { TrackerActions, TrackerFinal, TrackerFrame, TrackerHead, TrackerQuestions } from './TrackerParts';
import { TrackerPlatforms } from './TrackerPlatforms';
import { ARENA_COPY, type ArenaCopy, type OfferedCard } from './trackerArenaCopy';
import { TRACKER_COPY } from './trackerLandingCopy';
import { sceneFile, type LandingLang } from './trackerScenes';

const cardFile = (id: string, lang: LandingLang, width: number) => `/main_assets/app/arena/${id}-${lang}-2026-12-${width}.webp`;
/** The grade as the overlay of the program draws it: a picture of the program, not a tier badge of the site. */
const gradeFile = ({ tier, score }: OfferedCard) => `/main_assets/app/arena/grade-${tier.toLowerCase()}-${score}-2026-12.webp`;

/** Three cards of a real draft under the grades the program gives them. */
function Offer({ lang, copy }: { lang: LandingLang; copy: ArenaCopy['offer'] }) {
  const top = Math.max(...copy.cards.map(({ score }) => score));
  return (
    <ul className="ta-offer">
      {copy.cards.map(card => (
        <li key={card.id} data-best={card.score === top || undefined}>
          <img className="ta-medal" src={gradeFile(card)} width={336} height={312} alt="" />
          <img src={cardFile(card.id, lang, 462)} srcSet={`${cardFile(card.id, lang, 231)} 231w, ${cardFile(card.id, lang, 462)} 462w`}
            sizes="(max-width: 767px) 30vw, (max-width: 1199px) 25vw, 270px" width={462} height={640} alt={copy.grade(card)}
            fetchPriority={card.score === top ? 'high' : undefined} />
        </li>
      ))}
    </ul>
  );
}

/** The tracker for Arena (`/tracker/arena/`): the choice of a card first, then the deck, the games and the run. */
export function TrackerArena({ lang }: { lang: LandingLang }) {
  const copy = ARENA_COPY[lang];
  return (
    <TrackerFrame lang={lang} page="arena">
      <section className="tl-band tl-band--draft">
        <div className="ta-hero">
          <div>
            <h1>{copy.title}</h1>
            <p className="tl-lead">{copy.lead}</p>
            <TrackerActions lang={lang} />
            <p className="tl-launch">{TRACKER_COPY[lang].launch}</p>
          </div>
          <Offer lang={lang} copy={copy.offer} />
        </div>
      </section>

      <section id={`tracker-draft-${lang}`} className="tl-band tl-band--panels">
        <TrackerHead title={copy.draft.title} lead={copy.draft.lead} />
        <ModeStory points={copy.draft.points} picture={
          <img className="ta-panel" src={sceneFile(`panel-arena-${lang}.webp`)} width={520} height={1496} alt={copy.offer.panelAlt} loading="lazy" decoding="async" />
        }>
          <p className="tm-note">{copy.draft.beta}</p>
        </ModeStory>
      </section>

      <section id={`tracker-panels-${lang}`} className="tl-band tl-band--match">
        <TrackerHead title={copy.panels.title} lead={copy.panels.lead} />
        <TrackerPanels lang={lang} copy={copy.panels} columns={[['pool'], ['graveyard'], ['secrets', 'counters']]} />
      </section>

      <ModeStats page="arena" lang={lang} copy={copy.stats} />
      <TrackerPlatforms lang={lang} />
      <TrackerQuestions lang={lang} copy={copy.questions} />
      <TrackerFinal lang={lang} copy={copy.final} />
    </TrackerFrame>
  );
}
