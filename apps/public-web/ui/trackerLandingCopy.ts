import type { FilmCopy } from './TrackerFilm';
import type { QuestionsCopy } from './TrackerParts';
import type { SceneCopy, SceneStopCopy } from './TrackerScene';
import type { LandingLang } from './trackerScenes';

type SceneSection = { title: string; lead: string; scene: SceneCopy; stops: SceneStopCopy[] };

export type TrackerCopy = {
  title: string;
  lead: string;
  profile: string;
  mine: string;
  news: string;
  launch: string;
  film: FilmCopy;
  match: SceneSection;
  battlegrounds: SceneSection & { more: string };
  replay: { title: string; lead: string; demo: { alt: string; play: string; title: string; failed: string } };
  themes: { title: string; lead: string; names: { id: string; name: string }[]; alt: (name: string) => string };
  move: { title: string; proof: { value: string; text: string }; text: string[];
    example: { found: { name: string; text: string }[]; result: { name: string; text: string }; note: string } };
  questions: QuestionsCopy;
  final: { title: string; text: string };
};

const RU: TrackerCopy = {
  title: 'Дек-трекер Hearthstone, который подсказывает прямо над столом',
  lead: 'HearthPulse показывает, какие карты оставить на муллигане, что осталось в колоде и какие у вас шансы в бою на Полях сражений. Бесплатно и без рекламы.',
  profile: 'Создать профиль',
  mine: 'Мой профиль',
  news: 'Новости о выходе в Telegram',
  launch: 'Выйдет в январе 2027 года на Windows, macOS и Linux',
  film: {
    alt: 'Муллиган в Hearthstone: три карты на выбор, над ними оценки трекера.',
    overlay: 'Оверлей', pause: 'Остановить ролик', play: 'Показать ролик',
    shots: [
      { question: 'Какие карты оставить?', answer: 'Над каждой видны оценка и вклад в победы.' },
      { question: 'Что осталось в колоде?', answer: 'Список показывает, сколько копий ещё не вышло.' },
      { question: 'Когда он взял эту карту?', answer: 'Под картами соперника стоит номер хода.' },
      { question: 'Что у него за колода?', answer: 'Трекер узнаёт её по сыгранным картам.' },
      { question: 'Какого героя выбрать?', answer: 'Над каждым видно его среднее место.' },
      { question: 'Кто выиграет этот бой?', answer: 'Шансы видны ещё до конца боя.' },
    ],
  },
  match: {
    title: 'Считать карты больше не нужно',
    lead: 'Трекер читает журнал игры и помнит каждую сыгранную карту, вашу и соперника.',
    scene: {
      alt: 'Стол Hearthstone в середине партии: Воин против Жреца, по краям панели трекера.',
      pause: 'Остановить показ', play: 'Показать по очереди',
    },
    stops: [
      { title: 'Ваша колода', text: 'Сколько копий каждой карты ещё не вышло. Сыгранные карты гаснут, а не пропадают из списка.' },
      { title: 'Рука соперника', text: 'Под каждой картой ход, на котором её взяли. Буквой «М» отмечены карты со старта.' },
      { title: 'Вероятная колода', text: 'По сыгранным картам трекер находит похожий список из меты и показывает, чего ещё ждать. Включается в настройках.' },
    ],
  },
  battlegrounds: {
    title: 'На Полях сражений шансы видны до конца боя',
    more: 'Трекер для Полей сражений подробнее',
    lead: 'Подсказки есть на каждом этапе, от выбора героя до последнего боя. Лучшая покупка в таверне отмечена.',
    scene: {
      alt: 'Бой на Полях сражений: два стола существ, слева список игроков, сверху шансы на победу.',
      pause: 'Остановить показ', play: 'Показать по очереди',
    },
    stops: [
      { title: 'Выбор героя', text: 'Среднее место каждого героя с поправкой на ваш рейтинг и типы существ в лобби.' },
      { title: 'Шансы на бой', text: 'Трекер до десяти тысяч раз разыгрывает бой и считает победу, ничью, поражение и урон.' },
      { title: 'Стол соперника', text: 'Каким его стол был при прошлой встрече, как давно это было и чем закончился ваш бой.' },
      { title: 'Лобби', text: 'Уровень таверны каждого игрока и главный тип его существ, когда его стол уже показали в бою.' },
    ],
  },
  replay: {
    title: 'Сыгранную партию можно пересмотреть в 3D',
    lead: 'Трекер сохраняет её целиком. Повтор открывается в браузере, а в ссылке для друзей нет ни имён, ни BattleTag.',
    demo: {
      alt: 'Повтор боя на Полях сражений в 3D-плеере HearthPulse, внизу шкала партии и кнопки.',
      play: 'Запустить бой',
      title: 'Повтор боя на Полях сражений',
      failed: 'Этот браузер не смог запустить 3D. Попробуйте открыть страницу на компьютере.',
    },
  },
  themes: {
    title: 'Четырнадцать тем и любое место на экране',
    lead: 'Цвет, углы, плотность и размер панелей меняются в настройках. Двигать их можно мышью прямо в игре.',
    names: [
      { id: 'graphite', name: 'Графит' }, { id: 'tavern', name: 'Таверна' }, { id: 'frost', name: 'Лёд' },
      { id: 'fel', name: 'Скверна' }, { id: 'arcane', name: 'Аркана' }, { id: 'ember', name: 'Жар' },
    ],
    alt: name => `Список колоды в теме «${name}»`,
  },
  move: {
    title: 'Партии из старого трекера переедут с вами',
    proof: { value: '559 из 560', text: 'партий перешли из Hearthstone Deck Tracker за 21 секунду на проверке 1 ноября 2026 года' },
    text: [
      'При первом запуске HearthPulse найдёт на компьютере историю Hearthstone Deck Tracker и Firestone и предложит её забрать. Старые файлы он только читает, поэтому прежний трекер останется как был.',
      'Firestone хранит историю на своём сервере. Из него переедет то, что лежит на компьютере.',
    ],
    example: {
      found: [{ name: 'Hearthstone Deck Tracker', text: '1284 игры и 46 колод' }, { name: 'Firestone', text: '317 игр' }],
      result: { name: 'HearthPulse', text: 'Партии из обоих в одной истории' },
      note: 'Пример того, что программа находит при первом запуске. HearthPulse не связан с HearthSim (Hearthstone Deck Tracker) и Zero to Heroes (Firestone).',
    },
  },
  questions: {
    title: 'Вопросы о трекере',
    links: [{ label: 'Справка HearthPulse', href: '/faq/' }],
    items: [
      { title: 'Сколько он стоит?', text: 'Список колоды, муллиган, шансы на бой, повторы и своя статистика бесплатны, рекламы в программе нет. Дневной лимит возможен только у подсказок по статистике сообщества на Полях сражений, с подпиской они идут без лимита.' },
      { title: 'Вмешивается ли он в игру?', text: 'Нет. Трекер читает журнал, который Hearthstone ведёт сама. На Windows и Linux он читает ещё и память игры, чтобы узнать ранг, рейтинг, коллекцию и лобби; это отключается в настройках. В игру он ничего не записывает, не нажимает за вас и не показывает скрытых карт.' },
      { title: 'Нужен ли Overwolf?', text: 'Нет, это отдельная программа. Hearthstone Deck Tracker и Firestone для неё тоже не нужны, но игры из них можно забрать.' },
      { title: 'Есть ли дек-трекер на телефон?', text: 'Нет: оверлей работает поверх Hearthstone на компьютере. На Android и iPhone открывается ваш профиль, в нём ранг, рейтинг, колоды и страницы партий.' },
      { title: 'Что уходит с моего компьютера?', text: 'Записи партий попадают в общую статистику без имени, BattleTag и аккаунта. Если вы вошли в профиль, партии появятся и в нём. И то и другое выключается в настройках, а уже отправленные записи программа попросит сервер удалить. Коллекция и пыль остаются на компьютере.' },
      { title: 'Какие режимы поддерживаются?', text: 'Стандартный, Вольный, Арена, Потасовка и Поля сражений в Соло и Дуэтах. Интерфейс есть на русском и английском.' },
      { title: 'Подойдёт ли он для стримов?', text: 'Да. Панели выводятся отдельными окнами для OBS, а режим стримера прячет имя и рейтинг соперника и ваш BattleTag.' },
      { title: 'Зачем заводить профиль сейчас?', text: 'С этим же аккаунтом вы войдёте в программу. После выхода в нём будут собираться ваши партии, а повторы вы добавите сами.' },
    ],
  },
  final: { title: 'Заведите профиль до выхода трекера', text: 'В январе войдёте в программу с тем же аккаунтом, и партии будут собираться в нём с первого дня.' },
};

