import './tracker-shell-graphite.css';
import './tracker-preview.css';
import './tracker-sections.css';
import { ArrowUpRight, Check, ShieldCheck } from 'lucide-react';
import { TRACKER_COPY, type LandingLang } from './trackerLandingContent';
import { TrackerShowcase, TrackerSpotlightShot } from './TrackerShowcase';

export function TrackerPreview({ lang }: { lang: LandingLang }) {
  const copy = TRACKER_COPY[lang];
  const ru = lang === 'ru';

  return (
    <div className="tracker-flow">
      <div className="tracker-stage">
        <header className="app-landing__head tracker-hero">
          <div className="tracker-meta-row">
            <p className="tracker-launch">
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
        {copy.guarantees.map(item => (
          <div key={item.title} className="tracker-guarantee">
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
          </div>
        ))}
      </section>

      <section id={`tracker-overlay-${lang}`} className="tracker-spotlight tracker-spotlight--wide">
        <div className="tracker-spotlight__header">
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
        <TrackerSpotlightShot shot={copy.overlay.shot} ui={copy.ui} panoramic />
      </section>

      <section id={`tracker-bg-${lang}`} className="tracker-spotlight tracker-spotlight--split">
        <div className="tracker-spotlight__copy">
          <p className="tracker-eyebrow">{copy.battlegrounds.eyebrow}</p>
          <h2>{copy.battlegrounds.title}</h2>
          <p className="tracker-section-lead">{copy.battlegrounds.lead}</p>

          <div className="tracker-odds" role="group" aria-label={copy.battlegrounds.odds.label}>
            <div className="tracker-odds__row">
              <strong className="tracker-odds__win">{copy.battlegrounds.odds.win}</strong>
              <div className="tracker-odds__bar" aria-hidden="true">
                <span className="tracker-odds__seg tracker-odds__seg--win" />
                <span className="tracker-odds__seg tracker-odds__seg--tie" />
                <span className="tracker-odds__seg tracker-odds__seg--loss" />
              </div>
              <strong className="tracker-odds__loss">{copy.battlegrounds.odds.loss}</strong>
            </div>
            <div className="tracker-odds__notes">
              <span className="tracker-odds__win">{copy.battlegrounds.odds.winNote}</span>
              <span>{copy.battlegrounds.odds.tie}</span>
              <span className="tracker-odds__loss">{copy.battlegrounds.odds.lossNote} · {copy.battlegrounds.odds.lethal}</span>
            </div>
          </div>

          <ul className="tracker-checklist">
            {copy.battlegrounds.points.map(point => (
              <li key={point}>
                <Check size={16} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <TrackerSpotlightShot shot={copy.battlegrounds.shot} ui={copy.ui} />
      </section>

      <section id={`tracker-features-${lang}`} className="tracker-bento-section">
        <div className="tracker-section-head">
          <p className="tracker-eyebrow">{copy.featuresHeading.eyebrow}</p>
          <h2>{copy.featuresHeading.title}</h2>
          <p className="tracker-section-lead">{copy.featuresHeading.lead}</p>
        </div>

        <div className="tracker-bento">
          {copy.capabilities.map(item => (
            <article key={item.id} className="tracker-card">
              <span className="tracker-card__tag">{item.tag}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
              {item.id === 'themes' && (
                <div className="tracker-swatches" role="group" aria-label={ru ? 'Примеры тем оформления' : 'Theme palette samples'}>
                  {copy.themes.map((theme, index) => (
                    <span
                      key={theme.id}
                      data-theme={theme.id}
                      className={index === 0 ? 'tracker-swatch tracker-swatch--active' : 'tracker-swatch'}
                    >
                      <i aria-hidden="true" />
                      {theme.name}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="tracker-cta-band">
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
