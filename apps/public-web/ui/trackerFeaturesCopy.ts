import type { LandingLang } from './trackerScenes';

type HomePanelId = 'pool' | 'counters' | 'archetype' | 'strategy' | 'secrets' | 'arena' | 'library' | 'graveyard';
/** The last two are shown on the page of Battlegrounds only: the home page has them on its table. */
export type PanelId = HomePanelId | 'warband' | 'lobby';
export type WindowPage = 'standard' | 'battlegrounds' | 'arena' | 'collection' | 'history' | 'wrapped';

export type FeaturesCopy = {
  panels: { title: string; lead: string; more: string; items: Record<HomePanelId, { title: string; text: string }> };
  window: { title: string; lead: string; open: string; alt: string; note: string; pages: { id: WindowPage; title: string; text: string }[] };
  profile: { title: string; lead: string; pageAlt: string; phoneAlt: string; note: string; points: { title: string; text: string }[] };
  all: { title: string; lead: string; groups: { title: string; items: string[] }[] };
};

const RU: FeaturesCopy = {
  panels: {
    title: 'Подсказка появляется, когда она нужна',
    more: 'Трекер для Арены подробнее',
    lead: 'Соперник поставил секрет или открылась Раскопка, и нужная панель выходит сама. Остальные ждут нажатия или включаются в настройках.',
    items: {
      pool: { title: 'Раскопка и случайные эффекты', text: 'Все карты, которые могут прийти, с картинками и фильтрами.' },
      counters: { title: 'Счётчики', text: 'Сколько осталось до усиления К’Туна, что усилено и сколько погибло. Свои счётчики есть у Стандарта, Арены и Полей сражений.' },
      archetype: { title: 'Архетип соперника', text: 'За какую колоду играет соперник, с каким шансом и какие карты у него ещё могут быть.' },
      strategy: { title: 'Стратегии таверны', text: 'Как играть сборку, каких существ искать и когда в неё переходить. Для игр соло.' },
      secrets: { title: 'Секреты', text: 'Какие секреты ещё возможны. Те, что уже должны были сработать, уходят из списка.' },
      arena: { title: 'Драфт Арены', text: 'Оценка каждой карты на выборе, кривая маны и средний балл колоды. Это бета, она включается в настройках.' },
      library: { title: 'Библиотека таверны', text: 'Существа, которые есть в этом лобби, по уровням и типам.' },
      graveyard: { title: 'Кладбище', text: 'Кто погиб за партию у соперника и у вас. Включается в настройках.' },
    },
  },
  window: {
    title: 'Видно, какие колоды поднимают ранг',
    lead: 'Статистика собирается сама, по каждому режиму отдельно.',
    open: 'Открыть снимок целиком',
    alt: 'Окно HearthPulse',
    note: 'На снимках пример истории игр.',
    pages: [
      { id: 'standard', title: 'Колоды', text: 'Процент побед, ранг и противники каждой колоды в Стандартном и Вольном. Рядом карты, которых ей не хватает, и цена в пыли.' },
      { id: 'battlegrounds', title: 'Поля сражений', text: 'Рейтинг по играм, среднее место, лучшие герои и самый сильный стол. Соло и Дуэты считаются отдельно.' },
      { id: 'arena', title: 'Арена', text: 'Каждый забег с колодой и счётом, награды можно вписать. Рядом процент побед всех классов.' },
      { id: 'collection', title: 'Коллекция', text: 'Сколько карт собрано в каждом дополнении и сколько пыли нужно до полного набора. Там же скины, монетки и рубашки.' },
      { id: 'history', title: 'История', text: 'Все партии с колодами и столами. Важные можно сохранить, любую найти по герою или колоде.' },
      { id: 'wrapped', title: 'Итоги', text: 'Месяц и год в цифрах: часы в игре, серия побед, любимый класс, колода и герой.' },
    ],
  },
  profile: {
    title: 'Ранг и колоды можно открыть и с телефона',
    lead: 'Войдите в программу со своим профилем, и каждая партия сама появится в нём на сайте.',
    pageAlt: 'Страница игрока на hearthpulse.net: процент побед, лучший ранг, время в игре и три колоды с графиками.',
    phoneAlt: '«Моя статистика» на телефоне: рейтинг Полей сражений, ранг в Стандарте и Вольном.',
    note: 'На снимках пример истории игр.',
    points: [
      { title: 'Своя статистика', text: 'Рейтинг и ранг по играм, колоды, герои и забеги Арены. У каждой партии есть своя страница.' },
      { title: 'Ссылка для друзей', text: 'На странице нет почты и BattleTag. Статистика на ней видна, только если вы её открыли.' },
      { title: 'Данные под контролем', text: 'Отправка выключается в программе, а всё присланное можно скачать или удалить в аккаунте.' },
    ],
  },
  all: {
    title: 'Всё, что умеет HearthPulse',
    lead: 'Каждую панель можно выключить, передвинуть или сделать крупнее. Вероятная колода, кладбище и таймер хода включаются в настройках.',
    groups: [
      { title: 'Матч', items: ['Муллиган: оценка карты и её вклад в победы', 'Шанс вытянуть каждую карту', 'Ход, на котором соперник взял карту', 'Вероятная колода и архетип соперника', 'Возможные секреты', 'Пул Раскопки и случайных эффектов', 'Связанные карты рядом с выбранной', 'Урон, который может нанести стол', 'Кладбище, счётчики и таймер хода'] },
      { title: 'Поля сражений', items: ['Оценка героев по вашему рейтингу', 'Лучшая покупка и безделушка отмечены', 'Шансы на бой и диапазон урона', 'Последний стол каждого соперника', 'Уровни таверны и типы существ в лобби', 'Библиотека карт таверны', 'Стратегии популярных сборок для соло', 'Стол напарника в Дуэтах'] },
      { title: 'Арена и Потасовка', items: ['Помощник драфта, бета', 'Процент побед классов Арены', 'Забеги с колодами и счётом', 'Подпольная арена отдельно', 'Колоды недели для Потасовки с кодом'] },
      { title: 'История и статистика', items: ['Повторы последних 3000 партий по ходам', 'Повтор в 3D и ссылка для друзей', 'Чужие повторы из файла', 'Закладки в повторах', 'Ранг, рейтинг и места по дням', 'Процент побед против каждого класса', 'Страница карты с муллиганом и архетипами', 'Выгрузка в CSV', 'Перенос из Hearthstone Deck Tracker и Firestone'] },
      { title: 'Коллекция', items: ['Карты по дополнениям и редкости', 'Пыль до полного набора', 'Карты, которых не хватает колоде', 'Скины, монетки и рубашки', 'Достижения', 'Итоги месяца и года'] },
      { title: 'Стримерам', items: ['Окна для OBS: колода, лобби, шансы, итог сессии', 'Режим стримера прячет соперника и ваш BattleTag', 'Картинки колод и итога сессии'] },
      { title: 'Оформление', items: ['14 тем и свой цвет', 'Три вида списка колоды', 'Углы, плотность и размер', 'Любое место на экране', 'Поиск по настройкам', 'Русский и английский'] },
      { title: 'Установка и данные', items: ['Windows, macOS и Linux', 'Работает без Overwolf', 'Обновляется сам на Windows', 'Возвращает прежнюю версию, если обновление не удалось', 'Только читает игру', 'Отправка данных выключается', 'Коллекция остаётся на компьютере'] },
    ],
  },
};

