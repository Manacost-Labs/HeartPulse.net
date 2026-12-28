/*
 * Link previews of the tracker landing: the same dark first screen as the pages,
 * with the game table, the overlay pieces of `trackerScenes.ts` and a short
 * title that survives a 300 px preview. Positions are percentages of the
 * 16:9 table, like on the site.
 */

const SCENES = '/main_assets/app/scenes';
const piece = (name, x, y, w) => `<img class="piece" src="${SCENES}/${name}.webp" alt="" style="left:${x}%;top:${y}%;width:${w}%">`;

/** A table under a still camera: `x` and `y` are the offsets of the frame, `width` is the size of the table. */
const table = (board, { width, x, y }, pieces) => `<div class="world" style="width:${width}px;left:${x}px;top:${y}px">
  <img src="${SCENES}/${board}-1920.webp" alt="">${pieces.join('')}</div>`;

const mulligan = lang => table(`mulligan-${lang}`, { width: 1500, x: 84, y: -76 }, [
  piece('mull-a', 30.52, 19.26, 4.17), piece('mull-d', 48.36, 20.19, 3.91), piece('mull-s', 65.86, 19.26, 4.32),
]);

const fight = lang => table(`fight-${lang}`, { width: 1640, x: -20, y: 0 }, [
  piece('fight-tiers', 19.48, 17.78, 3.28),
  lang === 'ru' ? piece('fight-odds-ru', 41.51, 0.56, 16.98) : piece('fight-odds-en', 41.67, 0.56, 16.67),
]);

/** The mulligan from close; the title covers the first card. */
const grades = lang => table(`mulligan-${lang}`, { width: 2500, x: -640, y: -250 }, [
  piece('mull-a', 30.52, 19.26, 4.17), piece('mull-d', 48.36, 20.19, 3.91), piece('mull-s', 65.86, 19.26, 4.32),
]);

const match = lang => table(`match-${lang}`, { width: 1560, x: -360, y: 0 }, [
  piece(`match-deck-${lang}`, 86.46, 7.04, 13.54), piece(`match-likely-${lang}`, 72.08, 7.04, 13.54),
]);

const GRADES = { B: '#69b3e7', A: '#8fd16a', E: '#ff5a4e' };
const card = (id, lang, tier, score, best) => `<li${best ? ' data-best' : ''}>
  <span class="grade" style="--grade:${GRADES[tier]}"><b>${tier}</b><i>${score}</i></span>
  <img src="/main_assets/app/arena/${id}-${lang}-2026-12-462.webp" alt=""></li>`;
const offer = lang => `<ul class="offer">${card('core-sw-066', lang, 'B', 42)}${card('be-044', lang, 'A', 47, true)}${card('be-169', lang, 'E', 8)}</ul>`;

export const TRACKER = {
  home: {
    ru: { lang: 'ru', title: 'Дек-трекер<br>Hearthstone', subtitle: 'Подсказки прямо над столом', art: mulligan('ru') },
    en: { lang: 'en', title: 'Hearthstone<br>deck tracker', subtitle: 'Hints right over the board', art: mulligan('en') },
  },
  battlegrounds: {
    ru: { lang: 'ru', title: 'Трекер для<br>Полей сражений', subtitle: 'Шансы на победу в каждом бою', art: fight('ru') },
    en: { lang: 'en', title: 'Battlegrounds<br>tracker', subtitle: 'Your odds in every fight', art: fight('en') },
  },
  mulligan: {
    ru: { lang: 'ru', title: 'Муллиган<br>с оценками', subtitle: 'Какую карту оставить, видно сразу', art: grades('ru') },
    en: { lang: 'en', title: 'Mulligan<br>guide', subtitle: 'See at once which card to keep', art: grades('en') },
  },
  computers: {
    ru: { lang: 'ru', title: 'Дек-трекер для<br>Mac и Linux', subtitle: 'Подсказки прямо над игрой', art: match('ru') },
    en: { lang: 'en', title: 'Deck tracker for<br>Mac and Linux', subtitle: 'Hints right over the game', art: match('en') },
  },
  arena: {
    ru: { lang: 'ru', title: 'Трекер<br>для Арены', subtitle: 'Оценка карт прямо на драфте', art: offer('ru'), ground: '#241808' },
    en: { lang: 'en', title: 'Arena<br>tracker', subtitle: 'Card grades right on the draft', art: offer('en'), ground: '#241808' },
  },
};

export function trackerImageHtml({ lang, title, subtitle, art, ground = '#0b111d' }) {
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8">
<style>
  @font-face { font-family: Rubik; font-weight: 600; src: url('/fonts/tracker/rubik-600-2026-12.woff2') format('woff2'); }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: ${ground}; color: #f6f1e7; font: 600 34px/1.2 Rubik, sans-serif; }
  .world { position: absolute; aspect-ratio: 16 / 9; }
  .world > img:first-child { display: block; width: 100%; }
  .piece { position: absolute; }
  .shade { position: absolute; inset: 0; background:
    linear-gradient(90deg, ${ground} 12%, color-mix(in srgb, ${ground} 76%, transparent) 34%, transparent 58%),
    linear-gradient(0deg, ${ground} 4%, color-mix(in srgb, ${ground} 72%, transparent) 26%, transparent 46%); }
  .copy { position: absolute; z-index: 2; left: 64px; bottom: 56px; }
  .brand { position: absolute; left: 64px; top: 48px; display: flex; align-items: center; gap: 16px; font-size: 40px; }
  .brand img { width: 58px; height: 63px; }
  h1 { font: 600 88px/1.04 Rubik, sans-serif; letter-spacing: -0.01em; }
  p { margin-top: 20px; color: #ffcb45; font-size: 38px; }
  .offer { position: absolute; z-index: 1; right: 40px; top: 84px; display: flex; align-items: center; width: 640px; list-style: none; }
  .offer li { position: relative; flex: 1; padding-top: 62px; }
  .offer li > img { display: block; width: 100%; }
  .offer [data-best] { z-index: 1; flex-grow: 1.22; margin: 0 -14px; }
  .grade { position: absolute; z-index: 1; top: 0; left: 50%; display: grid; justify-items: center; transform: translateX(-50%); }
  .grade b { display: grid; place-items: center; width: 92px; height: 92px; border: 7px solid var(--grade); border-radius: 50%; background: #14181f; color: var(--grade); font-size: 50px; }
  .grade i { margin-top: -20px; padding: 2px 18px; border-radius: 20px; background: #0c0f14; font-style: normal; font-size: 32px; }
  [data-best] .grade b { width: 112px; height: 112px; background: var(--grade); color: #0c1a08; font-size: 64px; }
  [data-best] .grade i { background: var(--grade); color: #0c1a08; font-size: 36px; }
</style></head>
<body>${art}<div class="shade"></div>
  <div class="brand"><img src="/hearthpulse-logo.webp" alt="">HearthPulse</div>
  <div class="copy"><h1>${title}</h1><p>${subtitle}</p></div>
</body></html>`;
}
