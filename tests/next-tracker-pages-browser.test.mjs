import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const SITE = 'https://hearthpulse.net';
/** Every page of the tracker in both languages. */
const PAIRS = ['', 'tracker/battlegrounds/', 'tracker/arena/', 'tracker/mulligan/', 'tracker/mac-linux/'].map(path => [`/${path}`, `/en/${path}`]);
const PAGES = PAIRS.flat();
const isEnglish = path => path.startsWith('/en/');

test('the pages of the tracker name each other as translations and send their language', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true });
  try {
    for (const [ru, en] of PAIRS) {
      for (const path of [ru, en]) {
        const response = await fetch(pilot.origin + path);
        assert.equal(response.status, 200, path);
        const html = await response.text();
        const links = [...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/gi)].map(([, language, href]) => [language, href]);
        assert.deepEqual(Object.fromEntries(links), { ru: SITE + ru, en: SITE + en, 'x-default': SITE + en }, `${path} hreflang`);
        assert.equal(links.length, 3, `${path} names every language once`);
        const [locale, other] = isEnglish(path) ? ['en_US', 'ru_RU'] : ['ru_RU', 'en_US'];
        assert.match(html, new RegExp(`property="og:locale" content="${locale}"`), path);
        assert.match(html, new RegExp(`property="og:locale:alternate" content="${other}"`), path);
        assert.equal(response.headers.get('content-language'), isEnglish(path) ? 'en' : null, path);
        assert.equal(response.headers.get('x-hearthpulse-edge-cache'), 'anonymous', `${path} may be kept at the edge`);
      }
    }
    // The account shares the address of the home page and has no translation.
    const account = await (await fetch(`${pilot.origin}/?login`)).text();
    assert.equal(/<link rel="alternate" hreflang/i.test(account), false, '/?login names no translation');
  } finally {
    await pilot.close();
  }
});