const EN: FeaturesCopy = {
  panels: {
    title: 'Help shows up when you need it',
    more: 'More about the Arena tracker',
    lead: 'Your opponent plays a secret or a Discover opens, and the right panel comes up by itself. The rest wait for a click or are turned on in the settings.',
    items: {
      pool: { title: 'Discover and random effects', text: 'Every card that may come, with pictures and filters.' },
      counters: { title: 'Counters', text: 'How far C’Thun is from its upgrade, what has been buffed and how many minions died. Standard, Arena and Battlegrounds have counters of their own.' },
      archetype: { title: 'Opponent’s archetype', text: 'Which deck your opponent plays, how likely that is and which cards may still be in it.' },
      strategy: { title: 'Tavern strategies', text: 'How to play a build, which minions to look for and when to move into it. For Solo games; some of the advice is in Russian.' },
      secrets: { title: 'Secrets', text: 'Which secrets are still possible. Those that would have triggered by now leave the list.' },
      arena: { title: 'Arena draft', text: 'A grade for every card you are offered, the mana curve and the average score of the deck. It is a beta that you turn on in the settings.' },
      library: { title: 'Tavern library', text: 'The minions of this lobby by tier and type.' },
      graveyard: { title: 'Graveyard', text: 'Who died this game, on your side and on theirs. Turn it on in the settings.' },
    },
  },
  window: {
    title: 'See which decks raise your rank',
    lead: 'Your stats build up by themselves, separately for every mode.',
    open: 'Open the full screenshot',
    alt: 'The HearthPulse window',
    note: 'The screenshots show a sample history.',
    pages: [
      { id: 'standard', title: 'Decks', text: 'Win rate, rank and matchups of every deck in Standard and Wild. Next to them, the cards it is missing and their price in dust.' },
      { id: 'battlegrounds', title: 'Battlegrounds', text: 'Rating by game, average place, best heroes and your strongest warband. Solo and Duos are counted apart.' },
      { id: 'arena', title: 'Arena', text: 'Every run with its deck and score, and you can add the rewards. Next to it, the win rate of every class.' },
      { id: 'collection', title: 'Collection', text: 'How much of each set you own and how much dust completes it. Skins, coins and card backs are there too.' },
      { id: 'history', title: 'History', text: 'Every game with its deck or warband. Save the important ones and find any by hero or deck.' },
      { id: 'wrapped', title: 'Recap', text: 'Your month and year in numbers: hours played, win streak, favourite class, deck and hero.' },
    ],
  },
  profile: {
    title: 'Check your rank and decks from your phone',
    lead: 'Sign in to the program with your profile, and every game shows up in it on the site by itself.',
    pageAlt: 'A player’s page on hearthpulse.net: win rate, best rank, time played and three decks with charts.',
    phoneAlt: 'My statistics on a phone: Battlegrounds rating, rank in Standard and Wild.',
    note: 'The screenshots show a sample history. The profile pages are in Russian for now.',
    points: [
      { title: 'Your own stats', text: 'Rating and rank by game, decks, heroes and Arena runs. Every game has a page of its own.' },
      { title: 'A link for friends', text: 'The page has no email and no BattleTag. It shows your stats only if you open them.' },
      { title: 'Your data', text: 'Sending can be turned off in the program, and everything it sent can be downloaded or deleted in your account.' },
    ],
  },
  all: {
    title: 'Everything HearthPulse does',
    lead: 'You can turn off, move or enlarge any panel. The likely deck, the graveyard and the turn timer are turned on in the settings.',
    groups: [
      { title: 'Match', items: ['Mulligan: card grades and their effect on win rate', 'The chance to draw each card', 'The turn your opponent drew a card', 'Opponent’s likely deck and archetype', 'Possible secrets', 'Discover and random effect pools', 'Related cards next to the one you point at', 'Damage each board can deal', 'Graveyard, counters and turn timer'] },
      { title: 'Battlegrounds', items: ['Hero grades for your rating', 'The best buy and trinket marked', 'Fight odds with a damage range', 'The last warband of every opponent', 'Tavern tiers and minion types in the lobby', 'Library of tavern cards', 'Strategies for popular Solo builds', 'Your teammate’s board in Duos'] },
      { title: 'Arena and Tavern Brawl', items: ['Draft helper, beta', 'Win rates of Arena classes', 'Runs with decks and scores', 'Underground Arena on its own', 'Decks of the week for the Brawl with codes'] },
      { title: 'History and stats', items: ['Turn-by-turn replays of the last 3,000 games', '3D replay and a link for friends', 'Other players’ replays from a file', 'Bookmarks in replays', 'Rank, rating and places by day', 'Win rate against every class', 'Card page with mulligan and archetypes', 'CSV export', 'Transfer from Hearthstone Deck Tracker and Firestone'] },
      { title: 'Collection', items: ['Cards by set and rarity', 'Dust to a full set', 'Cards your deck is missing', 'Skins, coins and card backs', 'Achievements', 'Monthly and yearly recap'] },
      { title: 'Streaming', items: ['OBS windows: deck, lobby, odds, session', 'Streamer mode hides the opponent and your BattleTag', 'Pictures of decks and of the session'] },
      { title: 'Look', items: ['14 themes and your own colour', 'Three styles of the deck list', 'Corners, density and size', 'Any place on the screen', 'Search in the settings', 'English and Russian'] },
      { title: 'Setup and data', items: ['Windows, macOS and Linux', 'Runs without Overwolf', 'Updates itself on Windows', 'Restores the previous version if an update fails', 'Only reads the game', 'Data sharing can be turned off', 'Your collection stays on your computer'] },
    ],
  },
};

export const FEATURES_COPY: Record<LandingLang, FeaturesCopy> = { ru: RU, en: EN };
