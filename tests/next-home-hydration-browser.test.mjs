import assert from 'node:assert/strict';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

const RU = '.app-landing__copy--ru';
const MATCH = `${RU} .tl-band--match`;
const BATTLEGROUNDS = `${RU} .tl-band--battlegrounds`;
const stop = (band, number) => `${band} .ts-stops li:nth-child(${number}) button`;

test('tracker landing hydrates without statistics, moves over its game scenes and opens the account', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true, galleryEnabled: true });
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const width of [320, 390, 600, 768, 1024, 1440]) {
      await page.setViewport({ width, height: 900, hasTouch: width < 1024 });
      const response = await page.goto(pilot.origin, { waitUntil: 'domcontentloaded' });
      assert.match(await response.text(), /январе 2027 года/);
      await page.waitForSelector(`${RU} h1`, { visible: true });
      assert.equal(await page.$('.global-search__input'), null);
      await page.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0, {}, `${RU} .ts--hero .ts-board img`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px has no sideways scroll`);
      // The camera never shows anything past the edge of the table, wherever it looks.
      const gaps = await page.evaluate(() => [...document.querySelectorAll('.app-landing__copy--ru .ts-stage')].map(stage => {
        const frame = stage.getBoundingClientRect(); const world = stage.querySelector('.ts-world').getBoundingClientRect();
        return Math.max(world.left - frame.left, frame.right - world.right, world.top - frame.top, frame.bottom - world.bottom);
      }));
      assert.equal(gaps.length, 3);
      assert.ok(gaps.every(gap => gap < 1.5), `${width}px: table covers its frame (${gaps})`);
      assert.equal(await page.$('a:is([href^="/standard/"],[href^="/gallery"],[href^="/cosmetics"],[href^="/leaderboards"],[href^="/streamers"])'), null);
      await page.click('label[for="app-landing-en"]');
      await page.waitForSelector('.app-landing__copy--en', { visible: true });
      await page.click('label[for="app-landing-ru"]');
      assert.ok(await page.$('.app-landing a[href="https://hs-manacost.ru/meta/"]'));
    }

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(pilot.origin, { waitUntil: 'load' });
    // The overlay of the first screen can be switched off and on.
    const medal = `${RU} [data-piece="card-1"]`;
    await page.click(`${RU} .ts-switch`);
    await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).visibility === 'hidden', {}, medal);
    await page.click(`${RU} .ts-switch`);
    await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).visibility === 'visible', {}, medal);

    // A scene starts its own tour when most of it is in view, not at its edge; any press takes the camera over.
    const peek = share => page.$eval(`${MATCH} .ts-stage`, (stage, part) => {
      const box = stage.getBoundingClientRect();
      scrollBy(0, box.top - innerHeight + box.height * part);
    }, share);
    await peek(0.3);
    await page.evaluate(() => new Promise(resolve => { setTimeout(resolve, 400); }));
    assert.equal(await page.$eval(`${MATCH} .ts`, scene => scene.dataset.entrance), 'waiting');
    assert.equal(await page.$(`${MATCH} .ts[data-touring]`), null);
    await page.$eval(`${MATCH} .ts-stage`, element => element.scrollIntoView({ block: 'center' }));
    await page.waitForSelector(`${MATCH} .ts[data-touring]`);
    await page.waitForSelector(`${MATCH} .ts-stops li:first-child[data-active]`);
    // Pressing the stop the tour is on keeps it, instead of closing it under the reader's finger.
    await page.click(stop(MATCH, 1));
    await page.waitForSelector(`${MATCH} .ts:not([data-touring]) .ts-stops li:first-child[data-active]`);
    await page.click(stop(MATCH, 2));
    await page.waitForSelector(`${MATCH} .ts:not([data-touring]) .ts-stops li:nth-child(2)[data-active]`);
    assert.equal(await page.$eval(stop(MATCH, 2), button => button.getAttribute('aria-pressed')), 'true');
    await page.click(stop(MATCH, 2));
    await page.waitForFunction(selector => !document.querySelector(selector), {}, `${MATCH} li[data-active]`);

    // The hero pick has its own table; the enemy warband opens only at its stop.
    const shown = piece => page.$eval(`${BATTLEGROUNDS} [data-piece="${piece}"]`, element => element.dataset.shown);
    await page.$eval(`${BATTLEGROUNDS} .ts-stage`, element => element.scrollIntoView({ block: 'center' }));
    await page.click(stop(BATTLEGROUNDS, 1));
    await page.waitForSelector(`${BATTLEGROUNDS} [data-piece="hero-1"][data-shown="true"]`);
    assert.equal(await shown('odds'), 'false');
    await page.click(stop(BATTLEGROUNDS, 3));
    await page.waitForSelector(`${BATTLEGROUNDS} [data-piece="table"][data-shown="true"]`);
    assert.deepEqual([await shown('odds'), await shown('hero-1')], ['true', 'false']);

    // The 3D player loads only on a press, with the made-up fight that the site itself serves.
    assert.equal(await page.$('.tl-replay iframe'), null);
    const demo = await fetch(`${pilot.origin}/main_assets/app/scenes/demo-fight.txt`);
    assert.equal(demo.status, 200);
    // Production answers 404 to file types it does not know, such as .hpr.
    assert.match(demo.headers.get('content-type') ?? '', /^text\/plain/);
    assert.doesNotMatch(await demo.text(), /battletag/i);
    await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = () => ({ getExtension: () => null }); });
    await page.focus(`${RU} .tl-replay__poster`);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${RU} .tl-replay iframe`);
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'IFRAME');
    assert.equal(await page.$eval(`${RU} .tl-replay iframe`, frame => new URL(frame.src).searchParams.get('src')), '/main_assets/app/scenes/demo-fight.txt');
    await page.evaluate(() => {
      const frame = document.querySelector('.app-landing__copy--ru .tl-replay iframe');
      dispatchEvent(new MessageEvent('message', { origin: location.origin, source: frame.contentWindow, data: { type: 'hearthpulse-replay:state', state: 'error', error: 'no-webgl' } }));
    });
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.length > 0, {}, `${RU} .tl-replay__status`);
    assert.equal(await page.$(`${RU} .tl-replay iframe`), null, 'a player that cannot start gives the picture back');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'tl-replay__status');

    // Reduced motion: no tour, no hidden overlay, no transitions.
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(pilot.origin, { waitUntil: 'load' });
    await page.$eval(`${MATCH} .ts-stage`, element => element.scrollIntoView({ block: 'center' }));
    const still = await page.$eval(`${MATCH} .ts`, scene => ({
      entrance: scene.dataset.entrance, touring: scene.dataset.touring ?? null,
      moves: parseFloat(getComputedStyle(scene.querySelector('.ts-world')).transitionDuration) > 0.01,
      deck: getComputedStyle(scene.querySelector('[data-piece="deck"]')).visibility,
    }));
    assert.deepEqual(still, { entrance: 'still', touring: null, moves: false, deck: 'visible' });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

    // The phone drawer keeps the dark shell instead of red leather.
    await page.setViewport({ width: 390, height: 844, hasTouch: true });
    await page.evaluate(() => scrollTo(0, 0));
    await page.click('.arena-mobile-nav-toggle');
    await page.waitForSelector('.arena-mobile-menu', { visible: true });
    const drawerBg = await page.$eval('.arena-mobile-menu', el => getComputedStyle(el).backgroundImage);
    assert.equal(drawerBg, 'none', 'landing mobile drawer must not render red leather texture');
    await page.keyboard.press('Escape');
    await page.setViewport({ width: 1440, height: 900 });
    await page.click(`${RU} .tracker-profile`);
    await page.waitForFunction(() => location.search === '?login');
    await page.waitForSelector('input[type=email]');
    await page.waitForSelector('.global-search__input');
    assert.deepEqual(errors, []);
    for (const path of ['/gallery/', '/standard/deck-builder/']) {
      const response = await fetch(pilot.origin + path, { redirect: 'manual' });
      assert.equal(response.status, 200, path);
    }
  } finally {
    await browser?.close();
    await pilot.close();
  }
});

test('every scene and every text is readable without JavaScript', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true });
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(pilot.origin, { waitUntil: 'load' });
    const texts = await page.$$eval(`${RU} .ts-stops p`, nodes => nodes.map(node => getComputedStyle(node).visibility));
    assert.deepEqual(texts, Array(7).fill('visible'));
    assert.equal(await page.$eval(`${MATCH} [data-piece="deck"]`, node => getComputedStyle(node).visibility), 'visible');
    await page.click('label[for="app-landing-en"]');
    assert.equal(await page.$eval('.app-landing__copy--en', node => getComputedStyle(node).display), 'block');
  } finally {
    await browser?.close();
    await pilot.close();
  }
});
