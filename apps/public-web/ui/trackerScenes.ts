/**
 * The game scenes of the tracker landing. A scene is a 16:9 frame of the real table with the overlay
 * pieces as separate transparent pictures; every position is a percentage of that frame, measured on
 * the 2880×1620 offscreen render they were cut from (docs/specs/tracker-site.md).
 */
export type LandingLang = 'ru' | 'en';
export type SceneId = 'mulligan' | 'match' | 'battlegrounds';
type BoardId = 'mulligan' | 'match' | 'heroes' | 'fight';

export type Camera = { x: number; y: number; zoom: number };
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
};
export type SceneData = {
  boards: BoardId[];
  rest: Shot;
  stops: { id: string; shot: Shot }[];
  pieces: ScenePiece[];
};

const ROOT = '/main_assets/app/scenes';
export const sceneFile = (name: string) => `${ROOT}/${name}`;
export const boardSrcSet = (board: BoardId, lang: LandingLang, type: 'avif' | 'webp') =>
  `${sceneFile(`${board}-${lang}-1080.${type}`)} 1080w, ${sceneFile(`${board}-${lang}-1920.${type}`)} 1920w`;
/** The phone frame is taller than the table, so the table is painted wider than the screen. */
export const BOARD_SIZES = '(max-width: 767px) 225vw, 100vw';

const shot = (board: BoardId, wide: [number, number, number], phone: [number, number, number]): Shot => ({
  board,
  wide: { x: wide[0], y: wide[1], zoom: wide[2] },
  phone: { x: phone[0], y: phone[1], zoom: phone[2] },
});

export function sceneData(id: SceneId, lang: LandingLang): SceneData {
  const own = (name: string) => sceneFile(`${name}-${lang}.webp`);
  const both = (name: string) => sceneFile(`${name}.webp`);
  if (id === 'mulligan') {
    return {
      boards: ['mulligan'],
      rest: shot('mulligan', [0.5, 0.3, 1], [0.5, 0.42, 1.04]),
      stops: [],
      pieces: [
        { id: 'opponent', src: own('mull-opp'), board: 'mulligan', x: 0, y: 7.04, w: 13.54, width: 390, height: 149, enter: 'left' },
        { id: 'deck', src: own('mull-deck'), board: 'mulligan', x: 86.46, y: 7.04, w: 13.54, width: 390, height: 1101, enter: 'right' },
        { id: 'card-1', src: both('mull-a'), board: 'mulligan', x: 30.52, y: 19.29, w: 4.17, width: 120, height: 149, enter: 'pop' },
        { id: 'card-2', src: both('mull-d'), board: 'mulligan', x: 48.33, y: 20.22, w: 3.96, width: 114, height: 129, enter: 'pop' },
        { id: 'card-3', src: both('mull-s'), board: 'mulligan', x: 65.87, y: 19.29, w: 4.31, width: 124, height: 149, enter: 'pop' },
        { id: 'hand', src: both('mull-hand'), board: 'mulligan', x: 47.5, y: 64.81, w: 5.62, width: 162, height: 66, enter: 'pop' },
      ],
    };
  }
  if (id === 'match') {
    return {
      boards: ['match'],
      rest: shot('match', [0.5, 0, 1], [0.5, 0, 1]),
      stops: [
        { id: 'deck', shot: shot('match', [1, 0.36, 1.42], [1, 0.3, 2.1]) },
        { id: 'hand', shot: shot('match', [0.48, 0, 2.2], [0.478, 0, 2.3]) },
        { id: 'likely', shot: shot('match', [0.86, 0.2, 1.9], [0.788, 0.22, 2.4]) },
      ],
      pieces: [
        { id: 'opponent', src: own('match-opp'), board: 'match', x: 0, y: 7.04, w: 13.54, width: 390, height: 149, enter: 'left' },
        { id: 'marks', src: both('match-marks'), board: 'match', x: 39.1, y: 1.17, w: 17.33, width: 499, height: 100, enter: 'top' },
        { id: 'likely', src: own('match-likely'), board: 'match', x: 72.08, y: 7.04, w: 13.54, width: 390, height: 549, enter: 'right' },
        { id: 'deck', src: own('match-deck'), board: 'match', x: 86.46, y: 7.04, w: 13.54, width: 390, height: 1101, enter: 'right' },
      ],
    };
  }
  const odds = lang === 'ru' ? { x: 41.53, w: 16.98, width: 489 } : { x: 41.67, w: 16.67, width: 480 };
  const heroes: [number, number, number][] = [[21.96, 3.68, 106], [39.67, 3.72, 107], [57.27, 3.92, 113], [74.97, 3.92, 113]];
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
      { id: 'lobby', src: own('fight-lobby'), board: 'fight', x: 16.46, y: 3.3, w: 17.74, width: 511, height: 78, enter: 'left' },
      { id: 'tiers', src: both('fight-tiers'), board: 'fight', x: 18.33, y: 17.78, w: 3.26, width: 94, height: 609, enter: 'left' },
      { id: 'odds', src: own('fight-odds'), board: 'fight', y: 0.56, height: 93, enter: 'top', ...odds },
      { id: 'table', src: own('fight-popup'), board: 'fight', x: 37.15, y: 5.93, w: 25.73, width: 741, height: 389, enter: 'top', onlyAt: 'table' },
      ...heroes.map(([x, w, width], index): ScenePiece => ({
        id: `hero-${index + 1}`, src: both(`hero-${index + 1}`), board: 'heroes', x, y: 20.93, w, width, height: 129, enter: 'pop',
      })),
    ],
  };
}
