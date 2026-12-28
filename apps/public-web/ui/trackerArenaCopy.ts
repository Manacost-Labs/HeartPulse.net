import type { PanelId } from './trackerFeaturesCopy';
import type { ModeCopy, Point } from './trackerModeCopy';
import type { LandingLang } from './trackerScenes';

export type Tier = 'A' | 'B' | 'E';
export type OfferedCard = { id: string; name: string; tier: Tier; score: number };

export type ArenaCopy = ModeCopy & {
  /** The three cards of the first screen; `caption` says what the medal over them means. */
  offer: { cards: OfferedCard[]; grade: (card: OfferedCard) => string; panelAlt: string };
  draft: { title: string; lead: string; points: Point[]; beta: string };
  panels: { title: string; lead: string; items: Partial<Record<PanelId, Point>> };
};

const RU: ArenaCopy = {
  title: 'Трекер для Арены с оценкой карт прямо на драфте',
  lead: 'HearthPulse ставит букву и балл над каждой из трёх карт и отмечает лучшую. Потом ведёт колоду в партиях и сохраняет забег. Бесплатно и без рекламы.',
  offer: {
    cards: [
      { id: 'core-sw-066', name: 'Королевский библиотекарь', tier: 'B', score: 42 },
      { id: 'be-044', name: 'РЕ-3-ВЕР', tier: 'A', score: 47 },
      { id: 'be-169', name: 'Предтеча богомолов', tier: 'E', score: 8 },
    ],
    grade: ({ name, tier, score }) => `${name}: оценка ${tier}, ${score}`,
    panelAlt: 'Панель драфта: Чернокнижник, 52,1 % побед, кривая маны и взятые карты с оценками.',
  },
  draft: {
    title: 'Что видно, пока вы собираете колоду',
    lead: 'Карту всегда выбираете вы. Трекер только показывает, как она играет у других.',
    points: [
      { title: 'Герой', text: 'На обычной Арене над каждым классом стоит его процент побед. Для Подпольной такой статистики пока нет.' },
      { title: 'Карта', text: 'Буква от S до E и балл. Лучшая из трёх залита цветом, у остальных тёмный круг.' },
      { title: 'Колода', text: 'Панель справа считает средний балл, кривую маны, существ и заклинания.' },
      { title: 'Свежие данные', text: 'Балл считается по играм Подпольной арены за последние четыре дня. Если игр мало, вместо него прочерк.' },
    ],
    beta: 'Помощник драфта пока в бете: его включают в настройках, и его ещё предстоит проверить на большом числе драфтов. На macOS видны только уже взятые карты.',
  },
  panels: {
    title: 'В партии работает тот же оверлей',
    lead: 'Остаток колоды, рука соперника с ходами и подсказки по муллигану есть и на Арене.',
    items: {
      secrets: { title: 'Секреты', text: 'Какие секреты ещё возможны у соперника. Лишние уходят из списка по ходу партии.' },
      pool: { title: 'Раскопка', text: 'Все карты, которые могут прийти, с картинками и фильтрами.' },
      graveyard: { title: 'Кладбище', text: 'Кто погиб за партию у соперника и у вас. Включается в настройках.' },
      counters: { title: 'Счётчики', text: 'Что усилено за партию и сколько осталось до следующего усиления.' },
    },
  },
  stats: {
    title: 'Каждый забег остаётся с колодой и счётом',
    lead: 'Арена и Подпольная арена считаются отдельно.',
    alt: 'Страница Арены в программе HearthPulse', open: 'Открыть снимок целиком', note: 'На снимке пример истории игр.',
    points: [
      { title: 'Лучший забег', text: 'Счёт, класс и карты, с которыми вы дошли дальше всего.' },
      { title: 'Средний результат', text: 'Сколько побед приносит забег и какой у вас процент побед.' },
      { title: 'Награды', text: 'Золото, пыль и комплекты можно вписать к забегу, и трекер их сложит.' },
    ],
  },
  questions: {
    title: 'Вопросы об Арене',
    links: [
      { label: 'Тир-лист карт Арены на Манакосте', href: 'https://hs-manacost.ru/arena/card-tier-list/' },
      { label: 'Тир-лист классов Арены', href: 'https://hs-manacost.ru/arena/class-tier-list/' },
    ],
    items: [
      { title: 'Сколько он стоит?', text: 'Нисколько. Оценки на драфте, оверлей в партии, повторы и статистика Арены бесплатны, рекламы в программе нет.' },
      { title: 'Выбирает ли он карты за меня?', text: 'Нет. Трекер ничего не нажимает и не записывает в игру. Он читает, какие карты предложены, и ставит над ними оценку.' },
      { title: 'Учитывает ли оценка мой класс?', text: 'Пока нет. У карты один балл на все классы, а сочетания с уже взятыми картами трекер не считает.' },
      { title: 'Как оценивается набор с легендарной картой?', text: 'В Подпольной арене легендарная карта приходит с набором. Трекер ставит ему средний балл всех карт в нём.' },
      { title: 'Будут ли оценки на macOS?', text: 'Пока там видна только панель с взятыми картами. Оценки над предложенными картами работают на Windows и Linux.' },
      { title: 'Есть ли трекер Арены на телефоне?', text: 'Нет: оверлей работает поверх Hearthstone на компьютере. На телефоне в вашем профиле откроются забеги и колоды.' },
    ],
  },
  final: { title: 'Соберите первую колоду с оценками в январе', text: 'Заведите профиль сейчас и войдите в программу с ним, чтобы забеги сохранялись с первого же драфта.' },
};

