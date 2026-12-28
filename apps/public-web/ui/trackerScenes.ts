import type { TrackerLang } from '@/src/app/routing/trackerPages';

/**
 * The game scenes of the tracker landing. A scene is a 16:9 frame of the real table with the overlay
 * pieces as separate transparent pictures; every position is a percentage of that frame, measured on
 * the 3840×2160 offscreen render they were cut from (docs/specs/tracker-site.md).
 */
export type LandingLang = TrackerLang;
export type SceneId = 'mulligan' | 'match' | 'battlegrounds';
export type BoardId = 'mulligan' | 'match' | 'heroes' | 'fight';

/** `at`: how far down the frame the point `y` stands, the middle by default. */
export type Camera = { x: number; y: number; zoom: number; at?: number };
/** Where the camera looks on a wide screen and on a phone, whose frame is a tall crop of the table. */
export type Shot = { wide: Camera; phone: Camera; board: BoardId };
export type ScenePiece = {
  id: string;
  src: string;
  board: BoardId;
  x: number;
  y: number;
  w: number;
  width: number;
  height: number;
  enter: 'left' | 'right' | 'top' | 'pop';
  /** Shown only at this stop: the enemy table opens on hover in the app. */
  onlyAt?: string;
  /** Hidden at this stop: the app takes the odds away while the enemy table is open. */
  notAt?: string;
};
export type SceneData = {
  boards: BoardId[];
  rest: Shot;
  stops: { id: string; shot: Shot }[];
  pieces: ScenePiece[];
};

/** The menu names a scene and its stop; the scene (`TrackerScene.tsx`) moves its camera there. */
export const SHOW_STOP_EVENT = 'tracker:show-stop';
export type ShowStop = { scene: SceneId; stop: string };
export const sceneAnchor = (scene: SceneId, lang: LandingLang) => `tracker-scene-${scene}-${lang}`;

/** Both lead to the account page; the first opens its registration form. */
export const PROFILE_URL = '/?login=register';
export const SIGN_IN_URL = '/?login';

const ROOT = '/main_assets/app/scenes';
/**
 * Browsers and the edges keep a picture for a month without asking again, so a new one needs a new address.
 * This is the digest of the whole folder; tests/tracker-scene-version.test.mjs prints it when a file changes.
 */
const VERSION = '1408aab8';
export const sceneFile = (name: string) => `${ROOT}/${name}?v=${VERSION}`;
/** The camera comes close to these tables, so they also have a picture for that. */
const LARGE: BoardId[] = ['match', 'fight'];
export const boardSrcSet = (board: BoardId, lang: LandingLang, type: 'avif' | 'webp') =>
  [1080, 1920, ...(LARGE.includes(board) ? [2880] : [])].map(width => `${sceneFile(`${board}-${lang}-${width}.${type}`)} ${width}w`).join(', ');
/** Below this width a table is looked at through a phone frame (`tracker-landing.css`). */
export const PHONE = '(max-width: 767px)';
/** What a phone paints first: the smallest file. The film takes the sharp one once the page has loaded. */
export const phoneBoard = (board: BoardId, lang: LandingLang) => sceneFile(`${board}-${lang}-1080.avif`);
/** The phone frame is taller than the table, so the table is painted wider than the screen. */
export const BOARD_SIZES = '(max-width: 767px) 225vw, 100vw';
/** A table with stops is looked at from close. */
export const TOUR_SIZES = '(max-width: 767px) 225vw, 160vw';

const shot = (board: BoardId, wide: [number, number, number, number?], phone: [number, number, number]): Shot => ({
  board,
  wide: { x: wide[0], y: wide[1], zoom: wide[2], at: wide[3] },
  phone: { x: phone[0], y: phone[1], zoom: phone[2] },
});

/** One badge under each card of the opponent's hand, left to right. */
const HAND: [number, number][] = [[39.17, 1.85], [44.38, 2.5], [49.48, 2.78], [54.58, 2.5], [59.53, 1.85]];

