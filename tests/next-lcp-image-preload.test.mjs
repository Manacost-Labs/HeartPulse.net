import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

const PARCHMENT = '/wallpaper/arena-parchment-v2.webp';
const BANNER = '/wallpaper/profile-hero-hth-1430.avif';
const PHONE_BANNER = '/wallpaper/profile-hero-hth-860.avif';

// React sends a high-priority image preload in the Link response header and may
// repeat it as a <link> in the document; either one makes the browser fetch early.
async function imageHints(origin, path) {
  const response = await fetch(`${origin}${path}`);
  assert.equal(response.status, 200, path);
  const html = await response.text();
  const header = (response.headers.get('link') ?? '').split(/,\s*(?=<)/).filter(Boolean)
    .map(entry => ({ href: entry.match(/^<([^>]+)>/)?.[1], text: entry }));
  const tags = [...html.matchAll(/<link\b[^>]*rel="preload"[^>]*>/g)]
    .map(match => ({ href: match[0].match(/href="([^"]+)"/)?.[1], text: match[0] }));
  return { html, hints: [...header, ...tags].filter(hint => /as="?image/.test(hint.text)) };
}
const hintsFor = (hints, href) => hints.filter(hint => hint.href === href);
const isHigh = hint => /fetchpriority="high"|fetchPriority="high"/.test(hint.text);
const TABLET_UP = /media="\(min-width: 768px\)"/;

let runtime;
before(async () => { runtime = await startPublicCardPilot({ pagesEnabled: true }); });
after(async () => { await runtime?.close(); });

test('image hints fetch each width only the parchment and banner files it paints', async () => {
  // Phones paint the parchment inline from tokens.css, so no page fetches the file below 768px.
  for (const path of ['/faq/', '/articles/', '/terms/']) {
    const { hints } = await imageHints(runtime.origin, path);
    const parchment = hintsFor(hints, PARCHMENT);
    assert.ok(parchment.length >= 1, `${path} preloads the parchment for wider screens`);
    for (const hint of parchment) {
      assert.ok(isHigh(hint), `${path} keeps the wider-screen parchment hint at high priority`);
      assert.match(hint.text, TABLET_UP, `${path} must not fetch the parchment file on phones`);
    }
    assert.ok(hintsFor(hints, '/wallpaper/arena-rail-red.jpg').length >= 1, `${path} preloads red rail texture`);
    assert.ok(hintsFor(hints, '/wallpaper/main-page-rail-border.png').length >= 1, `${path} preloads rail border texture`);
  }
  // The player's own pages are Graphite: a hint for parchment or red rails would be fetched for nothing.
  for (const path of ['/?login', '/connect/', '/me/']) {
    const { hints } = await imageHints(runtime.origin, path);
    for (const href of [PARCHMENT, '/wallpaper/arena-rail-red.jpg', '/wallpaper/main-page-rail-border.png']) {
      assert.equal(hintsFor(hints, href).length, 0, `${path} must not preload ${href}`);
    }
  }
  // The tracker home (`/`) does not paint parchment or red-rail textures; it preloads its own first table.
  {
    const { hints } = await imageHints(runtime.origin, '/');
    assert.equal(hintsFor(hints, PARCHMENT).length, 0, '/ must not preload unused parchment');
    assert.equal(hintsFor(hints, '/wallpaper/arena-rail-red.jpg').length, 0, '/ must not preload unused red rail');
    assert.equal(hintsFor(hints, '/wallpaper/main-page-rail-border.png').length, 0, '/ must not preload unused rail border');
    const hero = hints.filter(hint => hint.text.includes('/main_assets/app/scenes/mulligan-ru-1080.avif'));
    assert.ok(hero.length >= 1, '/ preloads the game table of its first screen');
    assert.ok(hero.every(isHigh), '/ preloads the first table at high priority');
    assert.ok(hero.every(hint => /type="?image\/avif/.test(hint.text)), 'a browser without AVIF must skip the hint');
    assert.ok(hero.some(hint => /imagesrcset=/i.test(hint.text) && /imagesizes=/i.test(hint.text)), '/ hero preload includes responsive imageSrcSet and imageSizes');
  }
  // Pages whose measured LCP is the banner preload the file each width paints.
  for (const path of ['/articles/']) {
    const { hints } = await imageHints(runtime.origin, path);
    for (const [href, media] of [[BANNER, /media="\(min-width: 721px\)"/], [PHONE_BANNER, /media="\(max-width: 720px\)"/]]) {
      const banner = hintsFor(hints, href);
      assert.ok(banner.length >= 1, `${path} preloads ${href}`);
      for (const hint of banner) {
        assert.ok(isHigh(hint), path);
        assert.match(hint.text, media, `${path}: each width fetches one banner file`);
        assert.match(hint.text, /type="image\/avif"/, 'a browser without AVIF must skip the hint');
      }
    }
  }
  // Here a banner hint delayed the phone first paint, sharing bandwidth with the stylesheets.
  for (const path of ['/']) {
    const { hints } = await imageHints(runtime.origin, path);
    assert.equal(hintsFor(hints, BANNER).length + hintsFor(hints, PHONE_BANNER).length, 0, path);
  }
  for (const path of ['/articles/']) {
    const { hints } = await imageHints(runtime.origin, path);
    // The WebP is only the image-set() fallback: preloading it would download both files.
    assert.equal(hintsFor(hints, '/wallpaper/profile-hero-hth.webp').length, 0, path);
  }
});

test('the tracker landing loads only its first table eagerly, in the language of its address', async () => {
  for (const [path, own] of [['/', 'ru'], ['/en/', 'en']]) {
    const { html } = await imageHints(runtime.origin, path);
    const boards = [...html.matchAll(/<img [^>]*src="\/main_assets\/app\/scenes\/(mulligan|match|fight|heroes)-(ru|en)-1920\.webp\?v=\w+"[^>]*>/g)];
    // The film, the scenes below it and the menu show the same four tables.
    assert.deepEqual([...new Set(boards.map(([, board]) => board))].sort(), ['fight', 'heroes', 'match', 'mulligan'], path);
    assert.ok(boards.every(([, , lang]) => lang === own), `${path} shows only its own language`);
    for (const [tag, board] of boards) {
      if (board !== 'mulligan') assert.match(tag, /loading="lazy"/, `${path} ${board}`);
    }
    assert.equal(boards.filter(([tag]) => /loading="eager"/.test(tag)).length, 1, `${path}: only the first table loads at once`);
    const shots = [...html.matchAll(/<img [^>]*src="(\/main_assets\/app\/(?:window\/|scenes\/panel-)[^"]+)"[^>]*>/g)];
    // Eight panels, the program window and the profile on two screens.
    assert.equal(new Set(shots.map(([, file]) => file)).size, 11, path);
    for (const [shot] of shots) assert.match(shot, /loading="lazy"/);
    assert.doesNotMatch(html, /home-latest-article|<iframe/);
  }
});

test('a phone fetches only its own small first table on every tracker page', async () => {
  const PHONE = /media="\(max-width: 767px\)"/;
  const WIDE = /media="\(min-width: 768px\)"/;
  for (const [path, phone, wide] of [
    ['/', 'mulligan-ru-1080', 'mulligan-ru'], ['/en/', 'mulligan-en-1080', 'mulligan-en'],
    ['/tracker/battlegrounds/', 'fight-ru-1080', 'fight-ru'], ['/tracker/mulligan/', 'mulligan-ru-1080', 'mulligan-ru'],
    ['/tracker/mac-linux/', 'computers-ru-phone', 'match-ru'], ['/en/tracker/mac-linux/', 'computers-en-phone', 'match-en'],
  ]) {
    const { html, hints } = await imageHints(runtime.origin, path);
    const tables = hints.filter(hint => hint.text.includes('/app/scenes/'));
    const phones = tables.filter(hint => PHONE.test(hint.text));
    assert.ok(phones.length >= 1, `${path} preloads a table for phones`);
    for (const hint of phones) {
      assert.ok(isHigh(hint) && hint.href.includes(`/${phone}.avif`), `${path}: ${hint.text}`);
      assert.doesNotMatch(hint.text, /imagesrcset/i, `${path}: a phone has one file, whatever its density`);
    }
    for (const hint of tables.filter(item => !phones.includes(item))) {
      assert.match(hint.text, WIDE, `${path}: the large table is for wide screens`);
      assert.ok(hint.text.includes(`/${wide}-2`) || hint.text.includes(`/${wide}-1920.avif`), `${path}: ${hint.text}`);
    }
    // The film shows the title over one table: what the later shots need is not in the page yet.
    const film = html.match(/<div class="ts-stage tf-stage">.*?<div class="tf-words">/s)?.[0];
    if (!film) { assert.equal(path.endsWith('/mac-linux/'), true, path); continue; }
    assert.equal((film.match(/data-board=/g) ?? []).length, 1, `${path}: one table until the page has loaded`);
    assert.ok(!/data-piece="[^"]+"[^>]*data-shown="false"/.test(film), `${path}: no hidden overlay pieces`);
    // An asynchronous decode painted the table black while the sharp file replaced the small one.
    assert.match(film, /<img [^>]*-1920\.webp[^>]*decoding="sync"/, `${path}: the swap of the files must not flash`);
    assert.match(film, /<source media="\(max-width: 767px\)" type="image\/avif" srcSet="[^"]+-1080\.avif/i, path);
  }
});
