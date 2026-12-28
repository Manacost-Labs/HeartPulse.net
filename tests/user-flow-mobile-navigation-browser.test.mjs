import assert from 'node:assert/strict';
import test from 'node:test';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';
import {
  ariaState, clickByRole, findByRole, launchUserBrowser, role, waitForFocus, waitForRoleGone,
} from './helpers/browserUserView.mjs';

const LANDING = 'Главное меню';
const MENU = 'Мобильная навигация';
const inMenu = (name, accessibleName) => `${role('navigation', MENU)} ${role(name, accessibleName)}`;

test('on a 390 px phone a guest opens the menu, keeps focus inside it, closes it and moves between sections', { timeout: 180_000 }, async () => {
  const runtime = await startPublicCardPilot({ pagesEnabled: true });
  let browser;
  try {
    browser = await launchUserBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${runtime.origin}/`, { waitUntil: 'domcontentloaded' });
    await findByRole(page, 'heading', 'Дек-трекер Hearthstone, который подсказывает прямо над столом');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'the page fits the phone');

    // The landing: its own menu, the keyboard stays between the bar and the menu, and a link closes it.
    await clickByRole(page, 'button', 'Открыть меню');
    await findByRole(page, 'link', 'Шансы на бой');
    await page.focus(role('button', 'Закрыть меню'));
    await page.keyboard.down('Shift');
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('.tl-header'))), true, 'focus stays in the menu');
    await page.keyboard.press('Escape');
    await waitForRoleGone(page, 'link', 'Шансы на бой');
    await clickByRole(page, 'button', 'Открыть меню');
    await page.click(role('link', 'Шансы на бой'));
    await waitForRoleGone(page, 'button', 'Закрыть меню');
    await page.waitForFunction(() => scrollY > innerHeight);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));

    // Signing in from the menu opens the account, whose bar has no drawer: the site's menu is on the pages of the site.
    await clickByRole(page, 'button', 'Открыть меню');
    await page.click(`${role('navigation', LANDING)} ${role('link', 'Войти')}`);
    await page.waitForFunction(() => location.pathname === '/' && location.search === '?login');
    await findByRole(page, 'heading', 'Вход в HearthPulse');
    await findByRole(page, 'link', 'HearthPulse');
    await waitForRoleGone(page, 'button', 'Открыть меню');
    await clickByRole(page, 'link', 'Конфиденциальность');
    await page.waitForFunction(() => location.pathname === '/privacy/');

    await clickByRole(page, 'button', 'Открыть меню');
    await findByRole(page, 'navigation', MENU);
    assert.equal(await ariaState(page, role('button', 'Закрыть меню'), 'aria-expanded'), 'true');
    await page.waitForFunction(() => document.activeElement?.matches('#arena-mobile-menu a[href="/"]'));
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    await waitForFocus(page, 'link', 'Войти');

    await page.keyboard.press('Escape');
    await waitForRoleGone(page, 'navigation', MENU);
    await waitForFocus(page, 'button', 'Открыть меню');
    assert.equal(await ariaState(page, role('button', 'Открыть меню'), 'aria-expanded'), 'false');

    await clickByRole(page, 'button', 'Открыть меню');
    // The drawer slides in: the locator presses the link when it stands still, not on its way from the edge.
    await page.locator(inMenu('link', 'Главная')).click();
    await page.waitForFunction(() => location.pathname === '/' && location.search === '');
    await findByRole(page, 'navigation', LANDING);
    await waitForRoleGone(page, 'navigation', MENU);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await runtime.close();
  }
});