const EN: ArenaCopy = {
  title: 'The Arena tracker that grades cards right in the draft',
  lead: 'HearthPulse puts a letter and a score over each of the three cards and marks the best one. Then it follows your deck in the games and keeps the run. Free, with no ads.',
  offer: {
    cards: [
      { id: 'core-sw-066', name: 'Royal Librarian', tier: 'B', score: 42 },
      { id: 'be-044', name: 'F3TCH3R', tier: 'A', score: 47 },
      { id: 'be-169', name: 'Mantid Precursor', tier: 'E', score: 8 },
    ],
    grade: ({ name, tier, score }) => `${name}: grade ${tier}, ${score}`,
    panelAlt: 'The draft panel: Warlock, 52.1% win rate, mana curve and the picked cards with their grades.',
  },
  draft: {
    title: 'What you see while you build the deck',
    lead: 'You always pick the card yourself. The tracker only shows how it does for other players.',
    points: [
      { title: 'Hero', text: 'In regular Arena every class you are offered has its win rate over it. There are no such numbers for Underground yet.' },
      { title: 'Card', text: 'A letter from S to E and a score. The best of the three is filled with colour, the others have a dark circle.' },
      { title: 'Deck', text: 'The panel on the right counts the average score, the mana curve, minions and spells.' },
      { title: 'Fresh data', text: 'The score comes from Underground Arena games of the last four days. With too few games there is a dash instead.' },
    ],
    beta: 'The draft helper is a beta: you turn it on in the settings, and it has yet to be tested on a large number of drafts. On macOS you only see the cards already picked.',
  },
  panels: {
    title: 'The same overlay works in the game',
    lead: 'Cards left in your deck, the opponent’s hand with turns and mulligan grades are there in Arena too.',
    items: {
      secrets: { title: 'Secrets', text: 'Which secrets your opponent may still have. The impossible ones leave the list as the game goes on.' },
      pool: { title: 'Discover', text: 'Every card that may come, with pictures and filters.' },
      graveyard: { title: 'Graveyard', text: 'Who died this game, on your side and on theirs. Turn it on in the settings.' },
      counters: { title: 'Counters', text: 'What has been buffed this game and how far the next upgrade is.' },
    },
  },
  stats: {
    title: 'Every run is kept with its deck and score',
    lead: 'Arena and Underground Arena are counted apart.',
    alt: 'The Arena page in the HearthPulse program', open: 'Open the full screenshot', note: 'The screenshot shows a sample history.',
    points: [
      { title: 'Best run', text: 'The score, the class and the cards that took you the furthest.' },
      { title: 'Average result', text: 'How many wins a run brings you and what your win rate is.' },
      { title: 'Rewards', text: 'Add the gold, dust and packs to a run, and the tracker sums them up.' },
    ],
  },
  questions: {
    title: 'Questions about Arena',
    links: [{ label: 'Arena card tier list on Manacost (in Russian)', href: 'https://hs-manacost.ru/arena/card-tier-list/' }],
    items: [
      { title: 'How much does it cost?', text: 'Nothing. Draft grades, the overlay in games, replays and Arena stats are free, and the program has no ads.' },
      { title: 'Does it pick cards for me?', text: 'No. The tracker clicks nothing and writes nothing to the game. It reads which cards you are offered and puts a grade over them.' },
      { title: 'Does the grade depend on my class?', text: 'Not yet. A card has one score for all classes, and the tracker does not count how it works with the cards you already have.' },
      { title: 'How is a package with a legendary graded?', text: 'In Underground Arena a legendary comes with a package. The tracker gives it the average score of all its cards.' },
      { title: 'Will the grades work on macOS?', text: 'For now you only see the panel with picked cards there. Grades over the offered cards work on Windows and Linux.' },
      { title: 'Is there an Arena tracker for mobile?', text: 'No: the overlay runs over Hearthstone on a computer. On a phone you can open your runs and decks in your profile.' },
    ],
  },
  final: { title: 'Draft your first graded deck in January', text: 'Create a profile now and sign in to the program with it, so your runs are kept from the very first draft.' },
};

export const ARENA_COPY: Record<LandingLang, ArenaCopy> = { ru: RU, en: EN };