const EN: TrackerCopy = {
  title: 'The Hearthstone deck tracker that helps right over the board',
  lead: 'HearthPulse shows which cards to keep in the mulligan, what is left in your deck and your odds in a Battlegrounds fight. Free, with no ads.',
  profile: 'Create a profile',
  mine: 'My profile',
  news: 'Release news on Telegram (in Russian)',
  launch: 'Out in January 2027 for Windows, macOS and Linux',
  film: {
    alt: 'Hearthstone mulligan: three cards to choose from with tracker grades above them.',
    overlay: 'Overlay', pause: 'Stop the film', play: 'Play the film',
    shots: [
      { question: 'Which cards do I keep?', answer: 'Every card shows its grade and its effect on your win rate.' },
      { question: 'What is left in my deck?', answer: 'The list shows how many copies are still to come.' },
      { question: 'When did they draw it?', answer: 'The turn number is under the cards in their hand.' },
      { question: 'What deck is that?', answer: 'The tracker knows it from the cards played.' },
      { question: 'Which hero do I pick?', answer: 'The average place is above every hero.' },
      { question: 'Who wins this fight?', answer: 'The odds are there before it ends.' },
    ],
  },
  match: {
    title: 'You can stop counting cards',
    lead: 'The tracker reads the game log and remembers every card played, yours and your opponent’s.',
    scene: {
      alt: 'A Hearthstone board in the middle of a game: Warrior against Priest, tracker panels on the sides.',
      pause: 'Stop the tour', play: 'Play the tour',
    },
    stops: [
      { title: 'Your deck', text: 'How many copies of each card are still to come. Played cards fade instead of leaving the list.' },
      { title: 'Opponent’s hand', text: 'The turn each card was drawn, right under it. “M” marks cards kept from the start.' },
      { title: 'Likely deck', text: 'From the cards already played the tracker finds a matching meta list and shows what to expect. Turn it on in the settings.' },
    ],
  },
  battlegrounds: {
    title: 'In Battlegrounds you see the odds before the fight ends',
    more: 'More about the Battlegrounds tracker',
    lead: 'Help at every step, from the hero pick to the last fight. The best buy in the tavern is marked.',
    scene: {
      alt: 'A Battlegrounds fight: two warbands, the lobby on the left and the win odds at the top.',
      pause: 'Stop the tour', play: 'Play the tour',
    },
    stops: [
      { title: 'Hero pick', text: 'The average place of each hero, adjusted for your rating and the minion types in the lobby.' },
      { title: 'Fight odds', text: 'The tracker plays the fight up to ten thousand times and counts wins, ties, losses and damage.' },
      { title: 'Enemy warband', text: 'What it looked like when you last met, how long ago that was and how your fight ended.' },
      { title: 'Lobby', text: 'The tavern tier of every player and their main minion type once their warband has been seen in a fight.' },
    ],
  },
  replay: {
    title: 'Watch your games again in 3D',
    lead: 'The tracker keeps the whole game. The replay opens in a browser, and a shared link carries no names or BattleTags.',
    demo: {
      alt: 'A Battlegrounds fight in the HearthPulse 3D player with the timeline and controls below.',
      play: 'Play the fight',
      title: 'Battlegrounds fight replay',
      failed: 'This browser could not start 3D. Try opening the page on a computer.',
    },
  },
  themes: {
    title: 'Fourteen themes, any place on the screen',
    lead: 'Change the colour, corners, density and size of the panels in the settings. Drag them with the mouse right in the game.',
    names: [
      { id: 'graphite', name: 'Graphite' }, { id: 'tavern', name: 'Tavern' }, { id: 'frost', name: 'Frost' },
      { id: 'fel', name: 'Fel' }, { id: 'arcane', name: 'Arcane' }, { id: 'ember', name: 'Ember' },
    ],
    alt: name => `Deck list in the ${name} theme`,
  },
  move: {
    title: 'Games from your old tracker move with you',
    proof: { value: '559 of 560', text: 'games came over from Hearthstone Deck Tracker in 21 seconds in our test on November 1, 2026' },
    text: [
      'On the first start HearthPulse looks for Hearthstone Deck Tracker and Firestone history on your computer and offers to bring it over. It only reads the old files, so your previous tracker stays as it was.',
      'Firestone keeps its history on its own server. What it has on your computer can be moved.',
    ],
    example: {
      found: [{ name: 'Hearthstone Deck Tracker', text: '1,284 games and 46 decks' }, { name: 'Firestone', text: '317 games' }],
      result: { name: 'HearthPulse', text: 'Games from both in one history' },
      note: 'An example of what the program finds on its first start. HearthPulse is not affiliated with HearthSim (Hearthstone Deck Tracker) or Zero to Heroes (Firestone).',
    },
  },
  questions: {
    title: 'Questions about the tracker',
    links: [{ label: 'HearthPulse help (in Russian)', href: '/faq/' }],
    items: [
      { title: 'How much does it cost?', text: 'The deck list, mulligan, fight odds, replays and your own stats are free, and the program has no ads. Only the hints from community stats in Battlegrounds may have a daily limit, which a subscription lifts.' },
      { title: 'Does it interfere with the game?', text: 'No. The tracker reads the log that Hearthstone writes itself. On Windows and Linux it also reads the game’s memory for your rank, rating, collection and lobby; you can turn that off in the settings. It writes nothing to the game, never clicks for you and never shows hidden cards.' },
      { title: 'Do I need Overwolf?', text: 'No, it is a program of its own. It does not need Hearthstone Deck Tracker or Firestone either, though you can bring your games over from them.' },
      { title: 'Is there a mobile deck tracker?', text: 'No: the overlay runs over Hearthstone on a computer. On Android and iPhone you can open your profile with your rank, rating, decks and games.' },
      { title: 'What leaves my computer?', text: 'Game records go to the shared stats without your name, BattleTag or account. If you are signed in, your games also appear in your profile. Both can be turned off in the settings, and the program then asks the server to delete the records already sent. Your collection and dust stay on your computer.' },
      { title: 'Which modes does it support?', text: 'Standard, Wild, Arena, Tavern Brawl and Battlegrounds in Solo and Duos. The interface is in English and Russian.' },
      { title: 'Is it good for streaming?', text: 'Yes. The panels open as separate windows for OBS, and streamer mode hides the opponent’s name and rating and your BattleTag.' },
      { title: 'Why create a profile now?', text: 'You will sign in to the program with the same account. After the release your games will be kept there, and you can add replays yourself.' },
    ],
  },
  final: { title: 'Set up your profile before the release', text: 'In January you will sign in to the program with the same account, and it will keep your games from day one.' },
};

export const TRACKER_COPY: Record<LandingLang, TrackerCopy> = { ru: RU, en: EN };
