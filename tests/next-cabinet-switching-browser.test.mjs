import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

// «Instant switching» of docs/specs/player-stats-pages.md in a real browser: moves inside `/me/` ask Next for
// nothing, and another session never sees the answers the tab kept.
const heading = (page, text) => page.waitForFunction(expected => document.querySelector('main h1')?.textContent === expected
  && !document.querySelector('main [aria-busy="true"]'), { timeout: 15_000 }, text);
/** Stops the first matching request until `release`; the rest pass. Needs request interception. */
function hold(page, matches) {
  let caught;
  const asked = new Promise(resolve => { caught = resolve; });
  const held = { matches, caught, asked, release: async () => (await asked).continue() };
  page.held = [...(page.held ?? []), held];
  return held;
}
const open = (page, label) => page.evaluate(name => {
  [...document.querySelectorAll('.player-cabinet-nav a')].find(link => link.textContent === name).click();
}, label);

test('the statistics section switches in place and forgets an ended session', { timeout: 90_000 }, async () => {
  const runtime = await startPublicCardPilot({ pagesEnabled: true, galleryEnabled: true, backendEnv: { PLAYER_STATS_ENABLED: '1' } });
  let browser;
  try {
    const file = runtime.backend.database.prepare('PRAGMA database_list').get().file;
    execFileSync('npx', ['tsx', 'scripts/dev-seed-player-games.ts', '--dev-database', '--user', 'card-reader'],
      { env: { ...process.env, NODE_ENV: 'development', ECOSYSTEM_DB_FILE: file } });
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome',
      headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    const [name, value] = runtime.cookie.split('=');
    const tag = createHash('sha256').update(`hearthpulse-viewer-session:${decodeURIComponent(value)}`).digest('base64url').slice(0, 22);
    await page.setCookie({ name, value, url: runtime.origin }, { name: 'hp_viewer', value: tag, url: runtime.origin });
    await page.goto(`${runtime.origin}/me/?period=30`, { waitUntil: 'domcontentloaded' });
    await heading(page, 'Моя статистика');

    const pages = [];
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      const held = page.held?.find(item => item.matches(url));
      if (held) page.held = page.held.filter(item => item !== held);
      if (held) held.caught(request);
      else void request.continue();
      if (url.pathname.startsWith('/me/')) pages.push(url.href);
    });
    await open(page, 'Стандарт');
    await heading(page, 'Стандарт');
    assert.equal(await page.evaluate(() => `${location.pathname}${location.search}`), '/me/standard/?period=30');
    assert.equal(await page.title(), 'Стандарт — Моя статистика — HearthPulse');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');
    await open(page, 'Арена');
    await heading(page, 'Арена');
    await page.goBack();
    await heading(page, 'Стандарт');
    assert.deepEqual(pages, [], 'a move inside the section asks Next for nothing');

    // The session ends in another tab, or on the server while this browser still has its tag:
    // the next click here must not show what this tab kept. A request on its way may notice it before the click.
    for (const ended of [cookie => cookie.name === name, () => true]) {
      await page.deleteCookie(...(await page.cookies()).filter(ended));
      await page.evaluate(() => [...document.querySelectorAll('main button')].find(button => button.textContent === '90 дней')?.click());
      await page.waitForFunction(() => document.querySelector('main h1')?.textContent === 'Войдите, чтобы увидеть свою статистику');
      assert.equal(await page.evaluate(() => document.querySelector('main').textContent.includes('Мои колоды')), false);

      await page.setCookie({ name, value, url: runtime.origin }, { name: 'hp_viewer', value: tag, url: runtime.origin });
      await page.goto(`${runtime.origin}/me/standard/`, { waitUntil: 'domcontentloaded' });
      await heading(page, 'Стандарт');
    }
    const numbers = () => page.evaluate(() => document.querySelector('main')?.textContent.includes('Мои колоды'));
    const period = label => page.evaluate(text => [...document.querySelectorAll('main button')].find(button => button.textContent === text).click(), label);
    // The server names the session anew on the next check, so the tab goes from one tag to another.
    const dropTag = () => page.evaluate(() => { document.cookie = 'hp_viewer=; Max-Age=0; path=/'; });
    assert.equal(await numbers(), true);

    // The same account under another session tag, its session check on hold: the old numbers are gone until the server confirms the account.
    const session = hold(page, url => url.pathname === '/api/auth/me');
    await dropTag();
    await period('7 дней');
    await session.asked;
    await page.waitForFunction(() => document.querySelector('.player-cabinet-body')?.getAttribute('aria-busy') === 'true');
    assert.equal(await numbers(), false, 'nothing of the previous session while the new one is checked');
    await session.release();
    await heading(page, 'Стандарт');
    await page.waitForFunction(() => document.querySelector('main').textContent.includes('Мои колоды'));

    // The tag changes while a statistics answer is on its way: that answer is refused, and the section still ends with numbers.
    const answer = hold(page, url => url.pathname === '/api/account/game-stats' && url.searchParams.get('mode') === 'wild'
      && url.searchParams.get('period') === 'season');
    await page.goto(`${runtime.origin}/me/wild/?period=season`, { waitUntil: 'domcontentloaded' });
    await answer.asked;
    await dropTag();
    await answer.release();
    await page.waitForFunction(() => document.querySelector('main h1')?.textContent === 'Вольный'
      && !document.querySelector('main [aria-busy="true"]') && /Мои колоды|игр нет/.test(document.querySelector('main').textContent), { timeout: 15_000 });
  } finally {
    if (browser) await browser.close();
    await runtime.close();
  }
});
