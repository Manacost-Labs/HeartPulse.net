import type { FilmCopy } from './TrackerFilm';
import type { PanelId } from './trackerFeaturesCopy';
import type { ModeCopy, Point } from './trackerModeCopy';
import type { LandingLang } from './trackerScenes';

/** A card of the first screen: `grade` names the picture of its medal, `edge` is the number on it. */
type Graded = { name: string; edge: number; grade: 'a' | 'd' | 's' };

export type MulliganCopy = ModeCopy & {
  film: FilmCopy;
  /** `from`: what a letter starts at, in points of win rate; the last one takes everything below. */
  scale: { title: string; lead: string; from: (points: number) => string; below: string; cards: Graded[]; card: (grade: string, edge: number) => string };
  counts: { title: string; lead: string; alt: string; points: Point[]; note: string };
  panels: { title: string; lead: string; items: Partial<Record<PanelId, Point>> };
};

const signed = (value: number, comma: boolean) => {
  const text = `${value < 0 ? '−' : '+'}${Math.abs(value)}`;
  return comma ? text.replace('.', ',') : text;
};

const RU: MulliganCopy = {
  title: 'Муллиган в Hearthstone с оценкой каждой карты',
  lead: 'HearthPulse ставит над картами букву и показывает, что выгоднее: оставить или сменить. Бесплатно и без рекламы.',
  film: {
    alt: 'Муллиган в Hearthstone: три карты на выбор, над ними оценки трекера.',
    overlay: 'Оверлей', pause: 'Остановить ролик', play: 'Показать ролик',
    shots: [
      { question: 'Оставить или сменить?', answer: 'A и +6,1: с этой картой побеждают чаще.' },
      { question: 'А Йогг-Сарона?', answer: 'D и −6,4: за десять маны на старте не сыграть.' },
      { question: 'Хороша ли рука целиком?', answer: 'Две карты из трёх дают +9,9 % к средней руке.' },
      { question: 'Что может прийти взамен?', answer: 'Справа вся колода с числом копий.' },
    ],
  },
  scale: {
    title: 'Как читать букву и число',
    lead: 'Трекер сравнивает вашу карту со средней картой, которая придёт из колоды вместо неё. Число говорит, на сколько процентных пунктов чаще побеждают, если карту оставить. От него зависит буква.',
    from: points => `от ${signed(points, true)}`, below: 'ниже −1,5',
    // From the right end of the line to the left, so no name crosses the line of another card.
    cards: [{ name: 'Горн созидания', edge: 9.3, grade: 's' }, { name: 'Манипулятор Йогг-Сарон', edge: -6.4, grade: 'd' }, { name: 'Главный канонир', edge: 6.1, grade: 'a' }],
    card: (grade, edge) => `Оценка ${grade}, ${signed(edge, true)}`,
  },
  counts: {
    title: 'Что трекер учитывает',
    lead: 'Против одного соперника карта хороша, против другого лежит без дела, поэтому оценка зависит от партии.',
    alt: 'Оценка руки под картами муллигана: плюс 9,9 процента.',
    points: [
      { title: 'Ваша колода', text: 'Сначала ищется такой же список, потом похожий, который отличается не больше чем на две карты. Если нет и его, берётся статистика архетипа.' },
      { title: 'Соперник и монетка', text: 'Класс соперника и очередь хода меняют оценку, когда по ним набралось достаточно игр.' },
      { title: 'Вторая копия', text: 'Число стоит только у первой. Вторую советуют оставить, если карту играют рано и часто оставляют.' },
      { title: 'Ранние ходы', text: 'Нет карт на первые ходы или слишком много дорогих? Об этом скажет подсказка у руки.' },
    ],
    note: 'Это расчёт по прошлым партиям, а не обещание победы. Решаете вы: нажмите на значок, отметьте свой выбор, и трекер пересчитает руку.',
  },
  panels: {
    title: 'После муллигана оверлей остаётся с вами',
    lead: 'В Стандартном и Вольном формате он следит за колодой, рукой соперника и всем, что ещё может выйти.',
    items: {
      archetype: { title: 'Архетип соперника', text: 'За какую колоду он играет и с каким шансом. Список уточняется с каждой сыгранной картой.' },
      pool: { title: 'Раскопка', text: 'Все карты, которые могут прийти, с картинками и фильтрами.' },
      secrets: { title: 'Секреты', text: 'Какие секреты ещё возможны. Лишние уходят из списка по ходу партии.' },
      counters: { title: 'Счётчики', text: 'Сколько осталось до следующего усиления и что уже усилено.' },
    },
  },
  stats: {
    title: 'Видно, с какими колодами вы побеждаете',
    lead: 'Каждая партия сохраняется сама вместе с колодой, рангом и классом соперника.',
    alt: 'Страница колод в программе HearthPulse', open: 'Открыть снимок целиком', note: 'На снимке пример истории игр.',
    points: [
      { title: 'Колоды', text: 'Процент побед и противники каждой колоды, а рядом карты, которых ей не хватает.' },
      { title: 'Страница карты', text: 'Как часто её оставляют, сколько побед она приносит и какие архетипы её играют.' },
      { title: 'Повторы', text: 'Любую из последних 3000 партий можно пройти по ходам или посмотреть в 3D.' },
    ],
  },
  questions: {
    title: 'Вопросы о муллигане',
    links: [
      { label: 'Мета Hearthstone на Манакосте', href: 'https://hs-manacost.ru/meta/' },
      { label: 'Трекер для Mac и Linux', href: '/tracker/mac-linux/' },
    ],
    items: [
      { title: 'Сколько стоят подсказки на муллигане?', text: 'Нисколько. Оценки карт, список колоды, повторы и своя статистика бесплатны, рекламы в программе нет.' },
      { title: 'В каких режимах есть оценки?', text: 'В Стандартном и Вольном они считаются по статистике колод. На Арене двух одинаковых колод не бывает, поэтому там трекер берёт результаты отдельных карт.' },
      { title: 'Что будет, если моей колоды нет в статистике?', text: 'Трекер возьмёт архетип, на который она похожа, или данные по классу. Если не подходит ничего, значков не будет, и под картами появится надпись об этом.' },
      { title: 'Откуда берутся цифры?', text: 'Из рейтинговых партий других игроков. Ранг выбирается в программе, а источник написан в подсказке у оценки руки. Если нашлась ваша колода, там же указано число игр.' },
      { title: 'Меняет ли он карты за меня?', text: 'Нет. Трекер читает журнал игры и рисует поверх неё. Карты выбираете и подтверждаете вы.' },
      { title: 'Работает ли это на Mac и Linux?', text: 'Да, так же, как на Windows: карты муллигана трекер узнаёт из журнала, который Hearthstone ведёт сама.' },
    ],
  },
  final: { title: 'Начните январь с хорошей руки', text: 'Заведите профиль сейчас и войдите в программу с ним, чтобы партии сохранялись с первого дня.' },
};