export function sceneData(id: SceneId, lang: LandingLang): SceneData {
  const own = (name: string) => sceneFile(`${name}-${lang}.webp`);
  const both = (name: string) => sceneFile(`${name}.webp`);
  if (id === 'mulligan') {
    return {
      boards: ['mulligan'],
      rest: shot('mulligan', [0.5, 0.3, 1], [0.5, 0.42, 1.04]),
      stops: [],
      pieces: [
        { id: 'opponent', src: own('mull-opp'), board: 'mulligan', x: 0, y: 7.04, w: 13.54, width: 520, height: 198, enter: 'left' },
        { id: 'deck', src: own('mull-deck'), board: 'mulligan', x: 86.46, y: 7.04, w: 13.54, width: 520, height: 1468, enter: 'right' },
        { id: 'card-1', src: both('mull-a'), board: 'mulligan', x: 30.52, y: 19.26, w: 4.17, width: 160, height: 198, enter: 'pop' },
        { id: 'card-2', src: both('mull-d'), board: 'mulligan', x: 48.36, y: 20.19, w: 3.91, width: 150, height: 172, enter: 'pop' },
        { id: 'card-3', src: both('mull-s'), board: 'mulligan', x: 65.86, y: 19.26, w: 4.32, width: 166, height: 198, enter: 'pop' },
        { id: 'hand', src: both('mull-hand'), board: 'mulligan', x: 47.5, y: 64.81, w: 5.62, width: 216, height: 88, enter: 'pop' },
      ],
    };
  }
  if (id === 'match') {
    return {
      boards: ['match'],
      rest: shot('match', [0.5, 0, 1], [0.5, 0, 1.04]),
      stops: [
        { id: 'deck', shot: shot('match', [1, 0.36, 1.42], [1, 0.3, 2.1]) },
        { id: 'hand', shot: shot('match', [0.48, 0, 2.2], [0.478, 0, 2.3]) },
        { id: 'likely', shot: shot('match', [0.86, 0.2, 1.9], [0.788, 0.22, 2.4]) },
      ],
      pieces: [
        { id: 'deck', src: own('match-deck'), board: 'match', x: 86.46, y: 7.04, w: 13.54, width: 520, height: 1468, enter: 'right' },
        { id: 'likely', src: own('match-likely'), board: 'match', x: 72.08, y: 7.04, w: 13.54, width: 520, height: 732, enter: 'right', notAt: 'left' },
        { id: 'opponent', src: own('match-opp'), board: 'match', x: 0, y: 7.04, w: 13.54, width: 520, height: 198, enter: 'left' },
        ...HAND.map(([x, y], index): ScenePiece => ({
          id: `mark-${index + 1}`, src: both(`match-mark-${index + 1}`), board: 'match', x, y, w: 1.46, width: 56, height: 44, enter: 'pop',
        })),
      ],
    };
  }
  const odds = lang === 'ru' ? { x: 41.51, w: 16.98, width: 652 } : { x: 41.67, w: 16.67, width: 640 };
  const heroes: [number, number, number][] = [[21.35, 3.65, 140], [39.4, 3.7, 142], [57.37, 3.91, 150], [75.49, 3.91, 150]];
  return {
    boards: ['fight', 'heroes'],
    rest: shot('fight', [0.5, 0, 1], [0.5, 0, 1]),
    stops: [
      { id: 'hero', shot: shot('heroes', [0.5, 0.3, 1.22], [0.385, 0.35, 1.02]) },
      { id: 'odds', shot: shot('fight', [0.5, 0, 2.2], [0.5, 0, 2.35]) },
      { id: 'table', shot: shot('fight', [0.5, 0.1, 1.75], [0.5, 0.1, 1.6]) },
      { id: 'lobby', shot: shot('fight', [0.2, 0.4, 1.55], [0.245, 0.28, 2]) },
    ],
    pieces: [
      { id: 'lobby', src: own('fight-lobby'), board: 'fight', x: 16.46, y: 3.33, w: 17.76, width: 682, height: 104, enter: 'left' },
      { id: 'tiers', src: both('fight-tiers'), board: 'fight', x: 19.48, y: 17.78, w: 3.28, width: 126, height: 812, enter: 'left' },
      { id: 'odds', src: own('fight-odds'), board: 'fight', y: 0.56, height: 124, enter: 'top', notAt: 'table', ...odds },
      { id: 'table', src: own('fight-popup'), board: 'fight', x: 37.14, y: 5.93, w: 25.73, width: 988, height: 518, enter: 'top', onlyAt: 'table' },
      ...heroes.map(([x, w, width], index): ScenePiece => ({
        id: `hero-${index + 1}`, src: both(`hero-${index + 1}`), board: 'heroes', x, y: 20.93, w, width, height: 172, enter: 'pop',
      })),
    ],
  };
}

