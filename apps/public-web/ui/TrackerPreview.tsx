import './tracker-preview.css';

const screens = [
  {
    key: 'standard', width: 1260, height: 840,
    ru: ['Стандарт', 'Следите за рангом, винрейтом колод и средней длиной партий.'],
    en: ['Standard', 'Track your rank, deck win rates and average match length.'],
  },
  {
    key: 'mulligan', width: 1600, height: 633,
    ru: ['Муллиган', 'Сравните карты стартовой руки и решите, какие оставить. Во время игры оверлей покажет, что осталось в колоде.'],
    en: ['Mulligan', 'Compare your opening cards and decide which to keep. During the match, the overlay shows what’s left in your deck.'],
  },
  {
    key: 'settings', width: 1260, height: 840,
    ru: ['Настройки', 'Выберите тему, настройте горячие клавиши и оставьте на экране только нужные счётчики.'],
    en: ['Settings', 'Choose a theme, set up shortcuts and keep only the counters you need on screen.'],
  },
];

export function TrackerPreview({ lang }: { lang: 'ru' | 'en' }) {
  const ru = lang === 'ru';
  return <>
    <header className="app-landing__head tracker-hero">
      <div>
        <p className="tracker-launch">{ru ? 'Выход' : 'Launch'} · <time dateTime="2027-01">{ru ? 'Январь 2027' : 'January 2027'}</time></p>
        {ru ? <h1>Трекер <span>HearthPulse</span></h1> : <div role="heading" aria-level={1}>HearthPulse Tracker</div>}
        <p className="tracker-intro">{ru
          ? 'Подсказки для стартовой руки, шансы на победу на Полях сражений и разбор матчей Hearthstone в вашем профиле.'
          : 'Get opening hand advice, see combat odds in Battlegrounds and review your Hearthstone matches in your profile.'}</p>
        <p className="tracker-platforms">{ru ? 'Бесплатно и без рекламы' : 'Free and ad-free'} · Windows, macOS, Linux</p>
        <div className="tracker-links">
          <a className="app-landing__button app-landing__button--primary" href="/?login">{ru ? 'Мой профиль' : 'My profile'}</a>
          <a href="https://hs-manacost.ru/meta/">{ru ? 'Статистика на Манакосте' : 'Stats on Manacost'}</a>
        </div>
      </div>
    </header>
    <div className="tracker-preview">
      <h2>{ru ? 'Как выглядит трекер' : 'Inside the tracker'}</h2>
      <div className="tracker-choices">
        {screens.map(({ key, width, height, ...text }, index) => {
          const id = `preview-${lang}-${key}`;
          const [name, caption] = text[lang];
          const src = `/main_assets/app/tavern-${key}.webp`;
          return <div key={id} className="tracker-choice">
            <input id={id} type="radio" name={`preview-${lang}`} defaultChecked={index === 0} />
            <label htmlFor={id}>{name}</label>
            <figure>
              <figcaption>{caption}</figcaption>
              <a href={src} target="_blank" rel="noopener" aria-label={ru ? `Открыть снимок «${name}» в новой вкладке` : `Open ${name} screenshot in a new tab`}>
                <img src={src} width={width} height={height} loading="lazy" alt={name} />
              </a>
            </figure>
          </div>;
        })}
      </div>
    </div>
  </>;
}
