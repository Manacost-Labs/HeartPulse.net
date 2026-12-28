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
    page.on('request', request => {
      const url = new URL(request.url());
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

    // The session ends in another tab; the next click here must not show what this tab kept.
    await page.deleteCookie(...await page.cookies());
    await page.evaluate(() => [...document.querySelectorAll('main button')].find(button => button.textContent === '90 дней').click());
    await page.waitForFunction(() => document.querySelector('main')?.textContent.includes('Войдите, чтобы увидеть свою статистику'));
    assert.equal(await page.evaluate(() => document.querySelector('main').textContent.includes('Мои колоды')), false);

    await page.setCookie({ name, value, url: runtime.origin }, { name: 'hp_viewer', value: tag, url: runtime.origin });
    await page.goto(`${runtime.origin}/me/standard/`, { waitUntil: 'domcontentloaded' });
    await heading(page, 'Стандарт');
    // The same account under another tag: the section hides, checks the session and recovers.
    await page.evaluate(() => { document.cookie = 'hp_viewer=; Max-Age=0; path=/'; });
    await page.evaluate(() => [...document.querySelectorAll('main button')].find(button => button.textContent === '7 дней').click());
    await heading(page, 'Стандарт');
  } finally {
    if (browser) await browser.close();
    await runtime.close();
  }
});
