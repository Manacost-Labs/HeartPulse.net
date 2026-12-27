import './tracker-shell-graphite.css';
import './tracker-preview.css';
import './tracker-sections.css';
import './tracker-animations.css';
import { preload } from 'react-dom';
import { ArrowUpRight, Check, ShieldCheck } from 'lucide-react';
import { TRACKER_COPY, type LandingLang } from './trackerLandingContent';
import { TrackerOddsDemo, TrackerThemeDemo } from './TrackerInteractiveDemos';
import { TrackerShowcase, TrackerSpotlightShot } from './TrackerShowcase';

const HERO_PREVIEW_SRC = '/main_assets/app/graphite-standard-v2-800.webp';
const HERO_PREVIEW_SRCSET = `${HERO_PREVIEW_SRC} 800w, /main_assets/app/graphite-standard-v2.webp 1590w`;
const HERO_PREVIEW_SIZES = '(max-width: 768px) 92vw, (max-width: 1200px) 52vw, 720px';

export function TrackerPreview({ lang }: { lang: LandingLang }) {
  const copy = TRACKER_COPY[lang];
  const ru = lang === 'ru';
  if (ru) {
    preload(HERO_PREVIEW_SRC, {
      as: 'image',
      fetchPriority: 'high',
      imageSrcSet: HERO_PREVIEW_SRCSET,
      imageSizes: HERO_PREVIEW_SIZES,
    });
  }

  return (
    <div className="tracker-flow">
      <div className="tracker-stage">
        <header className="app-landing__head tracker-hero">
          <div className="tracker-meta-row">
            <p className="tracker-launch">
              <svg className="tracker-pulse-svg" viewBox="0 0 24 16" aria-hidden="true">
                <path d="M1 9h4.5l2.5-6 3.5 11 3-7 2 2H23" />
              </svg>
              {copy.launchLabel} · <time dateTime="2027-01">{copy.launchDate}</time>
            </p>
            <span className="tracker-beta-pill">{copy.betaLabel}</span>
          </div>
          {ru ? (
            <h1>
              {copy.eyebrowTitle}{' '}
              <span>Hearth<strong>Pulse</strong></span>
            </h1>
          ) : (
            <div role="heading" aria-level={1}>
              {copy.eyebrowTitle}{' '}
              <span>Hearth<strong>Pulse</strong></span>
            </div>
          )}
          <p className="tracker-intro">{copy.intro}</p>
          <div className="tracker-links">
            <a className="tracker-profile" href="/?login">{copy.profileCta}</a>
            <a className="tracker-secondary" href="https://hs-manacost.ru/meta/" target="_blank" rel="noopener noreferrer">
              {copy.statsCta}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <p className="tracker-platforms">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>{copy.platforms}</span>
          </p>
        </header>

        <TrackerShowcase lang={lang} screens={copy.screens} ui={copy.ui} />
      </div>

      <section className="tracker-guarantees" aria-label={ru ? 'Главные принципы' : 'Key guarantees'}>
        {copy.guarantees.map((item, index) => (
          <div key={item.title} className="tracker-guarantee" data-reveal="" data-reveal-delay={String(index)}>
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
          </div>
        ))}
      </section>

      <section id={`tracker-overlay-${lang}`} className="tracker-spotlight tracker-spotlight--wide">
        <div className="tracker-spotlight__header" data-reveal="">
          <div>
            <p className="tracker-eyebrow">{copy.overlay.eyebrow}</p>
            <h2>{copy.overlay.title}</h2>
            <p className="tracker-section-lead">{copy.overlay.lead}</p>
          </div>
          <ul className="tracker-checklist">
            {copy.overlay.points.map(point => (
              <li key={point}>
                <Check size={16} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div data-reveal="" data-reveal-delay="1">
          <TrackerSpotlightShot shot={copy.overlay.shot} ui={copy.ui} panoramic />
        </div>
      </section>

      <section id={`tracker-bg-${lang}`} className="tracker-spotlight tracker-spotlight--split">
        <div className="tracker-spotlight__copy" data-reveal="">
          <p className="tracker-eyebrow">{copy.battlegrounds.eyebrow}</p>
          <h2>{copy.battlegrounds.title}</h2>
          <p className="tracker-section-lead">{copy.battlegrounds.lead}</p>

          <TrackerOddsDemo label={copy.battlegrounds.oddsLabel} scenarios={copy.battlegrounds.oddsScenarios} />

          <ul className="tracker-checklist">
            {copy.battlegrounds.points.map(point => (
              <li key={point}>
                <Check size={16} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div data-reveal="" data-reveal-delay="1">
          <TrackerSpotlightShot shot={copy.battlegrounds.shot} ui={copy.ui} />
        </div>
      </section>

      <section id={`tracker-features-${lang}`} className="tracker-bento-section">
        <div className="tracker-section-head" data-reveal="">
          <p className="tracker-eyebrow">{copy.featuresHeading.eyebrow}</p>
          <h2>{copy.featuresHeading.title}</h2>
          <p className="tracker-section-lead">{copy.featuresHeading.lead}</p>
        </div>

        <div className="tracker-bento">
          {copy.capabilities.map((item, index) => (
            <article key={item.id} className="tracker-card" data-reveal="" data-reveal-delay={String(index % 3)}>
              <span className="tracker-card__tag">{item.tag}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
              {item.id === 'themes' && <TrackerThemeDemo lang={lang} themes={copy.themes} />}
            </article>
          ))}
        </div>
      </section>

      <section className="tracker-cta-band" data-reveal="">
        <div className="tracker-cta-band__copy">
          <p className="tracker-eyebrow">{copy.ecosystem.eyebrow}</p>
          <h2>{copy.ecosystem.title}</h2>
          <p>{copy.ecosystem.lead}</p>
        </div>
        <div className="tracker-cta-band__actions">
          <a className="tracker-profile" href="/?login">{copy.ecosystem.profileCta}</a>
          <a className="tracker-secondary" href="https://hs-manacost.ru/meta/" target="_blank" rel="noopener noreferrer">
            {copy.ecosystem.statsCta}
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
