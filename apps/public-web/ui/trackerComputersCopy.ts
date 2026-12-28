import type { ModeCopy, Point } from './trackerModeCopy';
import type { LandingLang } from './trackerScenes';

export type ComputersCopy = ModeCopy & {
  alt: string;
  /** What a system needs and what is different there; the facts are of the program's README and platform code. */
  systems: { title: string; lead: string; items: { name: string; facts: Point[] }[] };
};

const RU: ComputersCopy = {
  title: 'Дек-трекер Hearthstone для Mac и Linux',
  lead: 'Оценки на муллигане, остаток колоды, рука соперника и шансы на бой прямо над игрой. Без Overwolf, бесплатно и без рекламы.',
  alt: 'Середина партии: справа список вашей колоды, рядом вероятная колода соперника.',
  systems: {
    title: 'Что нужно вашему компьютеру',
    lead: 'Обе версии собраны под свою систему, виртуальная машина с Windows не нужна.',
    items: [
      { name: 'macOS', facts: [
        { title: 'Система', text: 'macOS 12 Monterey или новее' },
        { title: 'Процессор', text: 'Apple Silicon или Intel, у каждого свой файл' },
        { title: 'Установка', text: '.dmg, .pkg или .zip. Пакет пока не заверен Apple, поэтому первый запуск нужно разрешить вручную' },
        { title: 'Оверлей', text: 'Держится над игрой в полном экране. Права на запись экрана и управление компьютером не нужны' },
        { title: 'Чего нет', text: 'Ранга, рейтинга, коллекции, достижений, типов существ лобби и оценок на драфте Арены. Их трекер берёт из памяти игры, а на Mac он её не читает' },
      ] },
      { name: 'Linux', facts: [
        { title: 'Система', text: 'X11 или Wayland с XWayland, x64 или arm64' },
        { title: 'Hearthstone', text: 'В Wine: через Lutris, Bottles, Proton или обычный префикс. Трекер находит игру сам' },
        { title: 'Установка', text: '.deb, .rpm, .AppImage или .tar.gz' },
        { title: 'Оверлей', text: 'Держится над окном игры и пропускает в неё нажатия мыши' },
        { title: 'Ранг и коллекция', text: 'Есть, как на Windows. Если система запрещает читать память игры (ptrace_scope в Ubuntu, Debian и Arch), трекер подскажет, что изменить' },
      ] },
    ],
  },
  stats: {
    title: 'Партии видны с любого устройства',
    lead: 'Войдите в программу со своим профилем, и партии с Mac, Linux и Windows соберутся в нём вместе.',
    alt: 'История партий в программе HearthPulse', open: 'Открыть снимок целиком', note: 'На снимке пример истории игр.',
    points: [
      { title: 'История', text: 'Все партии с колодами и столами. Любую можно найти по герою или колоде.' },
      { title: 'Повторы', text: 'По ходам работают везде. Для 3D на Linux нужен WebKitGTK, на Mac всё уже есть.' },
      { title: 'Обновления', text: 'Пока вручную: новая версия ставится поверх старой, история остаётся.' },
    ],
  },
  questions: {
    title: 'Вопросы о Mac и Linux',
    links: [
      { label: 'Как работают оценки на муллигане', href: '/tracker/mulligan/' },
      { label: 'Шансы на бой на Полях сражений', href: '/tracker/battlegrounds/' },
    ],
    items: [
      { title: 'Работают ли на Mac Поля сражений?', text: 'Да. Шансы на бой, столы соперников и библиотека таверны есть, потому что столы трекер видит в журнале игры. Типы существ лобби и рейтинг трекер на Mac не узнаёт.' },
      { title: 'Нужны ли Overwolf или Wine на Mac?', text: 'Нет. Это обычная программа для macOS, и работает она с обычной версией Hearthstone.' },
      { title: 'Можно ли перенести историю из другого трекера?', text: 'Из Hearthstone Deck Tracker и Firestone можно. Папку Hearthstone Deck Tracker на Mac и Linux укажите в настройках: это программа для Windows, и сам трекер её не найдёт. Из HSTracker перенести пока нельзя.' },
      { title: 'Нужно ли что-то настраивать в игре?', text: 'При первом запуске трекер сам включит журнал Hearthstone. После этого игру нужно один раз перезапустить.' },
      { title: 'Не заблокируют ли за него?', text: 'Трекер только читает: журнал игры, а на Linux ещё и память. Он ничего в неё не записывает, не нажимает за вас и не показывает скрытых карт. С Blizzard программа не связана.' },
      { title: 'Есть ли дек-трекер на телефон?', text: 'Нет: оверлею нужна Hearthstone на компьютере. На Android и iPhone открывается ваш профиль с партиями и статистикой.' },
    ],
  },
  final: { title: 'Mac, Linux и Windows получат трекер вместе', text: 'Заведите профиль сейчас. В январе войдёте с ним в программу на любом компьютере.' },
};

