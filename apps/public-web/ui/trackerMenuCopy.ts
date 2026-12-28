import { trackerPath, type TrackerPage } from '@/src/app/routing/trackerPages';
import type { LandingLang, SceneId } from './trackerScenes';
import { sectionsCopy, type SectionsCopy } from './trackerSectionsCopy';

export type MenuItem = {
  label: string;
  /** A place on this page (`#…`), a page of the site or an address outside it. */
  href: string;
  /** What the preview shows: a scene, at one of its stops, or a picture. */
  scene?: SceneId;
  stop?: string;
  picture?: string;
};
/** `cover`: the scene or the picture of the group while nothing is pointed at. */
export type MenuGroup = { title: string; cover: string; items: MenuItem[] };
export type MenuCopy = {
  label: string;
  features: string;
  open: string;
  close: string;
  signIn: string;
  profile: string;
  mine: string;
  otherLanguage: string;
  /** The pages about one mode or one system. */
  links: { label: string; href: string }[];
  sections: SectionsCopy;
  groups: MenuGroup[];
};

type Labels = Omit<MenuCopy, 'links' | 'sections' | 'groups'> & {
  links: [string, string, string, string];
  match: [string, string, string, string, string, string, string];
  battlegrounds: [string, string, string, string, string, string, string];
  after: [string, string, string, string, string, string, string];
};

const LABELS: Record<LandingLang, Labels> = {
  ru: {
    label: 'Главное меню', features: 'Возможности', open: 'Открыть меню', close: 'Закрыть меню',
    signIn: 'Войти', profile: 'Создать профиль', mine: 'Мой профиль', otherLanguage: 'English',
    links: ['Поля сражений', 'Арена', 'Муллиган', 'Mac и Linux'],
    match: ['Во время матча', 'Муллиган', 'Ваша колода', 'Рука соперника', 'Вероятная колода', 'Секреты и счётчики', 'Драфт Арены'],
    battlegrounds: ['Поля сражений', 'Выбор героя', 'Шансы на бой', 'Стол соперника', 'Лобби', 'Библиотека и стратегии', 'Всё о Полях сражений'],
    after: ['После партии', 'Повтор в 3D', 'Своя статистика', 'Профиль на сайте', 'Переезд из другого трекера', 'Все возможности', 'Мета на Манакосте'],
  },
  en: {
    label: 'Main menu', features: 'Features', open: 'Open the menu', close: 'Close the menu',
    signIn: 'Sign in', profile: 'Create a profile', mine: 'My profile', otherLanguage: 'Русский',
    links: ['Battlegrounds', 'Arena', 'Mulligan', 'Mac and Linux'],
    match: ['During the match', 'Mulligan', 'Your deck', 'Opponent’s hand', 'Likely deck', 'Secrets and counters', 'Arena draft'],
    battlegrounds: ['Battlegrounds', 'Hero pick', 'Fight odds', 'Enemy warband', 'Lobby', 'Library and strategies', 'All about Battlegrounds'],
    after: ['After the game', '3D replay', 'Your own stats', 'Your profile online', 'Moving from another tracker', 'All features', 'The meta on Manacost'],
  },
};

const MULLIGAN = 'tracker-scene-mulligan';
const MATCH = 'tracker-scene-match';
const PANELS = 'tracker-panels';
const BATTLEGROUNDS = 'tracker-scene-battlegrounds';
const REPLAY = 'tracker-replay';

/** The places of the menu that a page has itself; the menu leads to the others on the home page. */
const OWN: Record<Exclude<TrackerPage, 'home'>, string[]> = {
  battlegrounds: [BATTLEGROUNDS, PANELS, REPLAY],
  arena: [],
  mulligan: [MULLIGAN],
  'mac-linux': [],
};

export function menuCopy(lang: LandingLang, page: TrackerPage): MenuCopy {
  const { links, match, battlegrounds, after, ...words } = LABELS[lang];
  const stats = `/main_assets/app/window/standard-${lang}-1260.webp`;
  const at = (anchor: string) =>
    `${page === 'home' || OWN[page].includes(anchor) ? '' : trackerPath('home', lang)}#${anchor}-${lang}`;
  return {
    ...words,
    links: [
      { label: links[0], href: trackerPath('battlegrounds', lang) },
      { label: links[1], href: trackerPath('arena', lang) },
      { label: links[2], href: trackerPath('mulligan', lang) },
      { label: links[3], href: trackerPath('mac-linux', lang) },
    ],
    sections: sectionsCopy(lang, page),
    groups: [
      {
        title: match[0], cover: 'match', items: [
          { label: match[1], href: page === 'mulligan' ? at(MULLIGAN) : trackerPath('mulligan', lang), scene: 'mulligan', stop: 'keep' },
          { label: match[2], href: at(MATCH), scene: 'match', stop: 'deck' },
          { label: match[3], href: at(MATCH), scene: 'match', stop: 'hand' },
          { label: match[4], href: at(MATCH), scene: 'match', stop: 'likely' },
          // The Battlegrounds page shows only the panels of its own mode.
          { label: match[5], href: page === 'home' ? at(PANELS) : `${trackerPath('home', lang)}#${PANELS}-${lang}`, picture: `panel-secrets-${lang}.webp` },
          { label: match[6], href: trackerPath('arena', lang), picture: `panel-arena-${lang}.webp` },
        ],
      },
      {
        title: battlegrounds[0], cover: 'battlegrounds', items: [
          { label: battlegrounds[1], href: at(BATTLEGROUNDS), scene: 'battlegrounds', stop: 'hero' },
          { label: battlegrounds[2], href: at(BATTLEGROUNDS), scene: 'battlegrounds', stop: 'odds' },
          { label: battlegrounds[3], href: at(BATTLEGROUNDS), scene: 'battlegrounds', stop: 'table' },
          { label: battlegrounds[4], href: at(BATTLEGROUNDS), scene: 'battlegrounds', stop: 'lobby' },
          { label: battlegrounds[5], href: at(PANELS), picture: `panel-library-${lang}.webp` },
          { label: battlegrounds[6], href: trackerPath('battlegrounds', lang) },
        ],
      },
      {
        title: after[0], cover: stats, items: [
          { label: after[1], href: at(REPLAY), picture: `replay-${lang}.avif` },
          { label: after[2], href: at('tracker-after'), picture: stats },
          { label: after[3], href: at('tracker-profile'), picture: '/main_assets/app/window/profile-page-2026-12-1260.webp' },
          { label: after[4], href: at('tracker-move') },
          { label: after[5], href: at('tracker-all') },
          { label: after[6], href: 'https://hs-manacost.ru/meta/' },
        ],
      },
    ],
  };
}
