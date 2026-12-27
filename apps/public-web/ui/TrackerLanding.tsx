import '@/src/route-parchment.css';
import '@/apps/public-web/app/download/download.css';
import { APP_RELEASES_URL, type AppDownload, type AppDownloads } from '@/apps/public-web/lib/appDownloads';

type Copy = {
  lang: 'ru' | 'en';
  title: string;
  lead: string;
  points: string[];
  shots: [string, string, string];
  buttons: Record<AppDownload['platform'], string>;
  all: string;
  version: (version: string) => string;
};

const COPY: Copy[] = [
  {
    lang: 'ru',
    title: 'Hearthpulse',
    lead: 'Бесплатный трекер и оверлей для Hearthstone. Без рекламы и без Overwolf.',
    points: [
      'Оверлей колоды и соперника, счётчики и шансы на Полях сражений.',
      'Своя статистика: винрейт, ранг, MMR, лучшие колоды и герои.',
      'Реплеи на сайте одной кнопкой — без имён и BattleTag.',
    ],
    shots: ['Поля сражений: MMR и места', 'Стандартный: винрейт и ранг', 'Темы оформления'],
    buttons: { windows: 'Скачать для Windows', 'mac-arm': 'macOS (Apple Silicon)', 'mac-intel': 'macOS (Intel)', linux: 'Linux (AppImage)' },
    all: 'Все версии и файлы',
    version: version => `Версия ${version}`,
  },
  {
    lang: 'en',
    title: 'Hearthpulse',
    lead: 'A free Hearthstone deck tracker and overlay. No ads, no Overwolf.',
    points: [
      'Deck and opponent overlay, counters and Battlegrounds odds.',
      'Your own stats: win rate, rank, MMR, best decks and heroes.',
      'Share replays on the web in one click — no names or BattleTags.',
    ],
    shots: ['Battlegrounds: MMR and placements', 'Standard: win rate and rank', 'Themes'],
    buttons: { windows: 'Download for Windows', 'mac-arm': 'macOS (Apple Silicon)', 'mac-intel': 'macOS (Intel)', linux: 'Linux (AppImage)' },
    all: 'All versions and files',
    version: version => `Version ${version}`,
  },
];

const SHOTS = ['/main_assets/app/app-battlegrounds.webp', '/main_assets/app/app-standard.webp', '/main_assets/app/app-themes.webp'];
const PLATFORMS: AppDownload['platform'][] = ['windows', 'mac-arm', 'mac-intel', 'linux'];

export function TrackerLanding({ release }: { release?: AppDownloads }) {
  const { version, downloads } = release ?? { version: null, downloads: [] };
  const link = (platform: AppDownload['platform']) => downloads.find(item => item.platform === platform)?.url ?? APP_RELEASES_URL;
  return (
    <div className="app-landing">
      <input className="app-landing__lang-input" type="radio" name="app-landing-lang" id="app-landing-ru" defaultChecked />
      <input className="app-landing__lang-input" type="radio" name="app-landing-lang" id="app-landing-en" />
      <nav className="app-landing__langs" aria-label="Язык / Language">
        <label htmlFor="app-landing-ru" lang="ru">Русский</label>
        <label htmlFor="app-landing-en" lang="en">English</label>
      </nav>
      {COPY.map(copy => (
        <section key={copy.lang} className={`app-landing__copy app-landing__copy--${copy.lang}`} lang={copy.lang}>
          <header className="app-landing__head">
            <img src="/hearthpulse-logo.webp" width={64} height={69} alt="" />
            <div>
              {copy.lang === 'ru' ? <h1>{release ? copy.title : <>Трекер <span>HearthPulse</span></>}</h1>
                : <div role="heading" aria-level={1}>{release ? copy.title : 'HearthPulse Tracker'}</div>}
              <p className="app-landing__lead">{copy.lead}</p>
            </div>
          </header>
          <ul className="app-landing__points">{copy.points.map(point => <li key={point}>{point}</li>)}</ul>
          {release ? <>
          <div className="app-landing__downloads">
            {PLATFORMS.map((platform, index) => (
              <a key={platform} className={index === 0 ? 'app-landing__button app-landing__button--primary' : 'app-landing__button'} href={link(platform)}>
                {copy.buttons[platform]}
              </a>
            ))}
          </div>
          <p className="app-landing__meta">
            {version ? `${copy.version(version)} · ` : ''}<a href={APP_RELEASES_URL}>{copy.all}</a>
          </p>
          </> : <>
            <p>{copy.lang === 'ru'
              ? 'Скоро выйдет версия для Windows, macOS и Linux. В профиле вы сможете изучать свои матчи. Общая статистика Hearthstone переехала на hs-manacost.ru.'
              : 'Coming soon to Windows, macOS and Linux. Review your matches in your profile. Public Hearthstone statistics have moved to hs-manacost.ru.'}</p>
            <div className="app-landing__downloads">
              <a className="app-landing__button app-landing__button--primary" href="/?login">{copy.lang === 'ru' ? 'Мой профиль' : 'My profile'}</a>
              <a className="app-landing__button" href="https://hs-manacost.ru/meta/">{copy.lang === 'ru' ? 'Статистика на Манакосте' : 'Stats on Manacost'}</a>
            </div>
          </>}
          <div className="app-landing__shots">
            {SHOTS.map((src, index) => (
              <figure key={src}>
                <img src={src} width={960} height={533} alt={copy.shots[index]} loading={index === 0 ? 'eager' : 'lazy'} />
                <figcaption>{copy.shots[index]}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