export type FilmId = 'home' | 'battlegrounds' | 'mulligan';
export type FilmShot = { scene: SceneId; id: string; board: BoardId };

// The whole height of the table: a phone sees the average place of all four heroes.
const HERO = { id: 'hero', shot: shot('heroes', [0.5, 0.2, 1.05, 0.16], [0.503, 0.35, 1]) };
/** Both deck lists. The phone picture of the page about a Mac is cut by this camera: run `render:tracker-phone-scene` after moving it. */
const LIKELY = { id: 'likely', shot: shot('match', [0.8, 0.2, 1.5], [0.788, 0.16, 1.9]) };
const ODDS = { id: 'odds', shot: shot('fight', [0.5, 0, 2.1], [0.5, 0, 1.9]) };

const FILMS: Record<FilmId, { id: SceneId; rest: Shot; stops: SceneData['stops'] }[]> = {
  home: [
    { id: 'mulligan', rest: shot('mulligan', [0, 0.36, 1.24], [0.5, 0.42, 1.04]), stops: [
      { id: 'keep', shot: shot('mulligan', [0.5, 0.19, 1.12, 0.05], [0.5, 0.42, 1.04]) },
    ] },
    { id: 'match', rest: shot('match', [0.5, 0, 1], [0.5, 0, 1.04]), stops: [
      { id: 'left', shot: shot('match', [1, 0.33, 1.4], [1, 0.2, 1.7]) },
      { id: 'drawn', shot: shot('match', [0.497, 0, 2.3], [0.478, 0, 1.9]) },
      LIKELY,
    ] },
    { id: 'battlegrounds', rest: shot('fight', [0.5, 0, 1], [0.5, 0, 1]), stops: [HERO, ODDS] },
  ],
  battlegrounds: [
    { id: 'battlegrounds', rest: shot('fight', [0.2, 0.36, 1.2], [0.5, 0.3, 1.1]), stops: [
      HERO,
      ODDS,
      { id: 'table', shot: shot('fight', [0.5, 0.05, 1.6, 0.16], [0.5, 0.1, 1.6]) },
      { id: 'lobby', shot: shot('fight', [0.2, 0, 1.4], [0.245, 0.28, 2]) },
    ] },
  ],
  mulligan: [
    { id: 'mulligan', rest: shot('mulligan', [0.5, 0.19, 1.12, 0.05], [0.5, 0.42, 1.04]), stops: [
      { id: 'keep', shot: shot('mulligan', [0.33, 0.18, 1.6, 0.1], [0.326, 0.38, 1.6]) },
      { id: 'replace', shot: shot('mulligan', [0.503, 0.18, 1.6, 0.1], [0.503, 0.38, 1.6]) },
      { id: 'hand', shot: shot('mulligan', [0.503, 0.65, 1.5, 0.52], [0.503, 0.6, 1.5]) },
      { id: 'deck', shot: shot('mulligan', [1, 0.33, 1.4], [1, 0.2, 1.7]) },
    ] },
  ],
};

/** The table of the page about a Mac and Linux: the camera of the home film that has both deck lists in view. */
export function computersScene(lang: LandingLang) {
  return { data: { ...sceneData('match', lang), stops: [LIKELY] }, stop: LIKELY };
}
/** The same view for a phone in one picture, the overlay included (`scripts/render-tracker-phone-scene.mjs`). */
export const computersPhone = (lang: LandingLang, type: 'avif' | 'webp') => `computers-${lang}-phone.${type}`;

/**
 * The advertisement of a first screen (`TrackerFilm.tsx`): the tables seen by other cameras. On a wide screen
 * the words stand under the action, so every answer is kept in the upper two thirds of the frame: `at` holds
 * its top edge there on a low screen too.
 */
export function filmScenes(film: FilmId, lang: LandingLang): { scenes: { id: SceneId; data: SceneData }[]; shots: FilmShot[] } {
  const scenes = FILMS[film].map(({ id, rest, stops }) => ({ id, data: { ...sceneData(id, lang), rest, stops } }));
  return { scenes, shots: scenes.flatMap(({ id, data }) => data.stops.map(stop => ({ scene: id, id: stop.id, board: stop.shot.board }))) };
}
