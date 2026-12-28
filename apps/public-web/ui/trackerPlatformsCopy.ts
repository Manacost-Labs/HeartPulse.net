import type { LandingLang } from './trackerScenes';

export type PlatformsCopy = {
  title: string;
  lead: string;
  yes: string;
  no: string;
  /** The link to the page about a Mac and Linux. */
  more: string;
  systems: { name: string; note: string }[];
  /** One cell per system: `true`, `false` or words of its own. */
  rows: { name: string; cells: (boolean | string)[] }[];
};

/** What runs where; the facts are of the program's README and its macOS and Linux limits. */
export const PLATFORMS_COPY: Record<LandingLang, PlatformsCopy> = {
  ru: {
    title: 'Где работает HearthPulse',
    lead: 'Оверлею нужен компьютер с Hearthstone. На телефоне открывается профиль с вашими партиями.',
    yes: 'Есть', no: 'Нет', more: 'Подробнее о Mac и Linux',
    systems: [
      { name: 'Windows', note: '10 и 11' }, { name: 'macOS', note: 'Intel и Apple Silicon' },
      { name: 'Linux', note: 'Hearthstone в Wine' }, { name: 'Телефон', note: 'профиль на сайте' },
    ],
    rows: [
      { name: 'Оверлей в игре', cells: [true, true, true, false] },
      { name: 'Оценки карт на муллигане', cells: [true, true, true, false] },
      { name: 'Шансы на бой на Полях сражений', cells: [true, true, true, false] },
      { name: 'Оценки карт на драфте Арены', cells: [true, false, true, false] },
      { name: 'Своя статистика и партии', cells: [true, true, true, true] },
      { name: 'Ранг и рейтинг', cells: [true, false, true, true] },
      { name: 'Коллекция и достижения', cells: [true, false, true, false] },
      { name: 'Обновление', cells: ['Само', 'Вручную', 'Вручную', 'Не нужно'] },
    ],
  },
  en: {
    title: 'Where HearthPulse runs',
    lead: 'The overlay needs a computer with Hearthstone. On a phone you can open your profile with your games.',
    yes: 'Yes', no: 'No', more: 'More about Mac and Linux',
    systems: [
      { name: 'Windows', note: '10 and 11' }, { name: 'macOS', note: 'Intel and Apple Silicon' },
      { name: 'Linux', note: 'Hearthstone in Wine' }, { name: 'Phone', note: 'profile on the site' },
    ],
    rows: [
      { name: 'In-game overlay', cells: [true, true, true, false] },
      { name: 'Card grades on the mulligan', cells: [true, true, true, false] },
      { name: 'Battlegrounds fight odds', cells: [true, true, true, false] },
      { name: 'Card grades in the Arena draft', cells: [true, false, true, false] },
      { name: 'Your own stats and games', cells: [true, true, true, true] },
      { name: 'Rank and rating', cells: [true, false, true, true] },
      { name: 'Collection and achievements', cells: [true, false, true, false] },
      { name: 'Updates', cells: ['Automatic', 'By hand', 'By hand', 'Not needed'] },
    ],
  },
};
