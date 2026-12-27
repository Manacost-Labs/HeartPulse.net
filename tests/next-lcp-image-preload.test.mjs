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
  for (const path of ['/faq/', '/articles/', '/terms/', '/?login']) {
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
  // Graphite home (`/`) does not paint parchment or red-rail textures; it preloads its own hero shot.
  {
    const { hints } = await imageHints(runtime.origin, '/');
    assert.equal(hintsFor(hints, PARCHMENT).length, 0, '/ must not preload unused parchment');
    assert.equal(hintsFor(hints, '/wallpaper/arena-rail-red.jpg').length, 0, '/ must not preload unused red rail');
    assert.equal(hintsFor(hints, '/wallpaper/main-page-rail-border.png').length, 0, '/ must not preload unused rail border');
    const hero = hints.filter(hint => hint.text.includes('/main_assets/app/graphite-standard-v2-800.webp'));
    assert.ok(hero.length >= 1, '/ preloads its responsive Graphite hero screenshot');
    assert.ok(hero.every(isHigh), '/ preloads the Graphite hero screenshot at high priority');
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

test('the tracker preview loads its first screenshot eagerly and defers the others', async () => {
  const { html } = await imageHints(runtime.origin, '/');
  const shots = [...html.matchAll(/<img [^>]*src="\/main_assets\/app\/[^"]+"[^>]*>/g)].map(match => match[0]);
  assert.ok(shots.length >= 3);
  assert.match(shots[0], /loading="eager"/);
  assert.match(shots[1], /loading="lazy"/);
  assert.doesNotMatch(html, /home-latest-article/);
});
