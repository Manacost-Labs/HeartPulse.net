import type { TrackerPage } from '@/src/app/routing/trackerPages';
import type { LandingLang } from './trackerScenes';

export type SectionsCopy = { label: string; items: { label: string; href: string }[] };

/** The row of sections under the bar: every page names its own bands, in the order they stand on it. */
const SECTIONS: Record<LandingLang, { label: string } & Record<TrackerPage, [id: string, label: string][]>> = {
  ru: {
    label: 'Разделы страницы',
    home: [
      ['overlay', 'Матч'], ['bg', 'Поля сражений'], ['panels', 'Подсказки'], ['replay', 'Повторы'], ['after', 'Статистика'], ['profile', 'Профиль'],
      ['move', 'Переезд'], ['themes', 'Темы'], ['all', 'Все возможности'], ['platforms', 'Системы'], ['questions', 'Вопросы'],
    ],
    battlegrounds: [['odds', 'Шансы на бой'], ['panels', 'Таверна'], ['replay', 'Повтор боя'], ['after', 'Статистика'], ['platforms', 'Системы'], ['questions', 'Вопросы']],
    arena: [['draft', 'Драфт'], ['panels', 'Матч'], ['after', 'Забеги'], ['platforms', 'Системы'], ['questions', 'Вопросы']],
    mulligan: [['scale', 'Буква и число'], ['counts', 'Что учитывается'], ['panels', 'После муллигана'], ['after', 'Статистика'], ['questions', 'Вопросы']],
    'mac-linux': [['systems', 'Что нужно'], ['platforms', 'Что работает'], ['after', 'Партии'], ['questions', 'Вопросы']],
  },
  en: {
    label: 'Sections of the page',
    home: [
      ['overlay', 'Match'], ['bg', 'Battlegrounds'], ['panels', 'Hints'], ['replay', 'Replays'], ['after', 'Stats'], ['profile', 'Profile'],
      ['move', 'Switching'], ['themes', 'Themes'], ['all', 'All features'], ['platforms', 'Systems'], ['questions', 'Questions'],
    ],
    battlegrounds: [['odds', 'Fight odds'], ['panels', 'Tavern'], ['replay', 'Fight replay'], ['after', 'Stats'], ['platforms', 'Systems'], ['questions', 'Questions']],
    arena: [['draft', 'Draft'], ['panels', 'Match'], ['after', 'Runs'], ['platforms', 'Systems'], ['questions', 'Questions']],
    mulligan: [['scale', 'Letter and number'], ['counts', 'What counts'], ['panels', 'After the mulligan'], ['after', 'Stats'], ['questions', 'Questions']],
    'mac-linux': [['systems', 'What you need'], ['platforms', 'What works'], ['after', 'Your games'], ['questions', 'Questions']],
  },
};

export function sectionsCopy(lang: LandingLang, page: TrackerPage): SectionsCopy {
  const { label, [page]: items } = SECTIONS[lang];
  return { label, items: items.map(([id, name]) => ({ label: name, href: `#tracker-${id}-${lang}` })) };
}
