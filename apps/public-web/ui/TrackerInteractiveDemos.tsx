'use client';

import { useState } from 'react';
import type { LandingLang, OddsScenario, ThemeSwatch } from './trackerLandingTypes';

/** Interactive Battlegrounds combat odds simulator preview with animated probability bars. */
export function TrackerOddsDemo({ label, scenarios }: {
  label: string;
  scenarios: OddsScenario[];
}) {
  const [selected, setSelected] = useState(0);
  const active = scenarios[selected] ?? scenarios[0];

  return (
    <div className="tracker-odds" role="group" aria-label={label} data-scenario={active.id}>
      <div className="tracker-odds__tabs">
        {scenarios.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className="tracker-odds__pill"
            aria-pressed={index === selected}
            onClick={() => setSelected(index)}
          >
            {item.tab}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        <div className="tracker-odds__row">
          <strong className="tracker-odds__win">{active.win}</strong>
          <div className="tracker-odds__bar" aria-hidden="true">
            <span className="tracker-odds__seg tracker-odds__seg--win" />
            <span className="tracker-odds__seg tracker-odds__seg--tie" />
            <span className="tracker-odds__seg tracker-odds__seg--loss" />
          </div>
          <strong className="tracker-odds__loss">{active.loss}</strong>
        </div>

        <div className="tracker-odds__notes">
          <span className="tracker-odds__win">{active.winNote}</span>
          <span>{active.tie}</span>
          <span className="tracker-odds__loss">
            {active.lossNote}
            {active.lethal ? ` · ${active.lethal}` : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Interactive 7-theme palette switcher with live mini HearthPulse deck-row preview. */
export function TrackerThemeDemo({ lang, themes }: {
  lang: LandingLang;
  themes: ThemeSwatch[];
}) {
  const [activeTheme, setActiveTheme] = useState(themes[0]?.id ?? 'graphite');
  const ru = lang === 'ru';
  const current = themes.find(item => item.id === activeTheme) ?? themes[0];

  return (
    <div className="tracker-theme-demo" data-preview-theme={activeTheme}>
      <div className="tracker-mini-overlay" aria-live="polite">
        <div className="tracker-mini-overlay__head">
          <span className="tracker-mini-overlay__dot" aria-hidden="true" />
          <strong>{current.name}</strong>
          <span className="tracker-mini-overlay__wr">{ru ? '71% винрейт' : '71% WR'}</span>
        </div>
        <div className="tracker-mini-overlay__rows" aria-hidden="true">
          <div className="tracker-mini-row">
            <span className="tracker-mini-mana">1</span>
            <span className="tracker-mini-name">{ru ? 'Главный канонир' : 'Lead Cannoneer'}</span>
            <span className="tracker-mini-odds">7%</span>
          </div>
          <div className="tracker-mini-row">
            <span className="tracker-mini-mana">4</span>
            <span className="tracker-mini-name">{ru ? 'Аркедас' : 'Archaedas'}</span>
            <span className="tracker-mini-odds">★</span>
          </div>
        </div>
      </div>

      <div className="tracker-swatches" role="group" aria-label={ru ? 'Примеры тем оформления' : 'Theme palette samples'}>
        {themes.map(theme => (
          <button
            key={theme.id}
            type="button"
            data-theme={theme.id}
            aria-pressed={theme.id === activeTheme}
            className="tracker-swatch"
            onClick={() => setActiveTheme(theme.id)}
          >
            <i aria-hidden="true" />
            {theme.name}
          </button>
        ))}
      </div>
    </div>
  );
}
