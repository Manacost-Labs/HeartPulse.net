import type { FilmCopy } from './TrackerFilm';
import type { PanelId } from './trackerFeaturesCopy';
import type { ModeCopy, Point } from './trackerModeCopy';
import type { LandingLang } from './trackerScenes';

export type BattlegroundsCopy = ModeCopy & {
  film: FilmCopy;
  odds: { title: string; lead: string; alt: string; points: Point[] };
  panels: { title: string; lead: string; items: Partial<Record<PanelId, Point>> };
  replay: { title: string; lead: string };
};

const RU: BattlegroundsCopy = {
  title: 'Трекер для Полей сражений, который считает бой за вас',
  lead: 'HearthPulse ставит среднее место над каждым героем, показывает шансы на победу в бою и помнит столы соперников. Бесплатно и без рекламы.',
  film: {
    alt: 'Бой на Полях сражений: два стола существ, слева список игроков с уровнями таверны.',
    overlay: 'Оверлей', pause: 'Остановить ролик', play: 'Показать ролик',
    shots: [
      { question: 'Какого героя взять?', answer: 'Над каждым видно его среднее место.' },
      { question: 'Кто выиграет этот бой?', answer: 'Шансы видны ещё до конца боя.' },
      { question: 'Какой у него был стол?', answer: 'Трекер помнит его с вашей прошлой встречи.' },
      { question: 'Кто уже на пятой таверне?', answer: 'Уровень стоит рядом с каждым игроком.' },
    ],
  },
  odds: {
    title: 'Откуда берутся шансы на бой',
    lead: 'Когда столы встают друг против друга, трекер берёт обе стороны и сам разыгрывает этот бой много раз подряд.',
    alt: 'Панель шансов над столом: победа, ничья, поражение и ожидаемый урон.',
    points: [
      { title: 'До 10 000 розыгрышей', text: 'Первый ответ появляется сразу. Следом его заменяет более долгий и точный расчёт.' },
      { title: 'Исход и урон', text: 'Видны победа, ничья и поражение в процентах, а с ними диапазон урона для обеих сторон.' },
      { title: 'Дуэты', text: 'В расчёт входит и стол напарника. Его можно посмотреть на оверлее.' },
      { title: 'Неизвестные эффекты', text: 'Если расчёт пока не знает карту на столе, бой помечен «не симулирован», и цифр нет.' },
    ],
  },
  panels: {
    title: 'В таверне тоже есть подсказки',
    lead: 'Лучшая покупка и лучшая безделушка отмечены прямо на картах. Остальные панели открываются по нажатию.',
    items: {
      strategy: { title: 'Стратегии', text: 'Как играть сборку, каких существ искать и когда в неё переходить. Для игр соло.' },
      library: { title: 'Библиотека', text: 'Все существа, которые есть в этом лобби, по уровням таверны и типам.' },
      warband: { title: 'Стол соперника', text: 'Каким он был в прошлый раз, сколько ходов назад и чем закончился ваш бой.' },
      lobby: { title: 'Ход и типы существ', text: 'Какой идёт ход и какие типы попали в это лобби.' },
    },
  },
  replay: {
    title: 'Проигранный бой можно пересмотреть',
    lead: 'Партия сохраняется целиком и открывается в браузере в 3D, ход за ходом. В ссылке для друзей нет ни имён, ни BattleTag.',
  },
  stats: {
    title: 'Рейтинг и места считаются сами',
    lead: 'Соло и Дуэты лежат отдельно, за всё время, месяц или неделю.',
    alt: 'Страница Полей сражений в программе HearthPulse', open: 'Открыть снимок целиком', note: 'На снимке пример истории игр.',
    points: [
      { title: 'Рейтинг по играм', text: 'График показывает, на каких партиях он вырос и где упал.' },
      { title: 'Ваши герои', text: 'Среднее место с каждым героем и сколько раз вы были в первой четвёрке.' },
      { title: 'Столы', text: 'Последний состав каждой партии и самый сильный стол за период.' },
    ],
  },
  questions: {
    title: 'Вопросы о Полях сражений',
    links: [
      { label: 'Тир-лист героев на Манакосте', href: 'https://hs-manacost.ru/battleground/heroes/' },
      { label: 'Сборки Полей сражений', href: 'https://hs-manacost.ru/battleground/strategies/' },
      { label: 'Все существа таверны', href: 'https://hs-manacost.ru/library/battlegrounds/' },
    ],
    items: [
      { title: 'Сколько он стоит?', text: 'Шансы на бой, столы соперников, повторы и своя статистика бесплатны. Дневной лимит возможен только у подсказок по статистике сообщества, с подпиской они идут без лимита.' },
      { title: 'Откуда берётся среднее место героя?', text: 'Из статистики сыгранных партий. Трекер берёт игры вашего уровня рейтинга и поправляет место на типы существ, которые попали в лобби.' },
      { title: 'Работает ли он в Дуэтах?', text: 'Да. Бой считается вместе со столом напарника, а рейтинг и места Дуэтов хранятся отдельно от Соло.' },
      { title: 'Видит ли он, что покупают соперники?', text: 'Нет. Стол соперника известен только с того момента, когда его показала сама игра в бою. На нём стоит, сколько ходов назад это было.' },
      { title: 'Есть ли трекер Полей сражений на телефоне?', text: 'Нет: оверлей работает поверх Hearthstone на компьютере. На телефоне открывается ваш профиль с рейтингом, местами и героями.' },
      { title: 'Что не работает на macOS?', text: 'Там трекер не читает рейтинг и типы существ лобби, поэтому график рейтинга не строится, а подсказки не учитывают состав лобби. Шансы на бой есть.' },
    ],
  },
  final: { title: 'Первый бой с шансами уже в январе', text: 'Заведите профиль сейчас и войдите в программу с ним. Рейтинг и места начнут собираться с первой партии.' },
};

