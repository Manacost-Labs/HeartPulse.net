import path from 'node:path';
import sharp from 'sharp';
import { computersPhone, computersScene } from '../apps/public-web/ui/trackerScenes.ts';

/*
 * The first picture of /tracker/mac-linux/ on a phone: the part of the match table that its still camera
 * sees, with the overlay painted in. One file of about 45 KB replaces a table and eight pieces of 270 KB.
 * Run `npm run render:tracker-phone-scene` after the match table, its overlay pieces or that camera change,
 * then set VERSION in trackerScenes.ts to the value named by tests/tracker-scene-version.test.mjs.
 */

const SCENES = path.resolve('public/main_assets/app/scenes');
/** The largest file of the table. */
const WIDTH = 2880;
const HEIGHT = 1620;
const clamp = (value, max) => Math.round(Math.min(Math.max(value, 0), max));

for (const lang of ['ru', 'en']) {
  const { data, stop } = computersScene(lang);
  const { x, y, zoom } = stop.shot.phone;
  // The frame of a phone is square and the table covers its height (`.ts-world`).
  const side = Math.round(HEIGHT / zoom);
  const shown = data.pieces.filter(piece => piece.board === stop.shot.board && !piece.onlyAt && piece.notAt !== stop.id);
  const overlay = await Promise.all(shown.map(async piece => ({
    input: await sharp(path.join(SCENES, path.basename(new URL(piece.src, 'http://localhost').pathname)))
      .resize(Math.round((piece.w / 100) * WIDTH)).toBuffer(),
    left: Math.round((piece.x / 100) * WIDTH),
    top: Math.round((piece.y / 100) * HEIGHT),
  })));
  const table = await sharp(path.join(SCENES, `${stop.shot.board}-${lang}-${WIDTH}.avif`)).composite(overlay).png().toBuffer();
  const view = sharp(table).extract({ left: clamp(x * WIDTH - side / 2, WIDTH - side), top: clamp(y * HEIGHT - side / 2, HEIGHT - side), width: side, height: side });
  await view.clone().avif({ quality: 55, effort: 6 }).toFile(path.join(SCENES, computersPhone(lang, 'avif')));
  await view.clone().webp({ quality: 76, effort: 6 }).toFile(path.join(SCENES, computersPhone(lang, 'webp')));
}
