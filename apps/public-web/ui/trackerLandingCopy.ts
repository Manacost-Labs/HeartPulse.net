import type { SceneCopy, SceneStopCopy } from './TrackerScene';
import type { LandingLang } from './trackerScenes';

type SceneSection = { title: string; lead: string; scene: SceneCopy; stops: SceneStopCopy[] };
type Shot = { src: string; width: number; height: number; alt: string; title: string; text: string };

export type TrackerCopy = {
  title: string;
  lead: string;
  profile: string;
  stats: string;
  launch: string;
  hero: { scene: SceneCopy; title: string; text: string };
  match: SceneSection;
  battlegrounds: SceneSection;
  replay: { title: string; lead: string; demo: { alt: string; play: string; title: string; failed: string } };
  after: { title: string; lead: string; open: string; shots: Shot[] };
  themes: { title: string; lead: string; names: { id: string; name: string }[]; alt: (name: string) => string };
  facts: { title: string; items: { title: string; text: string }[] };
  final: { title: string; text: string };
};

const STANDARD_SHOT = { src: '/main_assets/app/graphite-standard-v2.webp', width: 1590, height: 1060 };
const BATTLEGROUNDS_SHOT = { src: '/main_assets/app/graphite-battlegrounds-v2.webp', width: 1260, height: 840 };

const RU: TrackerCopy = {
  title: 'Трекер колод и оверлей для Hearthstone',
  lead: 'HearthPulse показывает прямо над столом, какие карты оставить, что осталось в колоде и какие у вас шансы в бою. Бесплатно и без рекламы.',
  profile: 'Мой профиль',
  stats: 'Статистика на Манакосте',
  launch: 'Выйдет в январе 2027 года на Windows, macOS и Linux',
  hero: {
    title: 'Муллиган',
    text: 'Каждая карта получает оценку и показывает, как она меняет процент побед именно вашей колоды.',
    scene: {
      alt: 'Муллиган в Hearthstone: три карты на выбор, над ними оценки трекера, справа список колоды.',
      overlay: 'Оверлей', pause: '', play: '',
    },
  },
  match: {
    title: 'Во время матча',
    lead: 'Трекер читает журнал игры и держит в голове всё, что вы уже видели.',
    scene: {
      alt: 'Стол Hearthstone в середине партии: Воин против Жреца, по краям панели трекера.',
      overlay: 'Оверлей', pause: 'Остановить показ', play: 'Показать по очереди',
    },
    stops: [
      { title: 'Ваша колода', text: 'Сколько копий каждой карты ещё не вышло. Сыгранные карты гаснут, а не пропадают из списка.' },
      { title: 'Рука соперника', text: 'Под каждой картой ход, на котором её взяли. Буквой «М» отмечены карты со старта.' },
      { title: 'Вероятная колода', text: 'По сыгранным картам трекер находит похожий список из меты и показывает, чего ещё ждать.' },
    ],
  },
  battlegrounds: {
    title: 'Поля сражений',
    lead: 'Подсказки есть на каждом этапе, от выбора героя до последнего боя. В Соло и в Дуэтах.',
    scene: {
      alt: 'Бой на Полях сражений: два стола существ, слева список игроков, сверху шансы на победу.',
      overlay: 'Оверлей', pause: 'Остановить показ', play: 'Показать по очереди',
    },
    stops: [
      { title: 'Выбор героя', text: 'Среднее место каждого героя с поправкой на ваш рейтинг и типы существ в лобби.' },
      { title: 'Шансы на бой', text: 'Трекер до четырёх тысяч раз разыгрывает бой и считает победу, ничью, поражение и урон.' },
      { title: 'Стол соперника', text: 'Каким его стол был при прошлой встрече, как давно это было и чем закончился ваш бой.' },
      { title: 'Лобби', text: 'Уровень таверны каждого игрока и тип существ, который он собирает.' },
    ],
  },
  replay: {
    title: 'Любую партию можно пересмотреть в 3D',
    lead: 'Трекер сохраняет её целиком. Повтор открывается в браузере, а в ссылке для друзей нет ни имён, ни BattleTag.',
    demo: {
      alt: 'Повтор боя на Полях сражений в 3D-плеере HearthPulse, внизу шкала партии и кнопки.',
      play: 'Запустить бой',
      title: 'Повтор боя на Полях сражений',
      failed: 'Этот браузер не смог запустить 3D. Попробуйте открыть страницу на компьютере.',
    },
  },
  after: {
    title: 'После партии',
    lead: 'Своя статистика собирается сама, по каждому режиму отдельно.',
    open: 'Открыть снимок целиком',
    shots: [
      { ...STANDARD_SHOT, title: 'Стандартный и Вольный', text: 'Процент побед каждой колоды, ранг по дням и противники, которые даются труднее.', alt: 'Окно HearthPulse, Стандартный режим: колоды, процент побед и график ранга.' },
      { ...BATTLEGROUNDS_SHOT, title: 'Поля сражений', text: 'Рейтинг, среднее место, лучшие герои и самый сильный стол за выбранный срок.', alt: 'Окно HearthPulse, Поля сражений: сильный стол, график рейтинга и места.' },
    ],
  },
  themes: {
    title: 'Тринадцать тем',
    lead: 'Цвет, шрифт, плотность и размер панелей меняются в настройках, а место на экране вы выбираете мышью.',
    names: [
      { id: 'graphite', name: 'Графит' }, { id: 'tavern', name: 'Таверна' }, { id: 'frost', name: 'Лёд' },
      { id: 'fel', name: 'Скверна' }, { id: 'arcane', name: 'Аркана' }, { id: 'ember', name: 'Жар' },
    ],
    alt: name => `Список колоды в теме «${name}»`,
  },
  facts: {
    title: 'Что ещё важно знать',
    items: [
      { title: 'Только читает', text: 'Трекер не меняет игру, не нажимает за вас и не показывает скрытых карт.' },
      { title: 'Без Overwolf', text: 'Это отдельная программа. В ней нет рекламы и чужих оболочек.' },
      { title: 'Коллекция у вас', text: 'Каких карт не хватает и сколько нужно пыли, считается на вашем компьютере.' },
      { title: 'Все режимы', text: 'Стандартный, Вольный, Арена, Поля сражений и Потасовка. На русском и английском.' },
    ],
  },
  final: { title: 'Профиль работает уже сейчас', text: 'Заведите его до выхода трекера: туда попадут ваши партии и повторы.' },
};

