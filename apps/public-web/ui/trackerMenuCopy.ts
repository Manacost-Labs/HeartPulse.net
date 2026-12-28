import type { LandingLang, SceneId } from './trackerScenes';

export type MenuItem = {
  label: string;
  /** The place on this page, without the language at its end. */
  anchor?: string;
  /** An address outside this page. */
  href?: string;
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
  links: { label: string; anchor: string }[];
  groups: MenuGroup[];
};

type Labels = Omit<MenuCopy, 'links' | 'groups'> & {
  links: [string, string, string];
  match: [string, string, string, string, string, string];
  battlegrounds: [string, string, string, string, string, string];
  after: [string, string, string, string, string, string, string];
};

const LABELS: Record<LandingLang, Labels> = {
  ru: {
    label: 'Главное меню', features: 'Возможности', open: 'Открыть меню', close: 'Закрыть меню',
    signIn: 'Войти', profile: 'Создать профиль', mine: 'Мой профиль', otherLanguage: 'English',
    links: ['Повторы', 'Переезд', 'Вопросы'],
    match: ['Во время матча', 'Муллиган', 'Ваша колода', 'Рука соперника', 'Вероятная колода', 'Секреты и счётчики'],
    battlegrounds: ['Поля сражений', 'Выбор героя', 'Шансы на бой', 'Стол соперника', 'Лобби', 'Библиотека и стратегии'],
    after: ['После партии', 'Повтор в 3D', 'Своя статистика', 'Профиль на сайте', 'Темы панелей', 'Все возможности', 'Мета на Манакосте'],
  },
  en: {
    label: 'Main menu', features: 'Features', open: 'Open the menu', close: 'Close the menu',
    signIn: 'Sign in', profile: 'Create a profile', mine: 'My profile', otherLanguage: 'Русский',
    links: ['Replays', 'Switching', 'Questions'],
    match: ['During the match', 'Mulligan', 'Your deck', 'Opponent’s hand', 'Likely deck', 'Secrets and counters'],
    battlegrounds: ['Battlegrounds', 'Hero pick', 'Fight odds', 'Enemy warband', 'Lobby', 'Library and strategies'],
    after: ['After the game', '3D replay', 'Your own stats', 'Your profile online', 'Panel themes', 'All features', 'The meta on Manacost'],
  },
};

const MATCH = 'tracker-scene-match';
const PANELS = 'tracker-panels';
const BATTLEGROUNDS = 'tracker-scene-battlegrounds';

export function menuCopy(lang: LandingLang): MenuCopy {
  const { links, match, battlegrounds, after, ...words } = LABELS[lang];
  const stats = `/main_assets/app/window/standard-${lang}-1260.webp`;
  return {
    ...words,
    links: [
      { label: links[0], anchor: 'tracker-replay' },
      { label: links[1], anchor: 'tracker-move' },
      { label: links[2], anchor: 'tracker-questions' },
    ],
    groups: [
      {
        title: match[0], cover: 'match', items: [
          { label: match[1], anchor: 'tracker-scene-mulligan', scene: 'mulligan', stop: 'keep' },
          { label: match[2], anchor: MATCH, scene: 'match', stop: 'deck' },
          { label: match[3], anchor: MATCH, scene: 'match', stop: 'hand' },
          { label: match[4], anchor: MATCH, scene: 'match', stop: 'likely' },
          { label: match[5], anchor: PANELS, picture: `panel-secrets-${lang}.webp` },
        ],
      },
      {
        title: battlegrounds[0], cover: 'battlegrounds', items: [
          { label: battlegrounds[1], anchor: BATTLEGROUNDS, scene: 'battlegrounds', stop: 'hero' },
          { label: battlegrounds[2], anchor: BATTLEGROUNDS, scene: 'battlegrounds', stop: 'odds' },
          { label: battlegrounds[3], anchor: BATTLEGROUNDS, scene: 'battlegrounds', stop: 'table' },
          { label: battlegrounds[4], anchor: BATTLEGROUNDS, scene: 'battlegrounds', stop: 'lobby' },
          { label: battlegrounds[5], anchor: PANELS, picture: `panel-library-${lang}.webp` },
        ],
      },
      {
        title: after[0], cover: stats, items: [
          { label: after[1], anchor: 'tracker-replay', picture: `replay-${lang}.avif` },
          { label: after[2], anchor: 'tracker-after', picture: stats },
          { label: after[3], anchor: 'tracker-profile', picture: '/main_assets/app/window/profile-page-2026-12-1260.webp' },
          { label: after[4], anchor: 'tracker-themes', picture: `theme-tavern-${lang}.webp` },
          { label: after[5], anchor: 'tracker-all' },
          { label: after[6], href: 'https://hs-manacost.ru/meta/' },
        ],
      },
    ],
  };
}