const EN: MulliganCopy = {
  title: 'A Hearthstone mulligan guide right over your cards',
  lead: 'HearthPulse puts a letter over every card and shows what pays off: to keep it or to replace it. Free, with no ads.',
  film: {
    alt: 'Hearthstone mulligan: three cards to choose from with tracker grades above them.',
    overlay: 'Overlay', pause: 'Stop the film', play: 'Play the film',
    shots: [
      { question: 'Keep it or replace it?', answer: 'A and +6.1: hands with this card win more often.' },
      { question: 'And Yogg-Saron?', answer: 'D and −6.4: ten mana is far away, send it back.' },
      { question: 'Is the whole hand any good?', answer: 'Keeping two of the three gives +9.9% over an average hand.' },
      { question: 'What may come instead?', answer: 'Your whole deck is on the right with the copies left.' },
    ],
  },
  scale: {
    title: 'How to read the letter and the number',
    lead: 'The tracker compares your card with the average card that would come from your deck instead. The number is how many percentage points more often you win if you keep it. The letter follows from the number.',
    from: points => `from ${signed(points, false)}`, below: 'below −1.5',
    cards: [{ name: 'Forge of Origination', edge: 9.3, grade: 's' }, { name: 'Mastermind Yogg-Saron', edge: -6.4, grade: 'd' }, { name: 'Cannonmaster', edge: 6.1, grade: 'a' }],
    card: (grade, edge) => `Grade ${grade}, ${signed(edge, false)}`,
  },
  counts: {
    title: 'What the tracker looks at',
    lead: 'A card can be good against one opponent and useless against another, so the grade depends on the game you are in.',
    alt: 'The grade of the whole hand under the mulligan cards: plus 9.9 percent.',
    points: [
      { title: 'Your deck', text: 'The tracker looks for the same list first, then for one that differs by two cards at most. If there is none, it takes the stats of the archetype.' },
      { title: 'Opponent and coin', text: 'The opponent’s class and who goes first move the grade once there are enough games behind them.' },
      { title: 'Second copy', text: 'Only the first copy has a number. The second is worth keeping when the card is played early and often kept.' },
      { title: 'Early turns', text: 'Nothing to play on the first turns, or too many expensive cards? The tooltip of the hand says so.' },
    ],
    note: 'This is an estimate from past games, not a promise of a win. You decide: click a grade to mark your own choice, and the tracker counts the hand again.',
  },
  panels: {
    title: 'After the mulligan the overlay stays with you',
    lead: 'In Standard and Wild it follows your deck, your opponent’s hand and everything that may still come.',
    items: {
      archetype: { title: 'Opponent’s archetype', text: 'Which deck they play and how likely that is. The list gets sharper with every card played.' },
      pool: { title: 'Discover', text: 'Every card that may come, with pictures and filters.' },
      secrets: { title: 'Secrets', text: 'Which secrets are still possible. The others leave the list as the game goes on.' },
      counters: { title: 'Counters', text: 'How far the next upgrade is and what has been buffed.' },
    },
  },
  stats: {
    title: 'See which decks you win with',
    lead: 'Every game is saved by itself with its deck, your rank and the opponent’s class.',
    alt: 'The decks page in the HearthPulse program', open: 'Open the full screenshot', note: 'The screenshot shows a sample history.',
    points: [
      { title: 'Decks', text: 'The win rate and matchups of every deck, next to the cards it is missing.' },
      { title: 'Card page', text: 'How often a card is kept, how much it wins and which archetypes run it.' },
      { title: 'Replays', text: 'Go through any of your last 3,000 games turn by turn or watch it in 3D.' },
    ],
  },
  questions: {
    title: 'Questions about the mulligan',
    links: [{ label: 'The tracker for Mac and Linux', href: '/en/tracker/mac-linux/' }],
    items: [
      { title: 'How much does the mulligan guide cost?', text: 'Nothing. Card grades, the deck list, replays and your own stats are free, and the program has no ads.' },
      { title: 'Which modes have grades?', text: 'In Standard and Wild they come from deck stats. No two Arena decks are the same, so there the tracker uses the results of single cards.' },
      { title: 'What if there are no stats for my deck?', text: 'The tracker takes the archetype your deck looks like, or the numbers of your class. If nothing fits, there are no grades, and a line under the cards says so.' },
      { title: 'Where do the numbers come from?', text: 'From ranked games of other players. You choose the rank in the program, and the tooltip of the hand grade names the source. When your own deck was found, it also shows the number of games.' },
      { title: 'Does it swap cards for me?', text: 'No. The tracker reads the game’s log and draws over the game. You choose the cards and confirm them.' },
      { title: 'Does it work on Mac and Linux?', text: 'Yes, the same way as on Windows: the tracker learns your mulligan cards from the log that Hearthstone writes itself.' },
    ],
  },
  final: { title: 'Start January with a good hand', text: 'Create a profile now and sign in to the program with it, so your games are kept from day one.' },
};

export const MULLIGAN_COPY: Record<LandingLang, MulliganCopy> = { ru: RU, en: EN };
