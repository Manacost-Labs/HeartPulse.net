import assert from 'node:assert/strict';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

const RU = '#tracker-ru';
const MATCH = `${RU} .tl-band--match`;
const BATTLEGROUNDS = `${RU} .tl-band--battlegrounds`;
const HEADER = '#tracker-ru .tl-header';
const MENU = '#tracker-menu-ru';
const stop = (band, number) => `${band} .ts-stops li:nth-child(${number}) button`;

test('tracker landing hydrates without statistics, moves over its game scenes, shows the program and opens the account', async () => {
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
      const gaps = await page.evaluate(() => [...document.querySelectorAll('#tracker-ru .ts-stage')].map(stage => {
        const frame = stage.getBoundingClientRect(); const world = stage.querySelector('.ts-world').getBoundingClientRect();
        return Math.max(world.left - frame.left, frame.right - world.right, world.top - frame.top, frame.bottom - world.bottom);
      }));
      assert.equal(gaps.length, 3);
      assert.ok(gaps.every(gap => gap < 1.5), `${width}px: table covers its frame (${gaps})`);
      assert.equal(await page.$('a:is([href^="/standard/"],[href^="/gallery"],[href^="/cosmetics"],[href^="/leaderboards"],[href^="/streamers"])'), null);
      assert.ok(await page.$(`${RU} a[href="https://hs-manacost.ru/meta/"]`));
    }

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(pilot.origin, { waitUntil: 'load' });
    // The film of the first screen starts by itself, asks a question and lets the overlay answer it.
    const film = `${RU} .tf`;
    const question = number => `${film} .tf-controls li:nth-child(${number}) button`;
    const medal = `${film} [data-piece="card-1"]`;
    await page.waitForSelector(`${film}[data-playing][data-shot="1"]`);
    await page.waitForSelector(`${film} .tf-questions > [data-shown="true"] .tf-answer[data-shown="true"]`);
    assert.equal(await page.$eval(`${film} .tf-title`, title => title.dataset.shown), 'false');
    // Any press stops it on the chosen question; the odds stand on the table of that question.
    await page.click(question(6));
    await page.waitForSelector(`${film}:not([data-playing])[data-shot="6"]`);
    await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).visibility === 'visible', {},
      `${film} [data-scene="battlegrounds"][data-shown="true"] [data-piece="odds"]`);
    // A second press on it gives the title back.
    await page.click(question(6));
    await page.waitForSelector(`${film}[data-shot="0"] .tf-title[data-shown="true"]`);
    // The deck list ends at the edge of the table: the closest push of the camera must not cut its numbers off.
    await page.click(question(2));
    const deck = `${film} [data-scene="match"][data-shown="true"] [data-piece="deck"]`;
    await page.waitForFunction(selector => {
      const piece = document.querySelector(selector);
      return piece && getComputedStyle(piece).opacity === '1' && piece.closest('.ts-world').getAnimations().length === 0;
    }, {}, deck);
    const cut = await page.$eval(deck, piece => {
      const layer = piece.closest('.tf-layer');
      const push = layer.getAnimations().find(animation => animation.animationName === 'tf-push');
      push.currentTime = push.effect.getTiming().duration;
      return { scale: new DOMMatrix(getComputedStyle(layer).transform).a, out: piece.getBoundingClientRect().right - layer.parentElement.getBoundingClientRect().right };
    });
    assert.ok(cut.scale > 1.05 && cut.out < 1.5, `the deck list stays inside the frame (${JSON.stringify(cut)})`);
    // The overlay can be switched off and on.
    await page.click(question(1));
    await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).visibility === 'visible', {}, medal);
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

    // The hero pick has its own table; the enemy warband opens only at its stop, over the place of the odds.
    const shown = piece => page.$eval(`${BATTLEGROUNDS} [data-piece="${piece}"]`, element => element.dataset.shown);
    await page.$eval(`${BATTLEGROUNDS} .ts-stage`, element => element.scrollIntoView({ block: 'center' }));
    await page.click(stop(BATTLEGROUNDS, 1));
    await page.waitForSelector(`${BATTLEGROUNDS} [data-piece="hero-1"][data-shown="true"]`);
    assert.equal(await shown('odds'), 'false');
    await page.click(stop(BATTLEGROUNDS, 3));
    await page.waitForSelector(`${BATTLEGROUNDS} [data-piece="table"][data-shown="true"]`);
    assert.deepEqual([await shown('odds'), await shown('hero-1')], ['false', 'false']);
    await page.click(stop(BATTLEGROUNDS, 2));
    await page.waitForSelector(`${BATTLEGROUNDS} [data-piece="odds"][data-shown="true"]`);

    // The window of the program loads a page only when somebody asks for it; the picture opens in full size.
    const pages = `${RU} .tl-window__pages li`;
    assert.equal((await page.$$(`${RU} .tl-window__stage picture`)).length, 1);
    await page.$eval(`${pages}:nth-child(3) button`, button => button.scrollIntoView({ block: 'center' }));
    await page.click(`${pages}:nth-child(3) button`);
    await page.waitForSelector(`${pages}:nth-child(3)[data-active]`);
    await page.waitForFunction(selector => {
      const image = document.querySelector(selector);
      return image?.complete && image.naturalWidth > 0 && image.currentSrc.includes('/arena-ru-');
    }, {}, `${RU} .tl-window__stage picture[data-shown="true"] img`);
    assert.equal((await page.$$(`${RU} .tl-window__stage picture[data-shown="true"]`)).length, 1);
    const full = await page.$eval(`${RU} .tl-window__stage`, link => link.href);
    assert.match(full, /\/main_assets\/app\/window\/arena-ru-2520\.avif$/);
    assert.equal((await fetch(full)).status, 200);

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
      const frame = document.querySelector('#tracker-ru .tl-replay iframe');
      dispatchEvent(new MessageEvent('message', { origin: location.origin, source: frame.contentWindow, data: { type: 'hearthpulse-replay:state', state: 'error', error: 'no-webgl' } }));
    });
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.length > 0, {}, `${RU} .tl-replay__status`);
    assert.equal(await page.$(`${RU} .tl-replay iframe`), null, 'a player that cannot start gives the picture back');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'tl-replay__status');

    // Reduced motion: no tour, no hidden overlay, no transitions.
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(pilot.origin, { waitUntil: 'load' });
    // The other tables appear in the very step that would have started the film.
    await page.waitForSelector(`${RU} .tf-layer:nth-child(2)`);
    assert.deepEqual(await page.$eval(`${RU} .tf`, film => [film.dataset.shot, film.dataset.playing ?? null]), ['0', null]);
    await page.$eval(`${MATCH} .ts-stage`, element => element.scrollIntoView({ block: 'center' }));
    const still = await page.$eval(`${MATCH} .ts`, scene => ({
      entrance: scene.dataset.entrance, touring: scene.dataset.touring ?? null,
      moves: parseFloat(getComputedStyle(scene.querySelector('.ts-world')).transitionDuration) > 0.01,
      deck: getComputedStyle(scene.querySelector('[data-piece="deck"]')).visibility,
    }));
    assert.deepEqual(still, { entrance: 'still', touring: null, moves: false, deck: 'visible' });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

    // The landing has a bar of its own: the menu shows the table a feature lives on and leads the camera to it.
    await page.goto(pilot.origin, { waitUntil: 'load' });
    assert.deepEqual(await page.$$eval('.arena-sidebar, .arena-mobile-topbar', nodes => nodes.map(node => node.checkVisibility())), [false, false]);
    await page.click(`${HEADER}__features`);
    await page.waitForSelector(MENU, { visible: true });
    const names = await page.$$eval(`${MENU} a[href="#tracker-scene-battlegrounds-ru"]`, links => links.map(link => link.textContent));
    assert.deepEqual(names, ['Выбор героя', 'Шансы на бой', 'Стол соперника', 'Лобби']);
    const warband = `${MENU} .tl-menu__group:nth-child(2) li:nth-child(3) a`;
    await page.hover(warband);
    await page.waitForSelector(`${MENU} .tl-menu__layer[data-shown="true"] [data-piece="table"][data-shown="true"]`);
    await page.click(warband);
    await page.waitForSelector(MENU, { hidden: true });
    await page.waitForSelector(`${BATTLEGROUNDS} .ts-stops li:nth-child(3)[data-active]`);
    await page.waitForFunction(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return box.top < innerHeight && box.bottom > 0;
    }, {}, `${BATTLEGROUNDS} .ts-stage`);
    // The bar slides in; a click before it stops would miss it.
    const settled = bar => page.waitForFunction(selector => {
      const header = document.querySelector(selector);
      return header.getBoundingClientRect().top >= 0 && header.getAnimations().length === 0;
    }, {}, bar);
    const settledAt = (bar, top) => page.waitForFunction((selector, place) => Math.abs(document.querySelector(selector).getBoundingClientRect().top - place) < 1, {}, bar, top);
    // The mulligan has a page of its own.
    assert.equal(await page.$eval(`${MENU} .tl-menu__group:nth-child(1) li:nth-child(1) a`, link => link.getAttribute('href')), '/tracker/mulligan/');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForSelector(`${HEADER}:not([data-hidden])`);
    await settled(HEADER);
    // The bar leaves while the reader goes down and comes back on the way up.
    // Each step waits for its own scroll event, or two steps would arrive as one.
    const scrollStep = top => page.evaluate(step => new Promise(resolve => {
      addEventListener('scroll', () => resolve(), { once: true });
      scrollBy({ top: step, behavior: 'instant' });
    }), top);
    await scrollStep(600);
    await page.waitForSelector(`${HEADER}[data-hidden]`);
    await scrollStep(-200);
    await page.waitForSelector(`${HEADER}:not([data-hidden])`);

    // The row of sections appears after the first screen, names the one being read and stays when the bar leaves.
    const sections = `${RU} .tl-sections`;
    const reading = name => page.waitForFunction((row, label) => document.querySelector(`${row} [aria-current]`)?.textContent === label, {}, sections, name);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForSelector(sections, { hidden: true });
    await page.$eval(`${RU} .tl-band--replay`, band => band.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await reading('Повторы');
    await page.waitForSelector(`${HEADER}[data-hidden]`);
    await settledAt(`${HEADER}`, -68);
    await page.click(`${sections} a[href="#tracker-platforms-ru"]`);
    await reading('Системы');
    const jump = await page.$eval(`${RU} .tl-band--platforms h2`, (title, row) => {
      const bar = document.querySelector(row).getBoundingClientRect();
      const box = title.getBoundingClientRect();
      return { row: Math.round(bar.top), clear: box.top >= bar.bottom, near: box.top < innerHeight / 2 };
    }, sections);
    assert.deepEqual(jump, { row: 0, clear: true, near: true });
    // The last screen has no link of its own, and the row stays there.
    await page.$eval(`${RU} .tl-band--final`, band => band.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForFunction(row => !document.querySelector(`${row} [aria-current]`), {}, sections);
    assert.ok(await page.$eval(sections, row => row.checkVisibility({ visibilityProperty: true })));
    // Its links are the bands of the page, in their order.
    assert.deepEqual(await page.$$eval(`${sections} a`, links => links.map(link => link.hash.slice(1))),
      await page.$$eval(`${RU} > .tl-band[id]`, bands => bands.map(band => band.id)));

    // Every link of the menus leads to a place on the page.
    assert.deepEqual(await page.$$eval('.tl-header a[href^="#"]', links => links.filter(link => !document.querySelector(link.hash)).map(link => link.hash)), []);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.click(`${RU} .tracker-profile`);
    await page.waitForFunction(() => location.search === '?login=register');
    await page.waitForSelector('.login-mode-tabs button:nth-child(2)[aria-pressed="true"]');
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
    const pages = await page.$$eval(`${RU} .tl-window__pages p`, nodes => nodes.map(node => node.checkVisibility() && node.getBoundingClientRect().height > 0));
    assert.deepEqual(pages, Array(6).fill(true));
    assert.equal(await page.$eval(`${MATCH} [data-piece="deck"]`, node => getComputedStyle(node).visibility), 'visible');
    assert.ok(await page.$eval(`${RU} h1`, node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
    assert.equal(await page.$eval(`${RU} .tf [data-piece="card-1"]`, node => getComputedStyle(node).visibility), 'visible');
    // The menu is a native popover and opens without scripts too.
    await page.click(`${HEADER}__toggle`);
    await page.waitForSelector(MENU, { visible: true });
    await page.keyboard.press('Escape');
    await page.waitForSelector(MENU, { hidden: true });
  } finally {
    await browser?.close();
    await pilot.close();
  }
});

test('a browser without popovers opens the menu too, and a remembered reader sees their own profile', async () => {
  const pilot = await startPublicCardPilot({ pagesEnabled: true });
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluateOnNewDocument(() => {
      for (const name of ['showPopover', 'hidePopover', 'togglePopover', 'popover']) delete HTMLElement.prototype[name];
      // Without support the attributes mean nothing to the browser either.
      new MutationObserver(() => {
        for (const name of ['popover', 'popovertarget']) document.querySelectorAll(`.tl-header [${name}]`).forEach(node => node.removeAttribute(name));
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(pilot.origin, { waitUntil: 'load' });
    const covered = () => page.$eval(`${RU} .tracker-profile`, link => {
      const box = link.getBoundingClientRect();
      return !link.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    });
    assert.equal(await covered(), false, 'a closed menu does not lie over the page');
    await page.click(`${HEADER}__toggle`);
    await page.waitForSelector(`${MENU}[data-open]`, { visible: true });
    await page.keyboard.press('Escape');
    await page.waitForSelector(MENU, { hidden: true });
    // Below the first screen the row of sections gives its place to this menu.
    await page.$eval(`${RU} .tl-band--replay`, band => band.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForSelector(`${RU} .tl-sections`, { visible: true });
    await page.evaluate(() => scrollBy({ top: -100, behavior: 'instant' }));
    await page.locator(`${HEADER}__toggle`).click();
    await page.waitForSelector(`${MENU}[data-open]`, { visible: true });
    await page.waitForSelector(`${RU} .tl-sections`, { hidden: true });
    await page.keyboard.press('Escape');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));

    const label = () => page.$eval(`${RU} .tracker-profile`, link => link.innerText);
    assert.equal(await label(), 'Создать профиль');
    await page.evaluate(() => { document.documentElement.dataset.hpViewer = 'remembered'; });
    assert.equal(await label(), 'Мой профиль');
  } finally {
    await browser?.close();
    await pilot.close();
  }
});