const EN: BattlegroundsCopy = {
  title: 'The Battlegrounds tracker that plays out the fight for you',
  lead: 'HearthPulse puts the average place above every hero, shows your odds in a fight and remembers enemy warbands. Free, with no ads.',
  film: {
    alt: 'A Battlegrounds fight: two warbands, the lobby with tavern tiers on the left.',
    overlay: 'Overlay', pause: 'Stop the film', play: 'Play the film',
    shots: [
      { question: 'Which hero do I take?', answer: 'The average place is above every hero.' },
      { question: 'Who wins this fight?', answer: 'The odds are there before it ends.' },
      { question: 'What was on their board?', answer: 'The tracker remembers it from your last fight.' },
      { question: 'Who is on tier five?', answer: 'The tavern tier is next to every player.' },
    ],
  },
  odds: {
    title: 'Where the fight odds come from',
    lead: 'When two warbands line up, the tracker takes both sides and plays the same fight out many times in a row.',
    alt: 'The odds panel over the board: win, tie, loss and expected damage.',
    points: [
      { title: 'Up to 10,000 runs', text: 'The first answer is there at once. A longer and more exact count then takes its place.' },
      { title: 'Result and damage', text: 'You see the chance to win, tie and lose, with a damage range for both sides.' },
      { title: 'Duos', text: 'Your teammate’s board is counted too. You can look at it on the overlay.' },
      { title: 'Unknown effects', text: 'If the count does not know a card on the board yet, the fight says “not simulated” and shows no numbers.' },
    ],
  },
  panels: {
    title: 'There is help in the tavern too',
    lead: 'The best buy and the best trinket are marked right on the cards. The other panels open with a click.',
    items: {
      strategy: { title: 'Strategies', text: 'How to play a build, which minions to look for and when to move into it. For Solo games; some of the advice is in Russian.' },
      library: { title: 'Library', text: 'Every minion of this lobby by tavern tier and type.' },
      warband: { title: 'Enemy warband', text: 'What it looked like last time, how many turns ago that was and how your fight ended.' },
      lobby: { title: 'Turn and minion types', text: 'Which turn it is and which types are in this lobby.' },
    },
  },
  replay: {
    title: 'Watch the fight you lost once more',
    lead: 'The whole game is saved and opens in a browser in 3D, turn by turn. A shared link carries no names or BattleTags.',
  },
  stats: {
    title: 'Your rating and places add up by themselves',
    lead: 'Solo and Duos are kept apart, for all time, a month or a week.',
    alt: 'The Battlegrounds page in the HearthPulse program', open: 'Open the full screenshot', note: 'The screenshot shows a sample history.',
    points: [
      { title: 'Rating by game', text: 'The chart shows which games raised it and where it fell.' },
      { title: 'Your heroes', text: 'The average place with every hero and how often you finished in the top four.' },
      { title: 'Warbands', text: 'The last board of every game and the strongest one of the period.' },
    ],
  },
  questions: {
    title: 'Questions about Battlegrounds',
    links: [
      { label: 'Hero tier list on Manacost (in Russian)', href: 'https://hs-manacost.ru/battleground/heroes/' },
      { label: 'Battlegrounds builds (in Russian)', href: 'https://hs-manacost.ru/battleground/strategies/' },
    ],
    items: [
      { title: 'How much does it cost?', text: 'Fight odds, enemy warbands, replays and your own stats are free. Only the hints from community stats may have a daily limit, which a subscription lifts.' },
      { title: 'Where does a hero’s average place come from?', text: 'From the stats of games already played. The tracker takes games at your rating and adjusts the place for the minion types in the lobby.' },
      { title: 'Does it work in Duos?', text: 'Yes. A fight is counted together with your teammate’s board, and Duos ratings and places are kept apart from Solo.' },
      { title: 'Can it see what opponents buy?', text: 'No. An enemy warband is known only once the game itself has shown it in a fight. The panel says how many turns ago that was.' },
      { title: 'Is there a Battlegrounds tracker for mobile?', text: 'No: the overlay runs over Hearthstone on a computer. On a phone you can open your profile with your rating, places and heroes.' },
      { title: 'What is missing on macOS?', text: 'There the tracker cannot read your rating or the minion types of the lobby, so there is no rating chart and the hints ignore the lobby types. Fight odds work.' },
    ],
  },
  final: { title: 'Your first fight with odds comes in January', text: 'Create a profile now and sign in to the program with it. Your rating and places will add up from the first game.' },
};

export const BATTLEGROUNDS_COPY: Record<LandingLang, BattlegroundsCopy> = { ru: RU, en: EN };