test('the pages of the tracker fit every screen, speak one language and lead only to existing places', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true });
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const inside = new Set();
    for (const path of PAGES) {
      const lang = isEnglish(path) ? 'en' : 'ru';
      for (const width of [320, 390, 768, 1024, 1200, 1320, 1440]) {
        await page.setViewport({ width, height: 900, hasTouch: width < 1024 });
        await page.goto(pilot.origin + path, { waitUntil: 'load' });
        await page.waitForSelector(`#tracker-${lang} h1`, { visible: true });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${path} ${width}px scrolls sideways`);
        assert.ok(await page.$eval('.tl-header > nav:first-child', nav => {
          const edge = nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight) + 12;
          return [...nav.querySelectorAll(':scope > :is(a, button)')].every(node => node.getBoundingClientRect().right <= edge);
        }), `${path} ${width}px keeps the whole bar`);
      }
      await page.waitForFunction(language => document.documentElement.lang === language, {}, lang);
      const state = await page.evaluate(() => ({
        headings: document.querySelectorAll('h1').length,
        lost: [...document.querySelectorAll('.tracker-home a[href^="#"]')].filter(link => !document.querySelector(link.hash)).map(link => link.hash),
        sections: [...document.querySelectorAll('.tl-sections a')].map(link => link.hash.slice(1)),
        bands: [...document.querySelectorAll('.tl > .tl-band[id]')].map(band => band.id),
        inside: [...document.querySelectorAll('.tracker-home a[href], footer a[href]')].map(link => new URL(link.href)).filter(url => url.origin === location.origin).map(url => url.pathname + url.hash),
        // Names of the other language and of companies stay as they are.
        cyrillic: [...document.querySelectorAll('.tracker-home, footer, [href="#main-content"]')].flatMap(node => node.textContent.match(/[А-Яа-яЁё][А-Яа-яЁё ,.-]*/g) ?? []),
      }));
      assert.equal(state.headings, 1, `${path} has one H1`);
      assert.deepEqual(state.lost, [], `${path} menu anchors`);
      assert.deepEqual(state.sections, state.bands, `${path} names its bands in their order`);
      if (lang === 'en') assert.deepEqual([...new Set(state.cyrillic)], ['Русский'], `${path} is in English`);
      state.inside.forEach(target => inside.add(target));
      await page.addScriptTag({ path: AXE });
      const violations = await page.evaluate(async () => (await globalThis.axe.run('.tracker-home', { resultTypes: ['violations'] })).violations
        .filter(({ impact }) => impact === 'critical' || impact === 'serious').map(({ id, nodes }) => `${id}: ${nodes[0].target}`));
      assert.deepEqual(violations, [], `${path} accessibility`);
    }
    // A link to a place on another page of the tracker finds that place.
    const documents = new Map();
    for (const target of inside) {
      const [path, hash] = target.split('#');
      if (!documents.has(path)) {
        const response = await fetch(pilot.origin + path);
        assert.equal(response.status, 200, `${path} is linked from the tracker`);
        documents.set(path, await response.text());
      }
      if (hash) assert.ok(documents.get(path).includes(`id="${hash}"`), `${target} leads to a place that exists`);
    }

    // The language is a link to the same page, not a switch over hidden text.
    await page.goto(`${pilot.origin}/tracker/arena/`, { waitUntil: 'load' });
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('.tl-header__lang')]);
    assert.equal(new URL(page.url()).pathname, '/en/tracker/arena/');
    await page.goBack({ waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.lang === 'ru');

    // On its own page the menu item of the mulligan opens the first question of the film.
    await page.goto(`${pilot.origin}/tracker/mulligan/`, { waitUntil: 'load' });
    await page.click('.tl-header__features');
    await page.waitForSelector('.tl-menu', { visible: true });
    await page.click('.tl-menu a[href="#tracker-scene-mulligan-ru"]');
    await page.waitForSelector('.tf:not([data-playing])[data-shot="1"]');
    // On a phone a tap on the open page itself closes the menu.
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForSelector('.tl-header:not([data-hidden])');
    await page.locator('.tl-header__toggle').click();
    await page.locator('.tl-menu__pages [aria-current="page"]').click();
    await page.waitForSelector('.tl-menu', { hidden: true });
    // The names over the scale stay apart on the narrowest phone, and every grade stands over its own letter.
    await page.setViewport({ width: 320, height: 844 });
    const scale = await page.evaluate(() => {
      const box = node => node.getBoundingClientRect();
      const names = [...document.querySelectorAll('.tg-cards span')].map(box);
      return {
        inside: names.every(name => name.left >= 0 && name.right <= innerWidth),
        apart: names.every((name, index) => names.slice(index + 1).every(other => name.bottom <= other.top + 1 || other.bottom <= name.top + 1)),
        letters: [...document.querySelectorAll('.tg-cards img')].map(image => {
          const centre = box(image).left + box(image).width / 2;
          return [...document.querySelectorAll('.tg-letters li')].find(item => box(item).left <= centre && centre <= box(item).right)?.querySelector('b').textContent;
        }),
      };
    });
    assert.deepEqual(scale, { inside: true, apart: true, letters: ['S', 'D', 'A'] });
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await pilot.close();
  }
});

test('a phone paints a small table first and gets the sharp one for the film', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true });
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    const asked = [];
    page.on('request', request => { if (request.url().includes('/app/scenes/')) asked.push(new URL(request.url()).pathname.split('/').pop()); });
    const open = async (path, viewport) => {
      await page.goto('about:blank');
      asked.length = 0;
      await page.setViewport(viewport);
      await page.goto(pilot.origin + path, { waitUntil: 'load' });
    };
    const phone = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
    await open('/tracker/battlegrounds/', phone);
    assert.equal(asked[0], 'fight-ru-1080.avif', 'the first table is the small file on a phone of any density');
    await page.waitForFunction(() => {
      const image = document.querySelector('.tf-layer [data-board="fight"] img');
      return image.complete && image.currentSrc.includes('/fight-ru-2880.avif');
    });
    assert.equal(await page.$$eval('.tf-layer [data-board]', boards => boards.length), 2, 'the table of the later shots has come');
    // The camera of this page stands still: each width loads its own picture and nothing of the other.
    await open('/tracker/mac-linux/', phone);
    await page.waitForFunction(() => document.querySelector('.tc-phone img').naturalWidth > 0);
    assert.deepEqual([...new Set(asked)].filter(name => /^(match|computers)-/.test(name)), ['computers-ru-phone.avif']);
    await open('/tracker/mac-linux/', { width: 1440, height: 900 });
    await page.waitForFunction(() => document.querySelector('.tc-screen [data-board="match"] img').naturalWidth > 0);
    assert.ok(!asked.some(name => name.startsWith('computers-')), 'a wide screen does not take the picture for phones');
  } finally {
    await browser?.close();
    await pilot.close();
  }
});

test('both languages of the Arena page show the same cards and grades', () => {
  const copy = readFileSync(new URL('../apps/public-web/ui/trackerArenaCopy.ts', import.meta.url), 'utf8');
  const cards = [...copy.matchAll(/id: '([^']+)', name: '[^']+', tier: '([A-Z])', score: (\d+)/g)].map(([, id, tier, score]) => `${id} ${tier} ${score}`);
  assert.equal(cards.length, 6);
  assert.deepEqual(cards.slice(0, 3), cards.slice(3), 'both languages show the same draft');
});