const EN: TrackerCopy = {
  title: 'Hearthstone deck tracker and overlay',
  lead: 'HearthPulse shows which cards to keep, what is left in your deck and your odds in the next fight, right over the board. Free, with no ads.',
  profile: 'My profile',
  stats: 'Stats on Manacost',
  launch: 'Out in January 2027 for Windows, macOS and Linux',
  hero: {
    title: 'Mulligan',
    text: 'Every card gets a grade and shows how it changes the win rate of your exact deck.',
    scene: {
      alt: 'Hearthstone mulligan: three cards to choose from with tracker grades above them and the deck list on the right.',
      overlay: 'Overlay', pause: '', play: '',
    },
  },
  match: {
    title: 'During the match',
    lead: 'The tracker reads the game log and remembers everything you have already seen.',
    scene: {
      alt: 'A Hearthstone board in the middle of a game: Warrior against Priest, tracker panels on the sides.',
      overlay: 'Overlay', pause: 'Stop the tour', play: 'Play the tour',
    },
    stops: [
      { title: 'Your deck', text: 'How many copies of each card are still to come. Played cards fade instead of leaving the list.' },
      { title: 'Opponent’s hand', text: 'The turn each card was drawn, right under it. “M” marks cards kept from the start.' },
      { title: 'Likely deck', text: 'From the cards already played the tracker finds a matching meta list and shows what to expect.' },
    ],
  },
  battlegrounds: {
    title: 'Battlegrounds',
    lead: 'Help at every step, from the hero pick to the last fight. In Solo and in Duos.',
    scene: {
      alt: 'A Battlegrounds fight: two warbands, the lobby on the left and the win odds at the top.',
      overlay: 'Overlay', pause: 'Stop the tour', play: 'Play the tour',
    },
    stops: [
      { title: 'Hero pick', text: 'The average place of each hero, adjusted for your rating and the minion types in the lobby.' },
      { title: 'Fight odds', text: 'The tracker plays the fight up to four thousand times and counts wins, ties, losses and damage.' },
      { title: 'Enemy warband', text: 'What it looked like when you last met, how long ago that was and how your fight ended.' },
      { title: 'Lobby', text: 'The tavern tier of every player and the minion type they are building.' },
    ],
  },
  replay: {
    title: 'Watch any game again in 3D',
    lead: 'The tracker keeps the whole game. The replay opens in a browser, and a shared link carries no names or BattleTags.',
    demo: {
      alt: 'A Battlegrounds fight in the HearthPulse 3D player with the timeline and controls below.',
      play: 'Play the fight',
      title: 'Battlegrounds fight replay',
      failed: 'This browser could not start 3D. Try opening the page on a computer.',
    },
  },
  after: {
    title: 'After the game',
    lead: 'Your own stats build up by themselves, separately for every mode.',
    open: 'Open the full screenshot',
    shots: [
      { ...STANDARD_SHOT, title: 'Standard and Wild', text: 'The win rate of every deck, your rank by day and the opponents that give you trouble.', alt: 'HearthPulse window, Standard: decks, win rate and rank chart (Russian interface).' },
      { ...BATTLEGROUNDS_SHOT, title: 'Battlegrounds', text: 'Rating, average place, best heroes and your strongest warband for any period.', alt: 'HearthPulse window, Battlegrounds: strongest warband, rating chart and places (Russian interface).' },
    ],
  },
  themes: {
    title: 'Thirteen themes',
    lead: 'Change the colour, font, density and size of the panels in the settings, and drag them anywhere with the mouse.',
    names: [
      { id: 'graphite', name: 'Graphite' }, { id: 'tavern', name: 'Tavern' }, { id: 'frost', name: 'Frost' },
      { id: 'fel', name: 'Fel' }, { id: 'arcane', name: 'Arcane' }, { id: 'ember', name: 'Ember' },
    ],
    alt: name => `Deck list in the ${name} theme`,
  },
  facts: {
    title: 'Good to know',
    items: [
      { title: 'Read-only', text: 'The tracker never changes the game, never clicks for you and never shows hidden cards.' },
      { title: 'No Overwolf', text: 'It is a program of its own, with no ads and no third-party shell.' },
      { title: 'Your collection stays put', text: 'Missing cards and the dust they cost are counted on your computer.' },
      { title: 'Every mode', text: 'Standard, Wild, Arena, Battlegrounds and Tavern Brawl. In English and Russian.' },
    ],
  },
  final: { title: 'Profiles already work', text: 'Set yours up before the tracker is out: your games and replays will land there.' },
};

export const TRACKER_COPY: Record<LandingLang, TrackerCopy> = { ru: RU, en: EN };
