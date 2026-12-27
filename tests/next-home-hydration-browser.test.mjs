import assert from 'node:assert/strict';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

test('tracker hydrates without statistics, switches screens with lightbox, themes drawer in Graphite and opens account', async () => {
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
      assert.match(await response.text(), /Январь 2027/);
      await page.waitForSelector('.app-landing__copy--ru h1', { visible: true });
      assert.equal(await page.$('.global-search__input'), null);
      await page.waitForSelector('.app-landing__copy--ru img[src$="graphite-standard-v2.webp"]', { visible: true, timeout: 3500 });
      await page.click('#tracker-tab-ru-battlegrounds');
      await page.waitForFunction(() => document.querySelector(".app-landing__copy--ru img[src$='graphite-battlegrounds-v2.webp']")?.naturalWidth === 1260);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await page.$('a:is([href^="/standard/"],[href^="/gallery"],[href^="/cosmetics"],[href^="/leaderboards"],[href^="/streamers"])'), null);
      await page.click('label[for="app-landing-en"]');
      await page.waitForSelector('.app-landing__copy--en', { visible: true });
      await page.click('label[for="app-landing-ru"]');
      assert.ok(await page.$('.app-landing a[href="https://hs-manacost.ru/meta/"]'));
    }
    // Verify in-page Graphite lightbox opens and closes via Escape.
    await page.setViewport({ width: 1440, height: 900 });
    await page.click('.app-landing__copy--ru .tracker-window__zoom');
    await page.waitForSelector('.app-landing__copy--ru dialog.tracker-lightbox[open]', { visible: true });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.app-landing__copy--ru dialog.tracker-lightbox[open]'));
    // Verify mobile drawer uses Graphite surface instead of red leather parchment.
    await page.setViewport({ width: 390, height: 844, hasTouch: true });
    await page.click('.arena-mobile-nav-toggle');
    await page.waitForSelector('.arena-mobile-menu', { visible: true });
    const drawerBg = await page.$eval('.arena-mobile-menu', el => getComputedStyle(el).backgroundImage);
    assert.equal(drawerBg, 'none', 'landing mobile drawer must not render red leather texture');
    await page.keyboard.press('Escape');
    await page.setViewport({ width: 1440, height: 900 });
    await page.click('.app-landing__copy--ru .tracker-profile');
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
