import './tracker-preview.css';

const screens = [
  {
    key: 'standard', width: 1260, height: 840,
    ru: ['Стандарт', 'Следите за рангом, винрейтом колод и средней длиной партий.'],
    en: ['Standard', 'Track your rank, deck win rates and average match length.'],
  },
  {
    key: 'settings', width: 1260, height: 840,
    ru: ['Настройки', 'Выберите тему, настройте горячие клавиши и оставьте на экране только нужные счётчики.'],
    en: ['Settings', 'Choose a theme, set up shortcuts and keep only the counters you need on screen.'],
  },
];

export function TrackerPreview({ lang }: { lang: 'ru' | 'en' }) {
  const ru = lang === 'ru';
  const features = ru ? [
    ['Стартовая рука', 'Сравните карты на муллигане. После первого хода оверлей покажет, какие карты остались в колоде.'],
    ['Поля сражений', 'Оцените шансы на победу перед боем и следите за изменением рейтинга после каждой партии.'],
    ['История матчей', 'Разберите ключевые ходы в реплее и поделитесь им без имён игроков и BattleTag.'],
  ] : [
    ['Opening hand', 'Compare your mulligan options. After the first turn, the overlay shows the cards left in your deck.'],
    ['Battlegrounds', 'Check your odds before combat and track your rating after each game.'],
    ['Match history', 'Review key turns and share replays without player names or BattleTags.'],
  ];
  return <>
    <div className="tracker-stage">
      <header className="app-landing__head tracker-hero">
        <p className="tracker-launch">{ru ? 'Выход' : 'Launch'} · <time dateTime="2027-01">{ru ? 'Январь 2027' : 'January 2027'}</time></p>
        {ru ? <h1>Трекер <span>Hearth<strong>Pulse</strong></span></h1>
          : <div role="heading" aria-level={1}>Tracker <span>Hearth<strong>Pulse</strong></span></div>}
        <p className="tracker-intro">{ru
          ? 'Следите за колодой во время игры, оценивайте шансы в бою и разбирайте свои матчи в Hearthstone.'
          : 'Track your deck as you play, check combat odds and review your Hearthstone matches.'}</p>
        <div className="tracker-links">
          <a className="tracker-profile" href="/?login">{ru ? 'Мой профиль' : 'My profile'}</a>
          <a href="https://hs-manacost.ru/meta/">{ru ? 'Статистика на Манакосте' : 'Stats on Manacost'}</a>
        </div>
        <p className="tracker-platforms">{ru ? 'Бесплатно, без рекламы' : 'Free and ad-free'} · Windows, macOS, Linux</p>
      </header>
      <div className="tracker-choices">
        {screens.map(({ key, width, height, ...text }, index) => {
          const id = `preview-${lang}-${key}`;
          const [name, caption] = text[lang];
          const src = `/main_assets/app/graphite-${key}.webp`;
          return <div key={id} className="tracker-choice">
            <input id={id} type="radio" name={`preview-${lang}`} defaultChecked={index === 0} />
            <label htmlFor={id}>{name}</label>
            <figure>
              <a href={src} target="_blank" rel="noopener" aria-label={ru ? `Открыть снимок «${name}» в новой вкладке` : `Open ${name} screenshot in a new tab`}>
                <img src={src} width={width} height={height} loading={index ? 'lazy' : 'eager'} alt={caption} />
              </a>
            </figure>
          </div>;
        })}
      </div>
    </div>
    <div className="tracker-features">
      {features.map(([heading, detail]) => <section key={heading}><h2>{heading}</h2><p>{detail}</p></section>)}
    </div>
  </>;
}