const EN: ComputersCopy = {
  title: 'A Hearthstone deck tracker for Mac and Linux',
  lead: 'Mulligan grades, the cards left in your deck, the opponent’s hand and fight odds right over the game. No Overwolf, free and with no ads.',
  alt: 'The middle of a game: your deck list on the right and the opponent’s likely deck next to it.',
  systems: {
    title: 'What your computer needs',
    lead: 'Each version is built for its own system, so you need no virtual machine with Windows.',
    items: [
      { name: 'macOS', facts: [
        { title: 'System', text: 'macOS 12 Monterey or later' },
        { title: 'Processor', text: 'Apple Silicon or Intel, with a file for each' },
        { title: 'Install', text: '.dmg, .pkg or .zip. The package is not notarized by Apple yet, so you allow the first start by hand' },
        { title: 'Overlay', text: 'Stays over the game in full screen. It needs no screen recording and no accessibility permission' },
        { title: 'Not there', text: 'Rank, rating, collection, achievements, the minion types of a Battlegrounds lobby and Arena draft grades. The tracker takes them from the game’s memory, which it does not read on a Mac' },
      ] },
      { name: 'Linux', facts: [
        { title: 'System', text: 'X11, or Wayland with XWayland, x64 or arm64' },
        { title: 'Hearthstone', text: 'In Wine: Lutris, Bottles, Proton or a plain prefix. The tracker finds the game itself' },
        { title: 'Install', text: '.deb, .rpm, .AppImage or .tar.gz' },
        { title: 'Overlay', text: 'Stays over the game window and lets your clicks through' },
        { title: 'Rank and collection', text: 'There, as on Windows. If your system forbids reading the game’s memory (ptrace_scope on Ubuntu, Debian and Arch), the tracker says what to change' },
      ] },
    ],
  },
  stats: {
    title: 'See your games from any device',
    lead: 'Sign in to the program with your profile, and your games from Mac, Linux and Windows come together in it.',
    alt: 'The history of games in the HearthPulse program', open: 'Open the full screenshot', note: 'The screenshot shows a sample history.',
    points: [
      { title: 'History', text: 'Every game with its deck or warband. Find any of them by hero or deck.' },
      { title: 'Replays', text: 'Turn by turn they work everywhere. 3D needs WebKitGTK on Linux; a Mac has all it takes.' },
      { title: 'Updates', text: 'By hand for now: the new version goes over the old one, and your history stays.' },
    ],
  },
  questions: {
    title: 'Questions about Mac and Linux',
    links: [
      { label: 'How mulligan grades work', href: '/en/tracker/mulligan/' },
      { label: 'Battlegrounds fight odds', href: '/en/tracker/battlegrounds/' },
    ],
    items: [
      { title: 'Does the Battlegrounds tracker work on a Mac?', text: 'Yes. Fight odds, enemy warbands and the tavern library are there, because the tracker sees the boards in the game’s log. On a Mac it cannot learn your rating or the minion types of the lobby.' },
      { title: 'Do I need Overwolf, or Wine on a Mac?', text: 'No. It is a regular macOS program, and it works with the regular Mac version of Hearthstone.' },
      { title: 'Can I bring my history from another tracker?', text: 'From Hearthstone Deck Tracker and Firestone, yes. On a Mac or Linux choose the Hearthstone Deck Tracker folder in the settings: it is a Windows program, so the tracker will not find it by itself. From HSTracker, not yet.' },
      { title: 'Do I have to set anything up in the game?', text: 'On its first start the tracker turns on the Hearthstone log by itself. Restart the game once after that.' },
      { title: 'Can I get banned for it?', text: 'The tracker only reads: the game’s log and, on Linux, its memory. It writes nothing to the game, never clicks for you and never shows hidden cards. The program is not affiliated with Blizzard.' },
      { title: 'Is there a deck tracker for mobile?', text: 'No: the overlay needs Hearthstone on a computer. On Android and iPhone you can open your profile with your games and stats.' },
    ],
  },
  final: { title: 'Mac, Linux and Windows get the tracker together', text: 'Create a profile now. In January you will sign in with it on any computer.' },
};

export const COMPUTERS_COPY: Record<LandingLang, ComputersCopy> = { ru: RU, en: EN };
