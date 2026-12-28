// Deterministic browser QA for the high-risk authenticated/mobile flows.
// API responses are intercepted so mutable production data and a real paid
// account are not required. Screenshots are written outside the repository.
//
// Usage:
//   npm run qa:ci                                   builds, starts the Next.js runtime and runs this suite
//   npm run qa:e2e -- --url=http://127.0.0.1:3000   against an already running site
import { launchBrowser } from './lib/browser-launch.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replaceControlledInputValue } from './controlled-input.mjs';
import { inspectHorizontalLayoutFault } from './mobile-layout-diagnostics.mjs';
import { adminFixtures } from './qa/fixtures.mjs';
import { createQaApiHandler, qaSessionCookie } from './qa/mockApi.mjs';

// Below 768px tokens.css paints the parchment from an inline AVIF instead of the WebP file.
const PHONE_PARCHMENT_PREFIX = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
  .match(/--arena-parchment-texture-phone: url\('(data:image\/avif;base64,[A-Za-z0-9+/]{48})/)[1];
const hasParchmentTexture = background => background.includes('arena-parchment-v2.webp')
  || background.includes(PHONE_PARCHMENT_PREFIX);
import responsiveInventory from '../config/responsive-route-fixtures.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const AXE_PATH = require.resolve('axe-core/axe.min.js');
const CHROMIUM_PATH = [
  process.env.CHROMIUM_PATH,
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
].find(candidate => candidate && existsSync(candidate));
if (!CHROMIUM_PATH) throw new Error('Chromium/Chrome executable is required for browser QA');

const BASE = (process.argv.find(arg => arg.startsWith('--url=')) || '--url=https://hearthpulse.net')
  .slice(6)
  .replace(/\/$/, '');
const BASE_ORIGIN = new URL(BASE).origin;
// Without an explicit directory each run gets a private temporary one.
const OUT = process.env.QA_SCREENSHOT_DIR || mkdtempSync(join(tmpdir(), 'hs-arena-qa-'));
const responsiveScope = (process.env.QA_RESPONSIVE_SCOPE || 'representative').trim();
const qaPart = (process.env.QA_PART || 'all').trim();
if (!['all', 'routes', 'interactions'].includes(qaPart)) {
  throw new Error(`QA_PART must be all, routes or interactions; received ${qaPart}`);
}
const enforceResponsiveTargets = process.env.QA_RESPONSIVE_ENFORCE_TARGETS === '1';
if (!['off', 'representative', 'all-p0'].includes(responsiveScope)) {
  throw new Error(`QA_RESPONSIVE_SCOPE must be off, representative or all-p0; received ${responsiveScope}`);
}
const responsiveProfilesById = new Map(responsiveInventory.profiles.map(profile => [profile.id, profile]));
const defaultResponsiveProfiles = responsiveInventory.defaultProfiles.map(profileId => {
  const profile = responsiveProfilesById.get(profileId);
  if (!profile) throw new Error(`Responsive profile ${profileId} is missing`);
  return profile;
});
const responsiveViewportInput = (process.env.QA_RESPONSIVE_VIEWPORTS || '').trim();
const responsiveViewportTokens = responsiveViewportInput === ''
  ? []
  : responsiveViewportInput.split(',').map(value => value.trim());
if (responsiveViewportTokens.some(value => value.length === 0 || !/^\d+$/.test(value))) {
  throw new Error('QA_RESPONSIVE_VIEWPORTS must be a comma-separated list of non-empty integer widths');
}
const requestedResponsiveWidths = responsiveViewportTokens.map(Number);
if (new Set(requestedResponsiveWidths).size !== requestedResponsiveWidths.length) {
  throw new Error('QA_RESPONSIVE_VIEWPORTS must not contain duplicate widths');
}
const responsiveProfiles = requestedResponsiveWidths.length
  ? defaultResponsiveProfiles.filter(profile => requestedResponsiveWidths.includes(profile.width))
  : defaultResponsiveProfiles;
if (requestedResponsiveWidths.some(width => !defaultResponsiveProfiles.some(profile => profile.width === width))) {
  throw new Error(`QA_RESPONSIVE_VIEWPORTS contains an unknown width; expected ${defaultResponsiveProfiles.map(profile => profile.width).join(',')}`);
}
const responsiveTouchTargetRatchet = responsiveInventory.touchTargetRatchets?.[responsiveScope] ?? null;
if (responsiveTouchTargetRatchet) {
  if (!Number.isInteger(responsiveTouchTargetRatchet.total) || responsiveTouchTargetRatchet.total < 0) {
    throw new Error(`Responsive ${responsiveScope} touch-target total ratchet must be a non-negative integer`);
  }
  for (const profile of defaultResponsiveProfiles) {
    const maximum = responsiveTouchTargetRatchet.profiles?.[profile.id];
    if (!Number.isInteger(maximum) || maximum < 0) {
      throw new Error(`Responsive ${responsiveScope} touch-target ratchet is missing ${profile.id}`);
    }
  }
}
const scopedResponsiveFixtures = responsiveScope === 'off'
  ? []
  : responsiveInventory.fixtures.filter(fixture => responsiveScope === 'all-p0' || fixture.representative);
const responsiveFixtures = scopedResponsiveFixtures;
const failures = [];
mkdirSync(OUT, { recursive: true });
for (const entry of readdirSync(OUT)) {
  if (entry === 'responsive-manifest.json' || entry.startsWith('responsive-manifest.json.tmp-') || entry.startsWith('responsive-')) {
    unlinkSync(`${OUT}/${entry}`);
  }
}

async function mockApplicationApi(page, {
  authenticated,
  admin = false,
  adminState = {},
  strictApi = false,
}) {
  const handleQaApiRequest = createQaApiHandler({
    authenticated, admin, adminState, strictApi, origin: BASE_ORIGIN,
  });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    // Every code chunk requested after the flag is raised fails, like a dropped connection mid-session.
    if (adminState.adminChunkFailure && url.pathname.startsWith('/_next/static/chunks/')) {
      request.abort('failed');
      return;
    }
    if (handleQaApiRequest({ url, method: request.method(), postData: request.postData() },
      response => request.respond(response))) return;
    if (authenticated && url.origin === BASE_ORIGIN) {
      // Server rendering reads the account from the session cookie. The header
      // is set per request so the account never leaks into other QA pages.
      request.continue({ headers: { ...request.headers(), cookie: qaSessionCookie({ admin }) } });
      return;
    }
    request.continue();
  });
}

// Application API calls, public `/assets/` files and Next.js `/_next/static/` chunks.
function isApplicationRequest(pathname) {
  return pathname.startsWith('/api/') || pathname.startsWith('/assets/') || pathname.startsWith('/_next/static/');
}

function collectRuntimeErrors(page, { sameOriginNetwork = false } = {}) {
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Third-party image CDNs are not application runtime failures.
    if (/Failed to load resource|ERR_BLOCKED_BY_CLIENT/i.test(text)) return;
    errors.push(`console: ${text}`);
  });
  if (sameOriginNetwork) {
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin !== BASE_ORIGIN) return;
      if (!isApplicationRequest(url.pathname)) return;
      if (response.status() >= 400) {
        errors.push(`http ${response.status()}: ${url.pathname}`);
        return;
      }
      const contentType = response.headers()['content-type'] || '';
      const isCardImageResponse = /^\/api\/(?:card-image\/[A-Za-z0-9_]+\/(?:thumb|full|small|medium)\.webp|public-resource\/[\w./-]+\.png)$/.test(url.pathname);
      if (isCardImageResponse && !/^image\/(?:avif|gif|jpe?g|png|svg\+xml|webp)(?:;|$)/i.test(contentType)) {
        errors.push(`unexpected card image content-type ${contentType || 'missing'}: ${url.pathname}`);
      } else if (url.pathname.startsWith('/api/')
        && response.status() !== 204
        && !isCardImageResponse
        && !/application\/(?:[^;]+\+)?json/i.test(contentType)) {
        errors.push(`unexpected API content-type ${contentType || 'missing'}: ${url.pathname}`);
      }
    });
    page.on('requestfailed', request => {
      const url = new URL(request.url());
      if (url.origin !== BASE_ORIGIN) return;
      if (!isApplicationRequest(url.pathname)) return;
      const failure = request.failure()?.errorText || 'unknown';
      // sendBeacon/fetch telemetry is intentionally best-effort. Chromium can
      // abort it while a QA page is being replaced or closed; product/API
      // requests must still fail the scenario.
      if (url.pathname === '/api/telemetry/web-vitals' && failure === 'net::ERR_ABORTED') return;
      errors.push(`requestfailed: ${url.pathname} (${failure})`);
    });
  }
  return errors;
}

async function waitForMeaningfulPage(page, expectedText) {
  await page.waitForFunction(
    text => document.body?.innerText.includes(text),
    { timeout: 45_000 },
    expectedText,
  );
  await page.waitForFunction(
    () => !document.body.innerText.includes('Загрузка данных'),
    { timeout: 15_000 },
  ).catch(() => {});
}

async function waitForAuthenticatedShell(page) {
  await page.waitForSelector(
    '.arena-sidebar-profile[aria-label="Открыть профиль"]',
    { timeout: 20_000 },
  );
  await page.waitForFunction(() => {
    // Pending feedback may precede the skip link, which stays first in keyboard order.
    const root = document.querySelector('#root');
    const shell = root?.firstElementChild?.matches('.arena-app-shell') ? root.firstElementChild : root;
    const skipLink = shell?.querySelector(':scope > .arena-skip-link');
    return Boolean(skipLink?.isConnected && shell.querySelector(
      'a[href], button, input, select, textarea, [tabindex="0"]',
    ) === skipLink);
  }, { timeout: 5_000 });
}

async function auditAccessibility(page, label, context = 'document') {
  // Colour contrast mid-transition (a view sliding in at partial opacity) is not the page's contrast:
  // let finite animations settle first; endless ones (loading pulses) are left running.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .map(animation => animation.finished.catch(() => {}))));
  await page.addScriptTag({ path: AXE_PATH });
  const results = await page.evaluate(async auditContext => {
    const target = auditContext === 'document' ? document : document.querySelector(auditContext);
    if (!target) throw new Error(`Accessibility audit target is missing: ${auditContext}`);
    return window.axe.run(target, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
      resultTypes: ['violations'],
    });
  }, context);
  for (const violation of results.violations) {
    const selectors = violation.nodes.slice(0, 3).flatMap(node => node.target).join(' | ');
    const summary = violation.nodes[0]?.failureSummary?.replace(/\s+/g, ' ').trim() || '';
    failures.push(`${label} [a11y ${violation.impact || 'unknown'}] ${violation.id}: ${violation.help}; ${selectors}; ${summary}`);
  }
  return results.violations.length;
}

async function auditPageTour(page, { label, expectedSteps = null, minSteps = 2, mobile }) {
  await page.evaluate(() => {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('manacost:page-tour:')) window.localStorage.removeItem(key);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  });

  await page.click('.global-faq-button');
  await page.waitForSelector('.global-help-menu', { visible: true, timeout: 10_000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.global-help-menu', { hidden: true, timeout: 10_000 });
  const helpFocusRestored = await page.$eval('.global-faq-button', button => document.activeElement === button);
  if (!helpFocusRestored) failures.push(`${label}: Escape did not restore focus to the Help trigger`);

  await page.click('.global-faq-button');
  await page.waitForSelector('.global-help-menu__item.is-tour', { visible: true, timeout: 10_000 });
  await page.click('.global-help-menu__item.is-tour');
  await page.waitForSelector('.page-tour__dialog', { visible: true, timeout: 10_000 });
  await page.waitForFunction(() => Boolean(
    document.querySelector('.page-tour__dialog .ui-tour__progress-text')
    && document.querySelector('.ui-tour__spotlight'),
  ), { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelector('.page-tour__dialog')?.contains(document.activeElement), { timeout: 10_000 });
  await page.keyboard.down('Shift');
  try {
    await page.keyboard.press('Tab');
  } finally {
    await page.keyboard.up('Shift');
  }
  const reverseTabTrapped = await page.$eval('.page-tour__dialog', dialog => (
    dialog.contains(document.activeElement) && document.activeElement !== dialog
  ));
  if (!reverseTabTrapped) failures.push(`${label}: Shift+Tab escaped the guided-tour dialog from its initial focus`);

  const detectedSteps = await page.$eval('.page-tour__dialog .ui-tour__progress-text', element => {
    const match = (element.textContent || '').match(/из\s+(\d+)/i);
    return match ? Number(match[1]) : 0;
  });
  const totalSteps = detectedSteps;
  if ((expectedSteps !== null && detectedSteps !== expectedSteps) || detectedSteps < minSteps) {
    failures.push(`${label}: unexpected guided-tour step count (${detectedSteps}; expected ${expectedSteps ?? `at least ${minSteps}`})`);
  }

  const violationCount = await auditAccessibility(page, `${label} guided tour`, '.page-tour__dialog');

  for (let index = 0; index < totalSteps; index += 1) {
    await page.waitForFunction(expectedIndex => {
      const labelText = document.querySelector('.page-tour__dialog .ui-tour__progress-text')?.textContent || '';
      return labelText.startsWith(`Шаг ${expectedIndex} из `);
    }, { timeout: 10_000 }, index + 1);
    // Smooth scrolling to the target and the card's entrance settle well within this pause.
    await new Promise(resolve => setTimeout(resolve, 750));

    const state = await page.evaluate(isMobile => {
      const dialog = document.querySelector('.page-tour__dialog');
      const spotlight = document.querySelector('.ui-tour__spotlight');
      const root = document.querySelector('#root');
      const dialogRect = dialog?.getBoundingClientRect();
      const spotlightRect = spotlight?.getBoundingClientRect();
      const intersectionWidth = dialogRect && spotlightRect
        ? Math.max(0, Math.min(dialogRect.right, spotlightRect.right) - Math.max(dialogRect.left, spotlightRect.left))
        : 0;
      const intersectionHeight = dialogRect && spotlightRect
        ? Math.max(0, Math.min(dialogRect.bottom, spotlightRect.bottom) - Math.max(dialogRect.top, spotlightRect.top))
        : 0;
      return {
        progress: document.querySelector('.page-tour__dialog .ui-tour__progress-text')?.textContent || '',
        ariaModal: dialog?.getAttribute('aria-modal') || '',
        placement: dialog?.getAttribute('data-placement') || '',
        rootInert: Boolean(root?.inert && root.hasAttribute('inert')),
        focusInside: Boolean(dialog?.contains(document.activeElement)),
        dialogInsideViewport: Boolean(dialogRect
          && dialogRect.left >= -1 && dialogRect.top >= -1
          && dialogRect.right <= innerWidth + 1 && dialogRect.bottom <= innerHeight + 1),
        spotlightInsideViewport: Boolean(spotlightRect
          && spotlightRect.left >= -1 && spotlightRect.top >= -1
          && spotlightRect.right <= innerWidth + 1 && spotlightRect.bottom <= innerHeight + 1),
        overlapArea: intersectionWidth * intersectionHeight,
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        mobilePlacementCorrect: !isMobile || dialog?.getAttribute('data-placement') === 'bottom-sheet',
      };
    }, mobile);

    if (!state.progress.includes(`из ${totalSteps}`) || state.ariaModal !== 'true'
      || !state.rootInert || !state.focusInside || !state.dialogInsideViewport
      || !state.spotlightInsideViewport || state.overlapArea > 1 || state.documentOverflow
      || !state.mobilePlacementCorrect) {
      failures.push(`${label}: step ${index + 1}/${totalSteps} geometry or accessibility regressed (${JSON.stringify(state)})`);
    }

    await page.click('.page-tour__dialog .ui-tour__actions .ui-button[data-variant="primary"]');
  }

  await page.waitForSelector('.page-tour__dialog', { hidden: true, timeout: 10_000 });
  await page.waitForFunction(() => document.activeElement?.classList.contains('global-faq-button'), { timeout: 10_000 });
  const completionState = await page.evaluate(() => {
    const progressEntry = Object.entries(window.localStorage)
      .find(([key]) => key.startsWith('manacost:page-tour:'));
    let progress = null;
    try { progress = progressEntry ? JSON.parse(progressEntry[1]) : null; } catch { progress = null; }
    const root = document.querySelector('#root');
    window.scrollTo({ top: 0, behavior: 'auto' });
    return {
      focusRestored: document.activeElement?.classList.contains('global-faq-button') || false,
      rootInert: Boolean(root?.inert || root?.hasAttribute('inert')),
      status: progress?.status || '',
    };
  });
  if (!completionState.focusRestored || completionState.rootInert || completionState.status !== 'completed') {
    failures.push(`${label}: completion did not restore the page or persist progress (${JSON.stringify(completionState)})`);
  }
  return violationCount;
}

// Next.js hashes CSS file names, so a source stylesheet is proven loaded by a
// selector that only that file declares.
const CSS_OWNER_MARKERS = {
  routeParchment: '.arena-paywall__preview', // src/route-parchment.css
  deferredRoutes: '.card-stats-tooltip-header', // src/features/DeferredRoutes.css
  loginPanel: '.login-mode-tab-active', // src/modules/identity/ui/LoginPanel.css
  homeArticles: '.arena-app-home .home-latest-articles__board', // HomeLatestArticles.css
  faq: '.faq-section__list', // src/components/FAQSection.css
  supportPrompt: '.support-prompt__trigger', // src/components/SupportPrompt.css
  siteFooter: '.arena-footer__columns', // src/components/SiteFooter.css
};

// The sign-in card stands on the art; on a phone the page itself is the card.
const LOGIN_CARD_BACKGROUND = { desktop: 'rgb(21, 24, 29)', mobile: 'rgba(0, 0, 0, 0)' };

async function loadedCssOwners(page, requiredOwners = []) {
  const deadline = Date.now() + 10_000;
  let state;
  do {
    state = await page.evaluate(markers => {
      const selectors = new Set();
      const collect = rules => {
        for (const rule of rules) {
          // Minifiers may merge rules, so each selector of a list counts.
          for (const selector of rule.selectorText?.split(',') ?? []) selectors.add(selector.trim());
          if (rule.cssRules) collect(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) {
        try { collect(sheet.cssRules); } catch { /* A cross-origin sheet cannot own application CSS. */ }
      }
      return Object.fromEntries(Object.entries(markers).map(([owner, selector]) => [owner, selectors.has(selector)]));
    }, CSS_OWNER_MARKERS);
    if (requiredOwners.every(owner => state[owner])) return state;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  return state;
}

async function inspectLayout(page, { mobile }) {
  const layout = await page.evaluate(isMobile => {
    const root = document.documentElement;
    const shell = document.querySelector('.arena-app-shell');
    const banner = document.querySelector('.section-banner-modern');
    const shellStyle = shell ? getComputedStyle(shell) : null;
    const routeParchmentExpected = Boolean(shell && (
      shell.classList.contains('arena-app-editorial')
      || shell.classList.contains('arena-app-game-data')
      || shell.classList.contains('arena-app-battlegrounds')
    ));
    const content = document.querySelector('.arena-content-open');
    const contentStyle = content ? getComputedStyle(content) : null;
    const workspace = document.querySelector('.arena-workspace');
    const workspaceRect = workspace?.getBoundingClientRect();
    const bannerStyle = banner ? getComputedStyle(banner) : null;
    const suspiciousOverlays = [...document.querySelectorAll('body *')]
      .map(element => ({ element, style: getComputedStyle(element), rect: element.getBoundingClientRect() }))
      .filter(({ element, style, rect }) => (
        ['fixed', 'absolute'].includes(style.position)
        && rect.width >= innerWidth * 0.8
        && rect.height >= innerHeight * 0.8
        && Number(style.opacity || 1) > 0.05
        && style.visibility !== 'hidden'
        && style.display !== 'none'
        && !element.classList.contains('arena-mobile-drawer-backdrop')
      ))
      .filter(({ style }) => {
        const rgb = style.backgroundColor.match(/[\d.]+/g)?.map(Number) || [];
        const isDark = rgb.length >= 3 && rgb[0] < 70 && rgb[1] < 70 && rgb[2] < 70;
        const alpha = rgb.length >= 4 ? rgb[3] : 1;
        return isDark && alpha > 0.08;
      })
      .map(({ element }) => element.className || element.tagName)
      .slice(0, 5);

    return {
      title: document.title,
      textLength: document.body?.innerText.length || 0,
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      wideWorkspace: content?.classList.contains('arena-content-wide') || false,
      workspaceRight: workspaceRect?.right || 0,
      contentMinWidth: contentStyle?.minWidth || '',
      shellOpacity: shellStyle?.opacity || null,
      shellFilter: shellStyle?.filter || null,
      routeParchmentExpected,
      editorialTools: Boolean(shell?.classList.contains('arena-app-editorial') && document.querySelector('.arena-workspace-with-tools')),
      battlegroundsSurface: shell?.classList.contains('arena-app-battlegrounds') || false,
      battlegroundsBackground: shellStyle?.backgroundImage || '',
      battlegroundsSign: content ? getComputedStyle(content, '::before').backgroundImage : '',
      contentPadding: contentStyle?.padding || '',
      contentBorder: contentStyle?.borderTopWidth || '',
      contentRadius: contentStyle?.borderRadius || '',
      contentBackgroundColor: contentStyle?.backgroundColor || '',
      contentBackgroundImage: contentStyle?.backgroundImage || '',
      contentShadow: contentStyle?.boxShadow || '',
      contentFilter: contentStyle?.filter || '',
      contentBackdrop: contentStyle?.backdropFilter || '',
      bannerPosition: bannerStyle?.position || null,
      bannerOverflow: bannerStyle?.overflow || null,
      bannerHeight: banner?.getBoundingClientRect().height || 0,
      bannerCompact: Boolean(banner?.classList.contains('page-banner--compact')),
      suspiciousOverlays,
      mobile: isMobile,
    };
  }, mobile);
  const diagnostic = await page.evaluate(inspectHorizontalLayoutFault);
  const { routeParchment: routeParchmentLoaded } = await loadedCssOwners(page);
  return { ...layout, ...diagnostic, routeParchmentLoaded };
}

function assertLayout(path, layout) {
  if (!layout.title || layout.textLength < 100) failures.push(`${path}: blank or unidentified page`);
  if (layout.scrollWidth > layout.clientWidth + 1) {
    failures.push(`${path}: horizontal overflow at ${layout.viewport.width}x${layout.viewport.height} `
      + `${layout.scrollWidth} > ${layout.clientWidth}; first fault: ${JSON.stringify(layout.firstLayoutFault)}`);
  }
  if (!layout.mobile && layout.wideWorkspace && (
    Math.abs(layout.workspaceRight - layout.clientWidth) > 0.5
    || layout.contentMinWidth !== '0px'
  )) {
    failures.push(`${path}: desktop full-width canvas escaped the workspace (${JSON.stringify({
      workspaceRight: layout.workspaceRight,
      viewportRight: layout.clientWidth,
      contentMinWidth: layout.contentMinWidth,
    })})`);
  }
  if (layout.shellOpacity !== '1') failures.push(`${path}: app shell opacity is ${layout.shellOpacity}`);
  if (layout.shellFilter && layout.shellFilter !== 'none') failures.push(`${path}: app shell filter is ${layout.shellFilter}`);
  if (layout.routeParchmentExpected && !layout.routeParchmentLoaded) failures.push(`${path}: route-owned parchment CSS was not loaded`);
  if (layout.routeParchmentExpected && (
    layout.contentBorder !== '0px'
    || layout.contentRadius !== '0px'
    || layout.contentShadow !== 'none'
    || layout.contentFilter !== 'none'
  )) {
    failures.push(`${path}: public content canvas fell back to the legacy dashboard frame (${JSON.stringify({
      border: layout.contentBorder,
      radius: layout.contentRadius,
      shadow: layout.contentShadow,
      filter: layout.contentFilter,
    })})`);
  }
  if (layout.routeParchmentExpected && !layout.battlegroundsSurface && (
    layout.contentBackgroundColor !== 'rgba(0, 0, 0, 0)'
    || layout.contentBackgroundImage !== 'none'
    || layout.contentBackdrop !== 'none'
  )) {
    failures.push(`${path}: editorial/game-data canvas inherited the legacy blue surface (${JSON.stringify({
      backgroundColor: layout.contentBackgroundColor,
      backgroundImage: layout.contentBackgroundImage,
      backdrop: layout.contentBackdrop,
    })})`);
  }
  if (layout.routeParchmentExpected && !layout.battlegroundsSurface) {
    const expectedPadding = layout.mobile
      ? '16px 12.8px 40px'
      : `${layout.editorialTools ? 0 : 24}px 24px 56px`;
    if (layout.contentPadding !== expectedPadding) {
      failures.push(`${path}: route content padding changed (${layout.contentPadding}; expected ${expectedPadding})`);
    }
  }
  if (layout.battlegroundsSurface && !hasParchmentTexture(layout.battlegroundsBackground)) {
    failures.push(`${path}: route-owned Battlegrounds parchment CSS was not loaded`);
  }
  if (layout.battlegroundsSurface && layout.battlegroundsSign !== 'none') {
    failures.push(`${path}: retired Battlegrounds section plaque returned (${layout.battlegroundsSign})`);
  }
  if (layout.bannerPosition && layout.bannerPosition !== 'relative') {
    failures.push(`${path}: banner is not a containing block (${layout.bannerPosition})`);
  }
  if (layout.bannerOverflow && layout.bannerOverflow !== 'hidden') {
    failures.push(`${path}: banner decoration is not contained (${layout.bannerOverflow})`);
  }
  if (layout.bannerHeight) {
    const routePath = path.split(' ')[0].replace(/\/$/, '');
    // Other phone banners are at least 14.5rem (232px, tokens.css) and grow with a longer title or summary
    // (docs/specs/public-page-headers.md); the cap keeps the page data on a 390×844 first screen.
    // A data page's compact banner (.page-banner--compact) keeps to its title line, with a link or a lead line at most.
    const expectedHeight = layout.bannerCompact ? (layout.mobile ? [60, 150] : [80, 170])
      : routePath === '/faq' ? (layout.mobile ? [180, 200] : 210)
      : (layout.mobile ? [232, 300] : 320);
    const [low, high] = Array.isArray(expectedHeight) ? expectedHeight : [expectedHeight, expectedHeight];
    if (layout.bannerHeight < low - 1 || layout.bannerHeight > high + 1) {
      const expected = low === high ? `${low}px` : `${low}–${high}px`;
      failures.push(`${path}: shared banner height changed (${layout.bannerHeight}px; expected ${expected})`);
    }
  }

  if (layout.suspiciousOverlays.length) {
    failures.push(`${path}: dark viewport overlay detected (${layout.suspiciousOverlays.join(', ')})`);
  }
}

async function settleResponsiveSnapshot(page, { waitForFooter }) {
  if (waitForFooter) {
    await page.waitForSelector('.arena-footer', { visible: true, timeout: 10_000 });
  }
  await page.waitForNetworkIdle({ idleTime: 250, timeout: 10_000 });
  await page.evaluate(async () => {
    await document.fonts?.ready;
    const images = [...document.querySelectorAll('img')].filter(image => {
      const rect = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    });
    await Promise.all(images.map(image => Promise.race([
      image.decode().catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 2_000)),
    ])));
    window.scrollTo({ top: 0, behavior: 'auto' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function auditTouchTargets(page) {
  return page.evaluate(minimum => {
    const describe = element => {
      const id = element.id ? `#${element.id}` : '';
      const classes = [...element.classList].slice(0, 3).map(name => `.${name}`).join('');
      return `${element.tagName.toLowerCase()}${id}${classes}`;
    };
    const visible = element => {
      if (!(element instanceof HTMLElement)) return false;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0
        && style.display !== 'none' && style.visibility !== 'hidden'
        && Number(style.opacity || 1) > 0 && style.pointerEvents !== 'none'
        && !element.closest('[inert], [aria-hidden="true"]');
    };
    const effectiveTarget = element => {
      if (!(element instanceof HTMLInputElement) || !['checkbox', 'radio'].includes(element.type)) return element;
      const wrappingLabel = element.closest('label');
      if (wrappingLabel) return wrappingLabel;
      if (!element.id) return element;
      return document.querySelector(`label[for="${CSS.escape(element.id)}"]`) || element;
    };
    const undersized = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"]')]
      .filter((element, index, elements) => elements.indexOf(element) === index)
      .filter(element => visible(element))
      .filter(element => !(element instanceof HTMLButtonElement && element.disabled))
      .filter(element => !(element instanceof HTMLInputElement && (element.disabled || element.type === 'hidden')))
      .filter(element => !(element instanceof HTMLSelectElement && element.disabled))
      .filter(element => !(element instanceof HTMLTextAreaElement && element.disabled))
      .filter(element => {
        if (!(element instanceof HTMLAnchorElement)) return true;
        const style = getComputedStyle(element);
        return style.display !== 'inline';
      })
      .map(element => {
        const target = effectiveTarget(element);
        const rect = target.getBoundingClientRect();
        return {
          element: describe(element),
          target: target === element ? null : describe(target),
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        };
      })
      .filter(target => target.width < minimum || target.height < minimum);
    return { total: undersized.length, samples: undersized.slice(0, 8) };
  }, 44);
}

async function inspectSharedMobileChrome(page) {
  return page.evaluate(() => {
    const bounds = element => {
      const rect = element?.getBoundingClientRect();
      return rect ? { width: rect.width, height: rect.height } : null;
    };
    const footer = document.querySelector('.arena-footer');
    const footerColumns = document.querySelector('.arena-footer__columns');
    const footerLinks = [...document.querySelectorAll('.arena-footer__link')];
    return {
      viewportWidth: innerWidth,
      pageOverflows: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      header: bounds(document.querySelector('.global-utility-header')),
      searchInput: bounds(document.querySelector('.global-search__input')),
      faqButton: bounds(document.querySelector('.global-faq-button')),
      footer: bounds(footer),
      footerOverflows: Boolean(footer && footer.scrollWidth > footer.clientWidth + 1),
      footerColumnCount: footerColumns
        ? getComputedStyle(footerColumns).gridTemplateColumns.split(/\s+/).filter(Boolean).length
        : 0,
      footerLinks: footerLinks.map(link => ({ ...bounds(link), href: link.getAttribute('href') })),
    };
  });
}

function assertSharedMobileChrome(label, profileId, chrome) {
  const destinations = [
    '/', '/?login', 'https://hs-manacost.ru/meta/', 'https://hs-manacost.ru/hearthstone-top-decks/',
    'https://t.me/manacost_ru', 'https://boosty.to/kolodahearthstone',
    '/developers/api/', '/api/v1/openapi.json', '/privacy/', '/terms/',
  ];
  const footerHeightMaximum = { 'compact-min': 1110, 'phone-baseline': 1045, medium: 520 }[profileId];
  const expectedFooterColumns = profileId === 'medium' ? 4 : 2;
  const targetIsLargeEnough = target => target && target.width >= 44 && target.height >= 44;
  const valid = !chrome.header && !chrome.searchInput && !chrome.faqButton
    && chrome.footerColumnCount === expectedFooterColumns
    && chrome.footerLinks.length === destinations.length
    && chrome.footerLinks.every((link, index) => link.href === destinations[index])
    && chrome.footerLinks.every(targetIsLargeEnough)
    && chrome.footer?.height <= footerHeightMaximum
    && !chrome.pageOverflows
    && !chrome.footerOverflows;
  if (!valid) failures.push(`${label}: shared mobile chrome contract regressed (${JSON.stringify(chrome)})`);
}

async function assertResponsiveFixtureState(page, fixture, label) {
  const state = await page.evaluate(readySelector => {
    const visible = element => {
      if (!(element instanceof HTMLElement)) return false;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const paywall = document.querySelector('.arena-paywall');
    const inlinePaywall = document.querySelector('.arena-inline-paywall');
    const ready = document.querySelector(readySelector);
    return {
      readyVisible: visible(ready),
      readyText: ready?.textContent?.replace(/\s+/g, ' ').trim() || '',
      paywallVisible: visible(paywall),
      paywallPreviewInert: Boolean(paywall?.querySelector('.arena-paywall__preview')?.hasAttribute('inert')),
      inlinePaywallVisible: visible(inlinePaywall),
      deniedText: document.querySelector('.admin-access-state, .admin-access-card')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      notFoundText: document.querySelector('.not-found-page')?.textContent?.replace(/\s+/g, ' ').trim() || '',
    };
  }, fixture.ready.selector);

  if (!state.readyVisible) failures.push(`${label}: readiness selector is not visible (${fixture.ready.selector})`);
  if (fixture.ready.text && !state.readyText.includes(fixture.ready.text)) {
    failures.push(`${label}: readiness text is missing (${fixture.ready.text})`);
  }
  if (fixture.state === 'paywall' && !((state.paywallVisible && state.paywallPreviewInert) || state.inlinePaywallVisible)) {
    failures.push(`${label}: locked state is not an inert visible paywall (${JSON.stringify(state)})`);
  }
  if (fixture.state === 'content' && (state.paywallVisible || state.inlinePaywallVisible)) {
    failures.push(`${label}: entitled/public content is still covered by a paywall`);
  }
  if (fixture.state === 'denied' && !state.deniedText.toLocaleLowerCase('ru').includes('недоступ')) {
    failures.push(`${label}: admin denial copy is missing (${JSON.stringify(state)})`);
  }
  if (fixture.state === 'not-found' && !state.notFoundText.includes('Страница не найдена')) {
    failures.push(`${label}: not-found copy is missing (${JSON.stringify(state)})`);
  }
}

const browserLaunchOptions = {
  headless: 'new',
  executablePath: CHROMIUM_PATH,
  // Headless hosts may have no physical pointer; mobile pages still opt into touch below.
  // Prerendering is off: a document prerendered on hover loads outside the
  // per-page `/api` interception, and activating it swaps the page's target
  // under Puppeteer. tests/next-page-transitions-browser.test.mjs covers it.
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-features=Prerender2', '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'],
  dumpio: true,
};

console.log(`[browser-qa] Chromium executable: ${CHROMIUM_PATH}`);
const browser = await launchBrowser(browserLaunchOptions);

async function createQaPage() {
  const page = await browser.newPage();
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  return page;
}

const shellViewportMatrix = [
  ['compact portrait', { width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['mobile portrait', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['medium portrait', { width: 768, height: 1024, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['compact desktop', { width: 1024, height: 768, deviceScaleFactor: 1 }],
  ['desktop', { width: 1440, height: 900, deviceScaleFactor: 1 }],
  ['mobile landscape', { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];

async function inspectStickyShell(page) {
  return page.evaluate(() => {
    const topbar = document.querySelector('.arena-mobile-topbar');
    const brand = document.querySelector('.arena-mobile-brand');
    const menu = document.querySelector('.arena-mobile-nav-toggle');
    const utility = document.querySelector('.global-utility-header');
    const root = document.documentElement;
    const isVisible = element => {
      if (!(element instanceof HTMLElement)) return false;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden'
        && Number(style.opacity || 1) > 0 && rect.width > 0 && rect.height > 0;
    };
    const describe = element => {
      if (!(element instanceof Element)) return null;
      const names = [];
      for (let current = element; current && current !== document.body; current = current.parentElement) {
        const id = current.id ? `#${current.id}` : '';
        const classes = [...current.classList].slice(0, 2).map(name => `.${name}`).join('');
        names.unshift(`${current.tagName.toLowerCase()}${id}${classes}`);
        if (names.length === 4) break;
      }
      return names.join(' > ');
    };
    const hasIntentionalHorizontalScroller = element => {
      for (let ancestor = element.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
        const overflow = getComputedStyle(ancestor).overflowX;
        if (['auto', 'scroll'].includes(overflow) && ancestor.scrollWidth > ancestor.clientWidth + 1) return true;
      }
      return false;
    };
    const visibleElements = [...document.body.querySelectorAll('*')].filter(isVisible);
    const firstPageOverflowElement = visibleElements.find(element => {
      const rect = element.getBoundingClientRect();
      return (rect.left < -1 || rect.right > innerWidth + 1) && !hasIntentionalHorizontalScroller(element);
    });
    const firstClippedShellElement = [
      ...document.querySelectorAll('.arena-mobile-topbar *, .global-utility-header *'),
    ].find(element => {
      if (!isVisible(element) || element instanceof HTMLInputElement || element instanceof SVGElement) return false;
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      const intentionallyVisuallyHidden = bounds.width <= 1.5 && bounds.height <= 1.5
        && style.clipPath.includes('50%');
      if (intentionallyVisuallyHidden) return false;
      return ['hidden', 'clip'].includes(style.overflowX) && element.scrollWidth > element.clientWidth + 1;
    });
    const rect = element => {
      const bounds = element?.getBoundingClientRect();
      return bounds ? {
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        left: bounds.left,
        width: bounds.width,
        height: bounds.height,
      } : null;
    };
    const topbarRect = rect(topbar);
    const utilityRect = rect(utility);
    const topbarVisible = isVisible(topbar);
    const utilityVisible = isVisible(utility);
    const headerOverlap = topbarVisible && utilityVisible && topbarRect && utilityRect
      ? Math.max(0, Math.min(topbarRect.right, utilityRect.right) - Math.max(topbarRect.left, utilityRect.left))
        * Math.max(0, Math.min(topbarRect.bottom, utilityRect.bottom) - Math.max(topbarRect.top, utilityRect.top))
      : 0;
    return {
      scrollY,
      viewport: { width: innerWidth, height: innerHeight },
      page: { clientWidth: root.clientWidth, scrollWidth: root.scrollWidth },
      topbar: {
        visible: topbarVisible,
        position: topbar ? getComputedStyle(topbar).position : '',
        rect: topbarRect,
      },
      utility: {
        visible: utilityVisible,
        position: utility ? getComputedStyle(utility).position : '',
        rect: utilityRect,
      },
      targets: {
        brand: rect(brand),
        menu: rect(menu),
      },
      headerOverlap,
      firstLayoutFault: firstPageOverflowElement
        ? { kind: 'page-overflow', element: describe(firstPageOverflowElement), rect: rect(firstPageOverflowElement) }
        : firstClippedShellElement
          ? { kind: 'shell-clipping', element: describe(firstClippedShellElement), rect: rect(firstClippedShellElement) }
          : null,
    };
  });
}

function assertStickyShellState(label, state, { afterScroll }) {
  const compact = state.viewport.width < 1024;
  const pageOverflows = state.page.scrollWidth > state.page.clientWidth + 1;
  const scrollIncorrect = afterScroll && Math.abs(state.scrollY - 500) > 1;
  const compactContractBroken = compact && (
    !state.topbar.visible
    || state.topbar.position !== 'sticky'
    || Math.abs(state.topbar.rect?.top || 0) > 1
    || state.utility.position === 'sticky'
    || (afterScroll && (state.utility.rect?.bottom || 0) > 1)
    || (state.targets.brand?.height || 0) < 48
    || (state.targets.menu?.width || 0) < 44
    || (state.targets.menu?.height || 0) < 44
  );
  const desktopContractBroken = !compact && (
    state.topbar.visible
    || !state.utility.visible
    || state.utility.position !== 'sticky'
    || Math.abs(state.utility.rect?.top || 0) > 1
  );
  if (pageOverflows || state.headerOverlap > 1 || state.firstLayoutFault
    || scrollIncorrect || compactContractBroken || desktopContractBroken) {
    failures.push(`shell viewport [${label}]${afterScroll ? ' after scrollY=500' : ''}: sticky/overflow contract regressed (${JSON.stringify(state)})`);
  }
}

const authenticatedRouteFilter = (process.env.QA_AUTH_ROUTE_FILTER || '')
  .split(',')
  .map(path => path.trim())
  .filter(Boolean);
const authenticatedRoutes = [
  { path: '/articles', expected: 'Первая статья', selector: '.article-image-shell img' },
  { path: '/faq', expected: 'Частые вопросы', selector: '.faq-page__questions details' },
  { path: '/guides-archive', expected: 'Контрольный гайд Арены', selector: '.guide-archive-card' },
].filter(route => authenticatedRouteFilter.length === 0 || authenticatedRouteFilter.includes(route.path));

async function assertRoutePresentation(page, path, device) {
  const state = await page.evaluate(routePath => {
    const style = (selector, pseudo) => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element, pseudo) : null;
    };
    const snapshot = computed => computed ? {
      color: computed.color,
      backgroundColor: computed.backgroundColor,
      backgroundImage: computed.backgroundImage,
      borderImageSource: computed.borderImageSource,
      borderRadius: computed.borderRadius,
      boxShadow: computed.boxShadow,
      textShadow: computed.textShadow,
      display: computed.display,
    } : null;

    if (routePath === '/articles') {
      const image = document.querySelector('.article-image-shell img');
      const shell = image?.closest('.article-image-shell');
      const imageStyle = image ? getComputedStyle(image) : null;
      const shellRect = shell?.getBoundingClientRect();
      return {
        kind: 'articles',
        objectFit: imageStyle?.objectFit || '',
        shellRatio: shellRect?.height ? shellRect.width / shellRect.height : 0,
        imageRatio: image?.naturalHeight ? image.naturalWidth / image.naturalHeight : 0,
      };
    }
    return { kind: 'other' };
  }, path);

  const prefix = `${path} [${device}] route materials`;
  if (state.kind === 'articles') {
    if (state.objectFit !== 'contain' || Math.abs(state.shellRatio - state.imageRatio) > 0.03) {
      failures.push(`${prefix}: article cover is cropped (${JSON.stringify(state)})`);
    }
    return;
  }
}

// CI runs two parts of about equal length in parallel jobs: `routes` is this
// route, shell and responsive pass, `interactions` everything after it. The
// default `all` runs both in one browser.
if (qaPart !== 'interactions') {
  for (const route of authenticatedRoutes) {
    for (const [device, viewport] of [
      ['desktop', { width: 1440, height: 900 }],
      ['mobile', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ]) {
      const page = await createQaPage();
      const runtimeErrors = collectRuntimeErrors(page);
      await page.setViewport(viewport);
      await mockApplicationApi(page, { authenticated: true });
      try {
        console.log(`→ ${route.path} [${device}]`);
        await page.goto(BASE + route.path, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await waitForMeaningfulPage(page, route.expected);
        await page.waitForSelector(route.selector, { timeout: 20_000 });
        await assertRoutePresentation(page, route.path, device);
        if (route.path === '/faq') {
          await page.click('.global-faq-button');
          await page.waitForSelector('.global-help-menu', { visible: true, timeout: 10_000 });
          const faqPageState = await page.evaluate(() => ({
            sections: document.querySelectorAll('.faq-page__section').length,
            questions: document.querySelectorAll('.faq-page__questions details').length,
            search: Boolean(document.querySelector('#faq-search[type=search]')),
            topics: document.querySelectorAll('#faq-topic option').length,
            authLinks: document.querySelectorAll('a[href="/?login"]').length,
            activeHeaderLink: document.querySelector('.global-help-menu a[href="/faq/"]')?.getAttribute('aria-current') || '',
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          }));
          if (faqPageState.sections !== 6 || faqPageState.questions !== 42 || !faqPageState.search || faqPageState.topics !== 7
            || faqPageState.authLinks < 1 || faqPageState.activeHeaderLink !== 'page' || faqPageState.overflow) {
            failures.push(`/faq [${device}]: standalone help content regressed (${JSON.stringify(faqPageState)})`);
          }
          await page.keyboard.press('Escape');
        }
        if (route.path === '/articles') {
          const searchInput = await page.waitForSelector('.global-search input', { visible: true, timeout: 10_000 });
          await searchInput.type('контроль');
          await page.waitForSelector('.global-search-result', { visible: true, timeout: 10_000 });
          const utilityState = await page.evaluate(() => {
            const header = document.querySelector('.global-utility-header');
            const searchPanel = document.querySelector('.global-search-panel');
            const search = document.querySelector('.global-search');
            const main = document.querySelector('.arena-main');
            const headerRect = header?.getBoundingClientRect();
            return {
              height: headerRect?.height || 0,
              searchVisible: Boolean(searchPanel && getComputedStyle(searchPanel).display !== 'none'),
              resultText: searchPanel?.textContent || '',
              woodenSearchFrame: getComputedStyle(search).borderImageSource.includes('main-page-rail-border'),
              contentGap: Number.parseFloat(getComputedStyle(main).paddingTop || '0'),
              helpElement: document.querySelector('.global-faq-button')?.tagName || '',
              helpLabel: document.querySelector('.global-faq-button')?.textContent?.trim() || '',
              sidebarFaqLinks: document.querySelectorAll('.arena-sidebar a[href="/faq"], .arena-sidebar a[href="/faq/"]').length,
              overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            };
          });
          if (utilityState.height > 50 || utilityState.height < 40 || !utilityState.searchVisible
            || !utilityState.resultText.includes('Контрольный мета-отчет')
            || !utilityState.resultText.includes('Контрольная карта') || !utilityState.woodenSearchFrame
            || utilityState.contentGap < 10 || utilityState.helpElement !== 'BUTTON'
            || !utilityState.helpLabel.includes('Помощь') || utilityState.sidebarFaqLinks !== 0 || utilityState.overflow) {
            failures.push(`/articles [${device}]: global utility header regressed (${JSON.stringify(utilityState)})`);
          }
          await page.click('.global-faq-button');
          await page.waitForSelector('.global-help-menu a[href="/faq/"]', { visible: true, timeout: 10_000 });
          await page.keyboard.press('Escape');
        }
        const tourViolationCount = route.tour
          ? await auditPageTour(page, { label: `${route.path} [${device}]`, mobile: device === 'mobile', ...route.tour })
          : 0;
        const violationCount = await auditAccessibility(page, `${route.path} [${device}]`);
        const paywallVisible = await page.$eval('.arena-paywall', element => getComputedStyle(element).display !== 'none').catch(() => false);
        if (paywallVisible) failures.push(`${route.path} [${device}]: subscriber still sees paywall`);
        const layout = await inspectLayout(page, { mobile: device === 'mobile' });
        assertLayout(`${route.path} [${device}]`, layout);
        const screenshotName = route.path.replace(/^\//, '').replace(/[^a-z0-9-]+/gi, '-');
        await page.screenshot({ path: `${OUT}/${screenshotName}-${device}.png`, fullPage: false });
        if (runtimeErrors.length) failures.push(`${route.path} [${device}]: ${runtimeErrors.join(' | ')}`);
        console.log(`✓ ${route.path} [${device}] subscriber layout + axe (${violationCount + tourViolationCount} violations)`);
      } catch (error) {
        const diagnostic = await page.evaluate(() => document.body?.innerText.slice(0, 240).replace(/\s+/g, ' ') || 'empty body').catch(() => 'unavailable body');
        failures.push(`${route.path} [${device}]: ${error.message}; page: ${diagnostic}`);
      } finally {
        await page.close();
      }
    }
  }

  // The shell breakpoints are a product contract, not screenshots sampled from
  // one desktop and one phone. Verify portrait, landscape and breakpoint edges;
  // include a post-scroll pass so nested overflow cannot silently disable sticky.
  for (const [label, viewport] of shellViewportMatrix) {
    const page = await createQaPage();
    const runtimeErrors = collectRuntimeErrors(page);
    await page.setViewport(viewport);
    await mockApplicationApi(page, { authenticated: true });
    try {
      await page.goto(`${BASE}/faq/`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await waitForAuthenticatedShell(page);
      await page.waitForFunction(() => document.documentElement.scrollHeight - innerHeight >= 500, { timeout: 20_000 });
      const initial = await inspectStickyShell(page);
      assertStickyShellState(label, initial, { afterScroll: false });
      await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'auto' }));
      await page.waitForFunction(() => Math.abs(window.scrollY - 500) <= 1, { timeout: 5_000 });
      const scrolled = await inspectStickyShell(page);
      assertStickyShellState(label, scrolled, { afterScroll: true });
      if (runtimeErrors.length) failures.push(`shell viewport [${label}]: ${runtimeErrors.join(' | ')}`);
      console.log(`✓ shell viewport [${label}] initial + scrollY=500`);
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({
        scrollY: window.scrollY,
        scrollHeight: document.documentElement.scrollHeight,
        viewport: { width: innerWidth, height: innerHeight },
        text: document.body?.innerText.slice(0, 180).replace(/\s+/g, ' ') || 'empty body',
      })).catch(() => ({ unavailable: true }));
      failures.push(`shell viewport [${label}]: ${error.message}; diagnostic=${JSON.stringify(diagnostic)}`);
    } finally {
      await page.close();
    }
  }

  if (authenticatedRouteFilter.length > 0) {
    await browser.close();
    if (failures.length) {
      console.error('\nFocused authenticated-route QA failures:');
      failures.forEach(failure => console.error(`  ✗ ${failure}`));
      process.exit(1);
    }
    console.log(`\nFocused authenticated-route QA passed. Screenshots: ${OUT}`);
    process.exit(0);
  }

  const responsiveScreenshotManifest = [];
  if (responsiveFixtures.length) {
    console.log(`\nResponsive screenshot matrix: ${responsiveScope} (${responsiveFixtures.length} fixtures × ${responsiveProfiles.length} profiles)`);
  }
  for (const fixture of responsiveFixtures) {
    for (const profile of responsiveProfiles) {
      const page = await createQaPage();
      const runtimeErrors = collectRuntimeErrors(page, { sameOriginNetwork: true });
      const scenarioFailureStart = failures.length;
      const label = `responsive ${fixture.id} [${profile.width}x${profile.height}]`;
      const screenshotPath = `${OUT}/responsive-${fixture.id}-${profile.id}.png`;
      // Recorded in the manifest: `nginx-html` fixtures are documents whose HTTP status matters.
      const transport = fixture.transport === 'nginx-html' ? 'status-preserving' : 'page';
      let httpStatus = null;
      await page.setViewport({
        width: profile.width,
        height: profile.height,
        deviceScaleFactor: profile.deviceScaleFactor,
        isMobile: profile.isMobile,
        hasTouch: profile.hasTouch,
      });
      await mockApplicationApi(page, {
        authenticated: fixture.access !== 'anonymous',
        admin: fixture.access === 'admin',
        strictApi: true,
      });
      try {
        const navigationResponse = await page.goto(`${BASE}${fixture.path}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        httpStatus = navigationResponse?.status() ?? null;
        if (fixture.transport === 'nginx-html' && httpStatus !== 404) {
          failures.push(`${label}: expected status-preserving HTTP 404, received ${httpStatus ?? 'no response'}`);
        }
        if (fixture.access === 'subscriber') await waitForAuthenticatedShell(page);
        await page.waitForSelector(fixture.ready.selector, { visible: true, timeout: 20_000 });
        await settleResponsiveSnapshot(page, { waitForFooter: !fixture.path.startsWith('/admin') });
        await assertResponsiveFixtureState(page, fixture, label);
        if (fixture.id === 'home') {
          assertSharedMobileChrome(label, profile.id, await inspectSharedMobileChrome(page));
        }
        let touchTargets = { total: 0, samples: [] };

        if (fixture.checks.includes('overflow')) {
          const layout = await inspectLayout(page, { mobile: true });
          if (layout.scrollWidth > layout.clientWidth + 1) {
            failures.push(`${label}: horizontal overflow ${layout.scrollWidth} > ${layout.clientWidth}; first fault: ${JSON.stringify(layout.firstLayoutFault)}`);
          }
        }
        if (fixture.checks.includes('axe')) await auditAccessibility(page, label);
        if (fixture.checks.includes('targets')) {
          touchTargets = await auditTouchTargets(page);
          if (enforceResponsiveTargets && touchTargets.total) {
            failures.push(`${label}: touch targets below 44px (${JSON.stringify(touchTargets.samples)})`);
          }
        }
        if (fixture.checks.includes('runtime-errors') && runtimeErrors.length) {
          failures.push(`${label}: ${runtimeErrors.join(' | ')}`);
        }

        await page.screenshot({ path: screenshotPath, fullPage: false });
        const screenshotSha256 = createHash('sha256').update(readFileSync(screenshotPath)).digest('hex');
        if (fixture.id === 'not-found' && profile.id === 'compact-min') {
          await page.click('.not-found-page a[href="/"]');
          await page.waitForFunction(() => window.location.pathname === '/');
          await page.waitForSelector('.home-modern', { visible: true });
          await page.evaluate(() => {
            window.__qaSawHomeMutationWhileReturningTo404 = false;
            const observer = new MutationObserver(() => {
              if (window.location.pathname !== '/' && document.querySelector('.home-modern')) {
                window.__qaSawHomeMutationWhileReturningTo404 = true;
              }
            });
            observer.observe(document.getElementById('root'), { childList: true, subtree: true });
            window.__qa404ReturnObserver = observer;
            window.history.back();
          });
          await page.waitForFunction(path => window.location.pathname === path, {}, fixture.path);
          await page.waitForSelector('.not-found-page', { visible: true });
          const returned404State = await page.evaluate(() => {
            window.__qa404ReturnObserver?.disconnect();
            return {
              sawHomeMutation: Boolean(window.__qaSawHomeMutationWhileReturningTo404),
              staleMarker: document.getElementById('root')?.hasAttribute('data-route-status') ?? false,
            };
          });
          if (returned404State.sawHomeMutation || returned404State.staleMarker) {
            failures.push(`${label}: 404 → Home → Back recovery regressed (${JSON.stringify(returned404State)})`);
          }
        }
        const scenarioFailures = failures.slice(scenarioFailureStart);
        responsiveScreenshotManifest.push({
          fixture: fixture.id,
          routeId: fixture.routeId,
          profile: profile.id,
          viewport: { width: profile.width, height: profile.height },
          access: fixture.access,
          state: fixture.state,
          transport,
          httpStatus,
          screenshot: screenshotPath.split('/').at(-1),
          screenshotSha256,
          captureStatus: 'captured',
          qaStatus: scenarioFailures.length ? 'failed' : 'passed',
          failures: scenarioFailures,
          findings: { touchTargetsBelow44px: touchTargets.total, touchTargetSamples: touchTargets.samples },
        });
        console.log(`${scenarioFailures.length ? '✗' : '✓'} ${label}${touchTargets.total ? ` · ${touchTargets.total} touch findings` : ''}`);
      } catch (error) {
        const failure = `${label}: ${error.message}`;
        failures.push(failure);
        responsiveScreenshotManifest.push({
          fixture: fixture.id,
          routeId: fixture.routeId,
          profile: profile.id,
          viewport: { width: profile.width, height: profile.height },
          access: fixture.access,
          state: fixture.state,
          transport,
          httpStatus,
          screenshot: null,
          captureStatus: 'failed',
          qaStatus: 'failed',
          failures: failures.slice(scenarioFailureStart),
        });
      } finally {
        await page.close();
      }
    }
  }
  if (responsiveScope !== 'off') {
    const responsiveManifestPath = `${OUT}/responsive-manifest.json`;
    const responsiveManifestTemporaryPath = `${responsiveManifestPath}.tmp-${process.pid}`;
    const responsiveSummary = responsiveScreenshotManifest.reduce((summary, entry) => {
      if (entry.captureStatus === 'captured') summary.captured += 1;
      if (entry.qaStatus === 'passed') summary.passed += 1;
      if (entry.qaStatus === 'failed') summary.failed += 1;
      summary.touchTargetsBelow44px += entry.findings?.touchTargetsBelow44px || 0;
      return summary;
    }, { captured: 0, passed: 0, failed: 0, deferred: 0, touchTargetsBelow44px: 0 });
    const touchTargetsByProfile = Object.fromEntries(responsiveProfiles.map(profile => [
      profile.id,
      responsiveScreenshotManifest
        .filter(entry => entry.profile === profile.id)
        .reduce((total, entry) => total + (entry.findings?.touchTargetsBelow44px || 0), 0),
    ]));
    if (responsiveTouchTargetRatchet) {
      if (responsiveSummary.touchTargetsBelow44px > responsiveTouchTargetRatchet.total) {
        failures.push(`responsive ${responsiveScope}: touch targets grew to ${responsiveSummary.touchTargetsBelow44px}; maximum ${responsiveTouchTargetRatchet.total}`);
      }
      for (const profile of responsiveProfiles) {
        const observed = touchTargetsByProfile[profile.id];
        const maximum = responsiveTouchTargetRatchet.profiles[profile.id];
        if (observed > maximum) failures.push(`responsive ${responsiveScope} [${profile.id}]: touch targets grew to ${observed}; maximum ${maximum}`);
      }
    }
    writeFileSync(responsiveManifestTemporaryPath, `${JSON.stringify({
      schemaVersion: 2,
      scope: responsiveScope,
      touchTargetPolicy: enforceResponsiveTargets ? 'enforce' : responsiveTouchTargetRatchet ? 'ratchet' : 'report',
      profiles: responsiveProfiles.map(profile => profile.id),
      summary: responsiveSummary,
      touchTargetRatchet: responsiveTouchTargetRatchet ? {
        limits: responsiveTouchTargetRatchet,
        observed: { total: responsiveSummary.touchTargetsBelow44px, profiles: touchTargetsByProfile },
        passed: responsiveSummary.touchTargetsBelow44px <= responsiveTouchTargetRatchet.total
          && responsiveProfiles.every(profile => touchTargetsByProfile[profile.id] <= responsiveTouchTargetRatchet.profiles[profile.id]),
      } : null,
      screenshots: responsiveScreenshotManifest,
    }, null, 2)}\n`);
    renameSync(responsiveManifestTemporaryPath, responsiveManifestPath);
  }
}

if (qaPart === 'routes') {
  await browser.close();
  if (failures.length) {
    console.error('\nE2E QA FAILURES (routes part):');
    failures.forEach(failure => console.error(`  ✗ ${failure}`));
    process.exit(1);
  }
  console.log(`\nRoute and responsive E2E checks passed. Screenshots: ${OUT}`);
  process.exit(0);
}

// Full-admin dashboard: deterministic KPI rendering, empty state, quick
// navigation, responsive layout and accessibility after component extraction.
for (const [device, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
]) {
  const page = await createQaPage();
  const runtimeErrors = collectRuntimeErrors(page);
  const adminState = {
    galleryEmpty: false,
    boostyFailure: false,
    telegramFailure: false,
    contestReadFailure: false,
    articles: structuredClone(adminFixtures['/api/articles'].articles),
    contests: structuredClone(adminFixtures['/api/admin/contests'].contests),
    users: structuredClone(adminFixtures['/api/admin/users'].users),
    translations: structuredClone(adminFixtures['/api/admin/archetype-translations'].items),
    mechanics: structuredClone(adminFixtures['/api/admin/mechanic-translations'].items),
    mailingCampaigns: structuredClone(adminFixtures['/api/admin/mailings/overview'].campaigns),
  };
  await page.setViewport(viewport);
  await mockApplicationApi(page, {
    authenticated: true,
    admin: true,
    adminState,
    strictApi: true,
  });
  try {
    await page.goto(`${BASE}/admin?section=dashboard`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-overview-kpis', { timeout: 20_000 });
    const state = await page.evaluate(() => {
      const root = document.documentElement;
      const text = element => element?.textContent?.replace(/\s+/g, ' ').trim() || '';
      return {
        alerts: [...document.querySelectorAll('.admin-overview-alerts > li')].map(element => ({
          severity: element.className, title: text(element.querySelector('strong')), action: text(element.querySelector('button')),
        })),
        kpis: [...document.querySelectorAll('.admin-overview-kpis > li')].map(element => ({
          label: text(element.querySelector('span')), value: text(element.querySelector('strong')),
        })),
        historyCharts: document.querySelectorAll('.admin-overview-charts .analytics-chart').length,
        activity: [...document.querySelectorAll('.admin-overview-feed > li')].map(element => text(element.querySelector('div'))),
        quickActions: [...document.querySelectorAll('.admin-overview-actions button')].map(element => text(element)),
        commandBarHeight: document.querySelector('.admin-console .ui-app-shell__header')?.getBoundingClientRect().height ?? 0,
        sectionSearch: Boolean(document.querySelector('.admin-console-search[aria-keyshortcuts]')),
        hasRedundantAccessStatus: Boolean(document.querySelector('.admin-system-pulse')),
        overviewColumns: getComputedStyle(document.querySelector('.admin-overview-grid')).gridTemplateColumns.split(/\s+/).length,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
      };
    });
    const expectedAlerts = [
      { severity: 'is-critical', title: 'Срочно: Бот не видит VIP-группу Telegram -5077378176', action: 'Открыть Telegram' },
      { severity: 'is-warning', title: 'Внимание: 1 ручной доступ истекает в ближайшие 7 дней', action: 'Показать' },
    ];
    if (JSON.stringify(state.alerts) !== JSON.stringify(expectedAlerts)) {
      failures.push(`admin overview [${device}]: alerts mismatch ${JSON.stringify(state.alerts)}`);
    }
    const expectedKpis = [
      { label: 'С доступом сейчас', value: '1' },
      { label: 'Новые за 30 дней', value: '2' },
      { label: 'Потеряли доступ', value: '0' },
      { label: 'Истекает за 7 дней', value: '1' },
    ];
    if (JSON.stringify(state.kpis) !== JSON.stringify(expectedKpis)) {
      failures.push(`admin overview [${device}]: KPI mismatch ${JSON.stringify(state.kpis)}`);
    }
    if (state.historyCharts !== 2) failures.push(`admin overview [${device}]: expected 2 history charts, got ${state.historyCharts}`);
    if (state.activity.length !== 2 || !state.activity[0].includes('Новый пользователь')) {
      failures.push(`admin overview [${device}]: activity feed mismatch ${JSON.stringify(state.activity)}`);
    }
    if (state.quickActions.length !== 6) failures.push(`admin overview [${device}]: expected 6 quick actions, got ${state.quickActions.length}`);
    if (state.commandBarHeight !== 56 || !state.sectionSearch || state.hasRedundantAccessStatus) {
      failures.push(`admin overview [${device}]: console top bar regressed (${JSON.stringify(state)})`);
    }
    if (state.overviewColumns !== (device === 'desktop' ? 2 : 1)) failures.push(`admin overview [${device}]: expected ${device === 'desktop' ? 'two' : 'single'}-column layout, got ${state.overviewColumns}`);
    if (state.scrollWidth > state.clientWidth + 1) failures.push(`admin overview [${device}]: horizontal overflow ${state.scrollWidth} > ${state.clientWidth}`);
    const violationCount = await auditAccessibility(page, `admin overview [${device}]`, '.admin-workspace-content');
    // An alert action opens the people list already filtered to the right segment.
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-overview-alerts button')].find(element => element.textContent?.trim() === 'Показать');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Expiring-access alert action is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('#admin-section-title')?.textContent?.trim() === 'Пользователи');
    await page.waitForFunction(() => document.querySelector('.admin-crm-segment[aria-pressed="true"]')?.textContent?.includes('Истекает'));
    await page.goto(`${BASE}/admin?section=dashboard`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-overview-actions button', { timeout: 20_000 });
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-overview-actions button')]
        .find(element => element.querySelector('strong')?.textContent?.trim() === 'Статьи');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Articles quick navigation is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('#admin-section-title')?.textContent?.trim() === 'Статьи');
    if (!new URL(page.url()).searchParams.has('section') || !page.url().includes('section=articles')) {
      failures.push(`admin overview [${device}]: quick navigation did not update URL`);
    }
    const listState = root => {
      const text = element => element?.textContent?.replace(/\s+/g, ' ').trim() || '';
      const scope = document.querySelector(root);
      return {
        rows: scope?.querySelectorAll('.admin-people-row').length ?? 0,
        headers: [...(scope?.querySelectorAll('.admin-people-table thead th') ?? [])].map(text),
        chips: [...(scope?.querySelectorAll('.admin-crm-segment-row:first-child .admin-crm-segment span') ?? [])].map(text),
        pills: [...(scope?.querySelectorAll('.admin-people-row') ?? [])].map(row => [...row.querySelectorAll('.admin-crm-pill')].map(text)),
        status: text(scope?.querySelector('.admin-people-status strong')),
        summary: text(scope?.querySelector('.admin-people-summary')),
        searchHeight: scope?.querySelector('.admin-people-search')?.getBoundingClientRect().height ?? 0,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    };
    const clickChip = (root, label) => page.evaluate((scopeSelector, chipLabel) => {
      const chip = [...document.querySelectorAll(`${scopeSelector} .admin-crm-segment`)].find(element => element.textContent?.trim().startsWith(chipLabel));
      if (!(chip instanceof HTMLButtonElement)) throw new Error(`Missing filter chip: ${chipLabel}`);
      chip.click();
    }, root, label);
    const waitForSheet = title => page.waitForFunction(
      expected => document.querySelector('.admin-crm-sheet[role="dialog"] h2')?.textContent?.trim() === expected, {}, title,
    );
    const toastIncludes = text => page.waitForFunction(expected => document.querySelector('.admin-toast')?.textContent?.includes(expected), {}, text);
    await page.waitForFunction(() => document.querySelectorAll('.admin-articles .admin-content-row').length === 2);
    const articlesState = await page.evaluate(listState, '.admin-articles');
    if (articlesState.chips.join(',') !== '2,1,1' || !articlesState.summary.includes('Всего 2') || !articlesState.summary.includes('последняя публикация 11.07.2026')) {
      failures.push(`admin articles [${device}]: deterministic filters or summary did not render (${JSON.stringify(articlesState)})`);
    }
    if (JSON.stringify(articlesState.headers) !== JSON.stringify(['Статья', 'Раздел', 'Доступ', 'Дата', 'Читали', 'Действия'])) {
      failures.push(`admin articles [${device}]: table columns changed (${JSON.stringify(articlesState.headers)})`);
    }
    if (articlesState.searchHeight < 44) failures.push(`admin articles [${device}]: search field is below the 44px target (${articlesState.searchHeight})`);
    // Reads: the summary totals, the per-article cell and the «most read first» order.
    await page.waitForFunction(() => document.querySelector('.admin-articles .admin-people-summary')?.textContent?.includes('открытий за 30 дней: 3 (2 человека)'));
    const articleReadCells = () => [...document.querySelectorAll('.admin-articles .admin-content-row')].map(row => ({
      title: row.querySelector('.admin-crm-open')?.textContent?.trim() || '',
      read: row.querySelector('td[data-label="Читали"]')?.textContent?.replace(/\s+/g, ' ').trim() || '',
    }));
    const readsByDate = await page.evaluate(articleReadCells);
    if (readsByDate[0]?.title !== 'Первая статья' || readsByDate[0].read !== 'не открывали'
      || !readsByDate[1]?.read.startsWith('3 открытия · 2 человека') || !readsByDate[1].read.includes('всего 5 открытий')) {
      failures.push(`admin articles [${device}]: read statistics did not render (${JSON.stringify(readsByDate)})`);
    }
    await clickChip('.admin-articles', 'Сначала читаемые');
    await page.waitForFunction(() => document.querySelector('.admin-articles .admin-content-row .admin-crm-open')?.textContent?.trim() === 'Вторая статья');
    await clickChip('.admin-articles', 'Сначала новые');
    await page.waitForFunction(() => document.querySelector('.admin-articles .admin-content-row .admin-crm-open')?.textContent?.trim() === 'Первая статья');
    // The title opens the editor in a side sheet with the stored values.
    await page.click('.admin-articles .admin-content-row .admin-crm-open');
    await waitForSheet('Редактирование статьи');
    const editedArticleTitle = await page.$eval('.admin-content-form input[required]', element => element.value);
    if (editedArticleTitle !== 'Первая статья') failures.push(`admin articles [${device}]: edit did not populate the form`);
    await replaceControlledInputValue(page, '.admin-content-form input[required]', 'Первая статья — обновлена');
    const articleImageUrlInput = '.admin-content-form input[aria-label="Картинка статьи: URL"]';
    await replaceControlledInputValue(page, articleImageUrlInput, 'https://images.example.test/cover.png');
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-content-form .admin-image-uploader-actions button')]
        .find(element => element.textContent?.trim() === 'Загрузить по ссылке');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Remote image import action is missing');
      button.click();
    });
    await page.waitForFunction(selector => (
      document.querySelector(selector)?.value === '/uploads/admin/qa-article-cover.webp'
    ), {}, articleImageUrlInput);
    const articleAccessOptions = await page.$$eval('.admin-content-form select option', options => options.map(option => ({
      value: option.value,
      text: option.textContent?.trim() || '',
    })));
    if (!articleAccessOptions.some(option => option.value === 'standard' && option.text.includes('Алмаз'))
      || !articleAccessOptions.some(option => option.value === 'wild' && option.text.includes('Алмаз'))) {
      failures.push(`admin articles [${device}]: Standard/Wild Diamond access options are missing`);
    }
    const articlePreview = await page.$eval('.admin-content-preview', element => element.textContent?.replace(/\s+/g, ' ').trim() || '');
    if (!articlePreview.includes('Первая статья — обновлена') || !articlePreview.includes('11.07.2026')) {
      failures.push(`admin articles [${device}]: reader preview does not follow the draft (${articlePreview})`);
    }
    const articleEditorViolationCount = await auditAccessibility(page, `admin article editor [${device}]`, '.admin-crm-sheet');
    await page.click('.admin-content-form button[type="submit"]');
    await toastIncludes('Статья обновлена.');
    await page.waitForFunction(() => !document.querySelector('.admin-crm-sheet'));
    await page.waitForFunction(() => [...document.querySelectorAll('.admin-articles .admin-content-row .admin-crm-open')]
      .some(element => element.textContent?.trim() === 'Первая статья — обновлена'));

    // A new article: an empty title is refused in the sheet, a filled one is saved and listed first.
    // On a phone the success toast lies over the toolbar, so it is dismissed the way a person would.
    await page.click('.admin-toast button');
    await page.waitForFunction(() => !document.querySelector('.admin-toast'));
    await page.click('.admin-articles .admin-content-create');
    await waitForSheet('Новая статья');
    await page.click('.admin-content-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.admin-content-form [role="alert"]')?.textContent?.includes('Укажите название статьи'));
    await page.type('.admin-content-form input[required]', 'Новая QA статья');
    await page.select('.admin-content-form select', 'standard');
    await page.click('.admin-content-form button[type="submit"]');
    await toastIncludes('Статья добавлена.');
    await page.waitForFunction(() => document.querySelectorAll('.admin-articles .admin-content-row').length === 3);
    const createdArticleRow = await page.$eval('.admin-articles .admin-content-row:first-child', element => element.textContent?.replace(/\s+/g, ' ').trim() || '');
    if (!createdArticleRow.includes('Новая QA статья') || !createdArticleRow.includes('Стандарт')) failures.push(`admin articles [${device}]: saved Standard mode is not labelled`);
    await page.evaluate(() => { window.confirm = () => true; });
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('.admin-articles .admin-content-row')]
        .find(element => element.querySelector('.admin-crm-open')?.textContent?.trim() === 'Новая QA статья');
      const button = row?.querySelector('.admin-content-actions .is-danger');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Created article delete action is missing');
      button.click();
    });
    await toastIncludes('Статья удалена.');
    await page.waitForFunction(() => document.querySelectorAll('.admin-articles .admin-content-row').length === 2);

    await clickChip('.admin-articles', 'Арена');
    await page.waitForFunction(() => document.querySelectorAll('.admin-articles .admin-content-row').length === 1);
    await page.type('.admin-articles .admin-people-search input', 'несуществующий материал');
    await page.waitForFunction(() => document.querySelectorAll('.admin-articles .admin-content-row').length === 0);
    const articleEmptyState = await page.$eval('.admin-articles .admin-people-empty', element => element.textContent?.trim() || '');
    if (!articleEmptyState.includes('не найдены')) failures.push(`admin articles [${device}]: filtered empty state is missing`);
    const articleLayout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (articleLayout.scrollWidth > articleLayout.clientWidth + 1) {
      failures.push(`admin articles [${device}]: horizontal overflow ${articleLayout.scrollWidth} > ${articleLayout.clientWidth}`);
    }
    const articlesViolationCount = articleEditorViolationCount + await auditAccessibility(page, `admin articles [${device}]`, '.admin-workspace-content');

    await page.goto(`${BASE}/admin?section=translations`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 2);
    await page.waitForFunction(() => document.querySelectorAll('.admin-untranslated-list li').length === 10);
    await page.screenshot({ path: `${OUT}/admin-translations-${device}.png`, fullPage: false });
    const translationEditorLayout = await page.evaluate(() => {
      const editor = document.querySelector('.admin-translation-editor');
      const coverage = document.querySelector('.admin-translation-coverage');
      const editorRect = editor?.getBoundingClientRect();
      const coverageRect = coverage?.getBoundingClientRect();
      return {
        editorBeforeCoverage: (editorRect?.top ?? 0) < (coverageRect?.top ?? 0),
        editorPosition: editor ? getComputedStyle(editor).position : '',
        fields: getComputedStyle(document.querySelector('.admin-translation-editor-fields')).gridTemplateColumns.split(/\s+/).length,
      };
    });
    if (!translationEditorLayout.editorBeforeCoverage
      || translationEditorLayout.editorPosition !== (device === 'desktop' ? 'sticky' : 'static')
      || translationEditorLayout.fields !== (device === 'desktop' ? 2 : 1)) {
      failures.push(`admin translations [${device}]: stable editor layout regressed (${JSON.stringify(translationEditorLayout)})`);
    }
    const missingName = await page.$eval('.admin-untranslated-list strong', element => element.textContent?.trim() || '');
    if (missingName !== 'Void Soul DH') failures.push(`admin translations [${device}]: current missing archetype was not detected`);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async value => { window.__qaTranslationDeckCode = value; } },
      });
      document.querySelector('.admin-copy-deck-code')?.scrollIntoView({ block: 'center' });
    });
    await new Promise(resolve => setTimeout(resolve, 50));
    const translationScrollBeforeCopy = await page.evaluate(() => window.scrollY);
    await page.click('.admin-copy-deck-code');
    await page.waitForFunction(() => document.querySelector('.admin-copy-deck-code')?.textContent?.includes('Скопировано'));
    const copiedTranslationDeck = await page.evaluate(() => ({
      value: window.__qaTranslationDeckCode || '',
      scrollY: window.scrollY,
    }));
    if (!copiedTranslationDeck.value.startsWith('AAECAea5')
      || Math.abs(copiedTranslationDeck.scrollY - translationScrollBeforeCopy) > 2) {
      failures.push(`admin translations [${device}]: exact deck code copy failed or shifted the page (${JSON.stringify(copiedTranslationDeck)})`);
    }
    await page.screenshot({ path: `${OUT}/admin-translations-deck-code-${device}.png`, fullPage: false });
    await page.click('.admin-untranslated-list .contest-primary-button');
    const translationInputs = await page.$$('.admin-translation-form input');
    if (translationInputs.length !== 2) throw new Error('Translation editor fields are missing');
    const queuedEnglishName = await page.$eval('#admin-translation-name-en', element => element.value);
    if (queuedEnglishName !== 'Void Soul DH') failures.push(`admin translations [${device}]: missing archetype did not prefill the editor`);
    await translationInputs[1].type('Душа Бездны Охотник на демонов');
    const translationPositionBeforeSave = await page.evaluate(() => ({
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      editorTop: document.querySelector('.admin-translation-editor')?.getBoundingClientRect().top ?? 0,
    }));
    await page.evaluate(() => {
      window.__qaTranslationStableNodes = {
        workspace: document.querySelector('.admin-translation-workspace'),
        coverageList: document.querySelector('.admin-untranslated-list'),
      };
    });
    const translationSaveStartedAt = Date.now();
    adminState.delayNextTranslationMutation = true;
    await page.click('.admin-translation-form button[type="submit"]');
    const translationSearchDuringSave = await page.$('.admin-translation-toolbar input');
    if (!translationSearchDuringSave) throw new Error('Translation search field is missing');
    await translationSearchDuringSave.type('Rainbow');
    await page.waitForFunction(() => document.querySelector('.admin-translation-coverage button')?.textContent?.includes('Проверяем'));
    const translationPendingState = await page.evaluate(() => ({
      sameWorkspace: window.__qaTranslationStableNodes?.workspace === document.querySelector('.admin-translation-workspace'),
      sameCoverageList: window.__qaTranslationStableNodes?.coverageList === document.querySelector('.admin-untranslated-list'),
      coverageBusy: document.querySelector('.admin-translation-coverage')?.getAttribute('aria-busy'),
      coverageRows: document.querySelectorAll('.admin-untranslated-list li').length,
      tableRows: document.querySelectorAll('.admin-translation-table tbody tr').length,
      routeFallback: Boolean(document.querySelector('.route-fallback')),
      scrollHeight: document.documentElement.scrollHeight,
    }));
    if (!translationPendingState.sameWorkspace
      || !translationPendingState.sameCoverageList
      || translationPendingState.coverageBusy !== 'true'
      || translationPendingState.coverageRows !== 10
      || translationPendingState.tableRows !== 1
      || translationPendingState.routeFallback) {
      failures.push(`admin translations [${device}]: background refresh replaced or collapsed visible content (${JSON.stringify(translationPendingState)})`);
    }
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Перевод добавлен'));
    const translationFeedbackMs = Date.now() - translationSaveStartedAt;
    if (translationFeedbackMs >= 700) failures.push(`admin translations [${device}]: save feedback waited ${translationFeedbackMs}ms for background refresh`);
    else console.log(`✓ admin translations [${device}] stable background refresh + ${translationFeedbackMs}ms save feedback`);
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 1
      && document.querySelector('.admin-translation-table tbody tr')?.textContent?.includes('Rainbow Mage'));
    await page.waitForFunction(() => document.querySelectorAll('.admin-untranslated-list li').length === 9);
    const translationPositionAfterSave = await page.evaluate(() => ({
      scrollY: window.scrollY,
      editorTop: document.querySelector('.admin-translation-editor')?.getBoundingClientRect().top ?? 0,
      activeField: document.activeElement?.id || '',
      englishValue: document.querySelector('#admin-translation-name-en')?.value || '',
      russianValue: document.querySelector('#admin-translation-name-ru')?.value || '',
    }));
    if (translationPositionAfterSave.activeField !== 'admin-translation-search'
      || translationPositionAfterSave.englishValue || translationPositionAfterSave.russianValue) {
      failures.push(`admin translations [${device}]: save overrode active search or left stale editor values (${JSON.stringify(translationPositionAfterSave)})`);
    }
    await page.screenshot({ path: `${OUT}/admin-translations-after-add-${device}.png`, fullPage: false });
    await page.click('.admin-toast button[aria-label="Закрыть уведомление"]');
    await page.click('.admin-translation-search-control button[aria-label="Очистить поиск"]');
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 3);
    await page.click('.admin-translation-table tbody tr:first-child button');
    await page.waitForFunction(() => document.querySelector('.admin-translation-form h2')?.textContent?.includes('Редактирование'));
    const editInputs = await page.$$('.admin-translation-form input');
    await replaceControlledInputValue(page, editInputs[1], 'Контрольный Воин');
    const translationPositionBeforeEdit = await page.evaluate(() => ({
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      editorTop: document.querySelector('.admin-translation-editor')?.getBoundingClientRect().top ?? 0,
    }));
    await page.evaluate(() => {
      window.__qaTranslationStableNodes = {
        workspace: document.querySelector('.admin-translation-workspace'),
        coverageList: document.querySelector('.admin-untranslated-list'),
      };
    });
    const translationEditStartedAt = Date.now();
    await page.click('.admin-translation-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.admin-translation-coverage button')?.textContent?.includes('Проверяем'));
    const translationEditPendingState = await page.evaluate(() => ({
      sameWorkspace: window.__qaTranslationStableNodes?.workspace === document.querySelector('.admin-translation-workspace'),
      sameCoverageList: window.__qaTranslationStableNodes?.coverageList === document.querySelector('.admin-untranslated-list'),
      coverageBusy: document.querySelector('.admin-translation-coverage')?.getAttribute('aria-busy'),
      coverageRows: document.querySelectorAll('.admin-untranslated-list li').length,
      tableRows: document.querySelectorAll('.admin-translation-table tbody tr').length,
      routeFallback: Boolean(document.querySelector('.route-fallback')),
      scrollHeight: document.documentElement.scrollHeight,
    }));
    if (!translationEditPendingState.sameWorkspace
      || !translationEditPendingState.sameCoverageList
      || translationEditPendingState.coverageBusy !== 'true'
      || translationEditPendingState.coverageRows !== 9
      || translationEditPendingState.tableRows !== 3
      || translationEditPendingState.routeFallback
      || translationEditPendingState.scrollHeight < translationPositionBeforeEdit.scrollHeight - 2) {
      failures.push(`admin translations [${device}]: edit refresh replaced or collapsed visible content (${JSON.stringify(translationEditPendingState)})`);
    }
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Перевод обновлён'));
    const translationEditFeedbackMs = Date.now() - translationEditStartedAt;
    if (translationEditFeedbackMs >= 700) failures.push(`admin translations [${device}]: edit feedback waited ${translationEditFeedbackMs}ms for background refresh`);
    await page.waitForFunction(() => document.querySelector('.admin-translation-coverage button')?.textContent?.includes('Проверить ещё раз'));
    const translationPositionAfterEdit = await page.evaluate(() => ({
      scrollY: window.scrollY,
      editorTop: document.querySelector('.admin-translation-editor')?.getBoundingClientRect().top ?? 0,
      activeField: document.activeElement?.id || '',
    }));
    if (Math.abs(translationPositionAfterEdit.scrollY - translationPositionBeforeEdit.scrollY) > 2
      || Math.abs(translationPositionAfterEdit.editorTop - translationPositionBeforeEdit.editorTop) > 2
      || translationPositionAfterEdit.activeField !== 'admin-translation-name-en') {
      failures.push(`admin translations [${device}]: edit shifted the workspace or lost focus (${JSON.stringify({ before: translationPositionBeforeEdit, after: translationPositionAfterEdit })})`);
    }
    const translationSearch = await page.$('.admin-translation-toolbar input');
    if (!translationSearch) throw new Error('Translation search field is missing');
    await translationSearch.type('несуществующий архетип');
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 0);
    const translationEmpty = await page.$eval('.admin-translation-empty', element => element.textContent?.trim() || '');
    if (!translationEmpty.includes('не найдены')) failures.push(`admin translations [${device}]: filtered empty state is missing`);
    await page.click('.admin-translation-search-control button[aria-label="Очистить поиск"]');
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 3);
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-translation-source-filter button')]
        .find(element => element.textContent?.trim() === 'BlizzCore');
      if (!(button instanceof HTMLButtonElement)) throw new Error('BlizzCore source filter is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 0);
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-translation-source-filter button')]
        .find(element => element.textContent?.trim() === 'Все');
      if (!(button instanceof HTMLButtonElement)) throw new Error('All translations source filter is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelectorAll('.admin-translation-table tbody tr').length === 3);
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-operations-actions button')]
        .find(element => element.textContent?.includes('Синхронизировать с API'));
      if (!(button instanceof HTMLButtonElement)) throw new Error('Translations API sync action is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Справочник синхронизирован с API'));
    const translationLayout = await page.evaluate(() => ({
      rows: document.querySelectorAll('.admin-translation-table tbody tr').length,
      columns: getComputedStyle(document.querySelector('.admin-translation-layout')).gridTemplateColumns.split(/\s+/).length,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (translationLayout.rows !== 3) failures.push(`admin translations [${device}]: create/edit/sync fixture did not persist`);
    if (translationLayout.columns !== 1) failures.push(`admin translations [${device}]: responsive layout has ${translationLayout.columns} columns`);
    if (translationLayout.scrollWidth > translationLayout.clientWidth + 1) {
      failures.push(`admin translations [${device}]: horizontal overflow ${translationLayout.scrollWidth} > ${translationLayout.clientWidth}`);
    }
    const translationsViolationCount = await auditAccessibility(page, `admin translations [${device}]`, '.admin-workspace-content');

    await page.goto(`${BASE}/admin?section=mechanics`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-mechanic-table tbody tr').length === 2);
    const mechanicInitialState = await page.evaluate(() => ({
      navLabel: document.querySelector('#admin-section-title')?.textContent?.trim() || '',
      rows: document.querySelectorAll('.admin-mechanic-table tbody tr').length,
      examples: document.querySelectorAll('.admin-mechanic-example img').length,
      inputs: document.querySelectorAll('.admin-mechanic-table input').length,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }));
    if (mechanicInitialState.navLabel !== 'Механики и теги' || mechanicInitialState.rows !== 2 || mechanicInitialState.examples !== 2
      || mechanicInitialState.inputs !== 2 || mechanicInitialState.overflow) {
      failures.push(`admin mechanic translations [${device}]: list, examples or containment regressed (${JSON.stringify(mechanicInitialState)})`);
    }
    const missingMechanicInput = await page.$('#mechanic-NEW_MECHANIC');
    if (!missingMechanicInput) throw new Error('Missing mechanic translation input was not rendered');
    await missingMechanicInput.type('Новая механика');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('.admin-mechanic-table tbody tr')]
        .find(element => element.textContent?.includes('New Mechanic'));
      const button = row?.querySelector('button');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Mechanic save action is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('New Mechanic'));
    await page.waitForFunction(() => [...document.querySelectorAll('.admin-mechanic-table tbody tr')]
      .some(element => element.textContent?.includes('New Mechanic') && element.textContent?.includes('Ручной')));
    const mechanicTranslationsViolationCount = await auditAccessibility(page, `admin mechanic translations [${device}]`, '.admin-workspace-content');
    await page.screenshot({ path: `${OUT}/admin-mechanic-translations-${device}.png`, fullPage: false });

    await page.goto(`${BASE}/admin?section=standard-data`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-standard-operations__routes a').length === 4);
    await page.waitForSelector('.admin-parser-schedule', { timeout: 20_000 });
    await page.click('.admin-parser-run-link');
    await page.waitForSelector('.admin-parser-run-drawer[open]');
    const standardOperationsState = await page.evaluate(() => {
      const scheduleCard = document.querySelector('#parser-schedules-title')?.closest('.admin-parser-card');
      return {
        title: document.querySelector('#admin-section-title')?.textContent?.trim() || '',
        parserMode: document.querySelector('.admin-parser-mode-badge')?.textContent?.replace(/\s+/g, ' ').trim() || '',
        parserSections: document.querySelectorAll('.admin-parser-section').length,
        parserSchedules: scheduleCard?.querySelectorAll('.admin-parser-schedule').length ?? 0,
        parserScheduleCopy: scheduleCard?.querySelector('.contest-muted')?.textContent?.replace(/\s+/g, ' ').trim() || '',
        parserScheduleVersion: scheduleCard?.querySelector('.admin-parser-schedule-updated')?.textContent?.replace(/\s+/g, ' ').trim() || '',
        parserScheduleState: scheduleCard?.querySelector('.admin-parser-schedule__state')?.textContent?.trim() || '',
        parserScheduleRules: scheduleCard?.querySelector('.admin-parser-schedule__rules summary')?.textContent?.trim() || '',
        parserScheduleTimer: scheduleCard?.querySelector('.admin-parser-schedule dl code')?.textContent?.trim() || '',
        parserRunResults: document.querySelectorAll('.admin-parser-run-results li').length,
        parserDeduplicated: document.querySelectorAll('.admin-parser-run__deduplicated').length,
        stats: document.querySelectorAll('.admin-standard-operations .admin-stat-grid > div').length,
        sources: document.querySelectorAll('.admin-standard-operations__sources > div').length,
        actions: document.querySelectorAll('.admin-standard-operations__actions button').length,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    if (standardOperationsState.title !== 'Данные и парсеры' || standardOperationsState.parserMode !== 'Стабильная мета'
      || standardOperationsState.parserSections !== 2 || standardOperationsState.parserSchedules !== 1
      || !standardOperationsState.parserScheduleCopy.includes('Фактическое состояние systemd проверено')
      || !standardOperationsState.parserScheduleVersion.includes('версия 2026-07-21.2')
      || standardOperationsState.parserScheduleState !== 'Активен'
      || standardOperationsState.parserScheduleRules !== 'Правила systemd: 2'
      || standardOperationsState.parserScheduleTimer !== 'hs-data-api-docker-refresh-post-patch-tierlists.timer'
      || standardOperationsState.parserRunResults !== 1 || standardOperationsState.parserDeduplicated !== 1
      || standardOperationsState.stats !== 4
      || standardOperationsState.sources !== 4 || standardOperationsState.actions !== 4 || standardOperationsState.overflow) {
      failures.push(`admin Standard operations [${device}]: status workspace regressed (${JSON.stringify(standardOperationsState)})`);
    }
    await page.click('button[aria-label="Закрыть детали запуска"]');
    await page.waitForSelector('.admin-parser-run-drawer', { hidden: true });
    await page.evaluate(() => {
      const button = document.querySelector('.admin-standard-operations__actions button:nth-child(3)');
      if (!(button instanceof HTMLButtonElement)) throw new Error('DeckView preview cache reset action is missing');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Кеш очищен'));
    const standardOpsViolationCount = await auditAccessibility(page, `admin Standard operations [${device}]`, '.admin-workspace-content');
    await page.click('.admin-parser-schedule__rules summary');
    const scheduleRuleCount = await page.$$eval('.admin-parser-schedule__rules li', elements => elements.length);
    if (scheduleRuleCount !== 2) failures.push(`admin Standard operations [${device}]: schedule rules did not expand (${scheduleRuleCount})`);

    await page.goto(`${BASE}/admin?section=gallery`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-gallery-page .admin-content-row').length === 1);
    const galleryState = await page.evaluate(listState, '.admin-gallery-page');
    const galleryDownloadHref = await page.$eval('.admin-gallery-page .admin-content-actions a', element => element.getAttribute('href') || '');
    if (JSON.stringify(galleryState.headers) !== JSON.stringify(['Арт', 'Раздел', 'Файл', 'Добавлен', 'Действия'])
      || !galleryState.summary.includes('Всего 1') || galleryDownloadHref !== '/favicon-192.png') {
      failures.push(`admin gallery [${device}]: list fixture did not render correctly (${JSON.stringify({ ...galleryState, galleryDownloadHref })})`);
    }
    await page.click('.admin-gallery-page .admin-content-create');
    await waitForSheet('Новый арт');
    await page.click('.admin-content-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.admin-content-form [role="alert"]')?.textContent?.includes('Укажите название арта'));
    await page.type('.admin-content-form input[required]', 'Новый контрольный арт');
    const galleryFileInput = await page.$('.admin-content-form input[type="file"]');
    if (!galleryFileInput) throw new Error('Gallery file input is missing');
    await galleryFileInput.uploadFile(`${process.cwd()}/public/favicon-192.png`);
    await page.waitForFunction(() => document.querySelector('.admin-content-file')?.textContent?.includes('favicon-192.png'));
    const galleryUploadViolationCount = await auditAccessibility(page, `admin gallery upload [${device}]`, '.admin-crm-sheet');
    await page.click('.admin-content-form button[type="submit"]');
    await toastIncludes('Арт добавлен в галерею.');
    await page.waitForFunction(() => !document.querySelector('.admin-crm-sheet'));
    const galleryLayout = await page.evaluate(() => ({
      rows: document.querySelectorAll('.admin-gallery-page .admin-content-row').length,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (galleryLayout.rows !== 1) failures.push(`admin gallery [${device}]: list did not reload after the upload (${galleryLayout.rows})`);
    if (galleryLayout.scrollWidth > galleryLayout.clientWidth + 1) {
      failures.push(`admin gallery [${device}]: horizontal overflow ${galleryLayout.scrollWidth} > ${galleryLayout.clientWidth}`);
    }
    adminState.galleryEmpty = true;
    await page.click('.admin-toast button');
    await page.waitForFunction(() => !document.querySelector('.admin-toast'));
    await page.click('.admin-gallery-page .admin-people-reload');
    await page.waitForFunction(() => document.querySelectorAll('.admin-gallery-page .admin-content-row').length === 0);
    const galleryEmptyState = await page.$eval('.admin-gallery-page .admin-people-empty', element => element.textContent?.trim() || '');
    if (!galleryEmptyState.includes('пока нет артов')) failures.push(`admin gallery [${device}]: empty state is missing`);
    const galleryViolationCount = galleryUploadViolationCount + await auditAccessibility(page, `admin gallery [${device}]`, '.admin-workspace-content');

    await page.goto(`${BASE}/admin?section=boosty`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-boosty-row').length === 2
      && !document.querySelector('.admin-boosty .admin-people-reload')?.disabled);
    const boostyState = await page.evaluate(listState, '.admin-boosty');
    if (boostyState.rows !== 2 || boostyState.chips.join(',') !== '2,1,1,1,1' || !boostyState.status.includes('работает') || !boostyState.summary.includes('Всего 2')) {
      failures.push(`admin Boosty [${device}]: deterministic status, filters or subscriber table did not render (${JSON.stringify(boostyState)})`);
    }
    if (JSON.stringify(boostyState.headers) !== JSON.stringify(['Подписчик', 'Уровень', 'Подписка', 'Доступ на сайте', 'В Telegram-канале', 'Подписан'])
      || JSON.stringify(boostyState.pills) !== JSON.stringify([['Активна', 'Открывает сайт', 'В канале'], ['Не активна', 'Не открывает сайт', 'Нет связки с сайтом']])) {
      failures.push(`admin Boosty [${device}]: table columns or statuses changed (${JSON.stringify(boostyState)})`);
    }
    if (boostyState.searchHeight < 44) failures.push(`admin Boosty [${device}]: search field is below the 44px target (${boostyState.searchHeight})`);
    if (boostyState.scrollWidth > boostyState.clientWidth + 1) {
      failures.push(`admin Boosty [${device}]: horizontal overflow ${boostyState.scrollWidth} > ${boostyState.clientWidth}`);
    }
    await clickChip('.admin-boosty', 'Не активны');
    await page.waitForFunction(() => document.querySelectorAll('.admin-boosty-row').length === 1);
    await page.type('.admin-boosty .admin-people-search input', 'нет такого подписчика');
    await page.waitForFunction(() => document.querySelectorAll('.admin-boosty-row').length === 0);
    const boostyEmptyState = await page.$eval('.admin-boosty .admin-people-empty', element => element.textContent?.trim() || '');
    if (!boostyEmptyState.includes('не найдены')) failures.push(`admin Boosty [${device}]: filtered empty state is missing`);
    const boostyViolationCount = await auditAccessibility(page, `admin Boosty [${device}]`, '.admin-workspace-content');
    adminState.boostyFailure = true;
    await page.click('.admin-boosty .admin-people-reload');
    await page.waitForFunction(() => {
      const text = document.querySelector('.admin-workspace-content')?.textContent || '';
      return text.includes('Boosty API: ошибка') && text.includes('Не удалось загрузить подписчиков Boosty');
    });
    const boostyFailureState = await page.$eval('.admin-workspace-content', element => ({
      text: element.textContent?.replace(/\s+/g, ' ').trim() || '',
      rows: element.querySelectorAll('.admin-boosty-row').length,
      alerts: element.querySelectorAll('[role="alert"]').length,
    }));
    if (boostyFailureState.rows !== 0
      || boostyFailureState.alerts < 1
      || /private|127\.0\.0\.1|token/i.test(boostyFailureState.text)) {
      failures.push(`admin Boosty [${device}]: upstream failure fallback is unsafe or incomplete (${JSON.stringify(boostyFailureState)})`);
    }
    adminState.boostyFailure = false;

    await page.goto(`${BASE}/admin?section=telegram`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-telegram-row').length === 2);
    const telegramState = await page.evaluate(listState, '.admin-telegram');
    if (telegramState.rows !== 2 || telegramState.chips.join(',') !== '2,1,0,1,1,0' || !telegramState.status.includes('настроен') || !telegramState.summary.includes('Всего 2')) {
      failures.push(`admin Telegram [${device}]: deterministic status, filters or account table did not render (${JSON.stringify(telegramState)})`);
    }
    if (JSON.stringify(telegramState.headers) !== JSON.stringify(['Человек', 'Telegram', 'Доступ к сайту', 'VIP-группы'])
      || JSON.stringify(telegramState.pills) !== JSON.stringify([['Доступ подтверждён', 'Есть доступ к сайту'], ['Telegram не привязан', 'Нет доступа к сайту']])) {
      failures.push(`admin Telegram [${device}]: table columns or statuses changed (${JSON.stringify(telegramState)})`);
    }
    if (telegramState.scrollWidth > telegramState.clientWidth + 1) {
      failures.push(`admin Telegram [${device}]: horizontal overflow ${telegramState.scrollWidth} > ${telegramState.clientWidth}`);
    }
    // A Telegram account is a site user: the name opens the same client card as the people list.
    await page.click('.admin-telegram-row .admin-crm-open');
    await page.waitForFunction(() => document.querySelector('.admin-crm-sheet[role="dialog"] h2')?.textContent?.trim() === 'Участник VIP');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.admin-crm-sheet'));
    await clickChip('.admin-telegram', 'Не привязан');
    await page.waitForFunction(() => document.querySelectorAll('.admin-telegram-row').length === 1);
    await page.type('.admin-telegram .admin-people-search input', 'нет такого аккаунта');
    await page.waitForFunction(() => document.querySelectorAll('.admin-telegram-row').length === 0);
    const telegramEmptyState = await page.$eval('.admin-telegram .admin-people-empty', element => element.textContent?.trim() || '');
    if (!telegramEmptyState.includes('не найдены')) failures.push(`admin Telegram [${device}]: filtered empty state is missing`);
    const telegramViolationCount = await auditAccessibility(page, `admin Telegram [${device}]`, '.admin-workspace-content');
    adminState.telegramFailure = true;
    const telegramReloadPoint = await page.$eval('.admin-telegram .admin-people-reload', async element => {
      element.scrollIntoView({ block: 'center', inline: 'center' });
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    const telegramReloadHit = await page.evaluate(point => {
      const button = document.querySelector('.admin-telegram .admin-people-reload');
      const target = document.elementFromPoint(point.x, point.y);
      return Boolean(button && target && (button === target || button.contains(target)));
    }, telegramReloadPoint);
    if (!telegramReloadHit) failures.push(`admin Telegram [${device}]: reload button is obscured after filtering`);
    if (device === 'mobile') await page.touchscreen.tap(telegramReloadPoint.x, telegramReloadPoint.y);
    else await page.mouse.click(telegramReloadPoint.x, telegramReloadPoint.y);
    await page.waitForFunction(() => {
      const text = document.querySelector('.admin-workspace-content')?.textContent || '';
      return text.includes('Не удалось получить данные Telegram') && text.includes('Не удалось загрузить Telegram-аккаунты');
    });
    const telegramFailureState = await page.$eval('.admin-workspace-content', element => ({
      text: element.textContent?.replace(/\s+/g, ' ').trim() || '',
      rows: element.querySelectorAll('.admin-telegram-row').length,
      alerts: element.querySelectorAll('[role="alert"]').length,
    }));
    if (telegramFailureState.rows !== 0
      || telegramFailureState.alerts < 1
      || /private|sqlite|token/i.test(telegramFailureState.text)) {
      failures.push(`admin Telegram [${device}]: storage failure fallback is unsafe or incomplete (${JSON.stringify(telegramFailureState)})`);
    }
    adminState.telegramFailure = false;

    await page.goto(`${BASE}/admin?section=mailing`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-mailing-template-grid button').length === 1);
    await page.waitForFunction(() => document.querySelector('.admin-mailing-preview-stage iframe'));
    await page.screenshot({ path: `${OUT}/admin-mailing-${device}.png`, fullPage: false });
    const mailingInitial = await page.evaluate(() => ({
      stats: [...document.querySelectorAll('.admin-operations-metric-value')].map(element => element.textContent?.trim() || ''),
      campaigns: document.querySelectorAll('.admin-mailing-history > div').length,
      contacts: document.querySelectorAll('.admin-mailing-contacts > div').length,
      previewCount: document.querySelector('.admin-mailing-preview-meta strong')?.textContent?.trim() || '',
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (mailingInitial.stats.join(',') !== '3,2,1,1' || mailingInitial.campaigns !== 1 || mailingInitial.contacts !== 1 || mailingInitial.previewCount !== '3') {
      failures.push(`admin mailing [${device}]: KPI, preview, history or contacts fixture did not render`);
    }
    if (mailingInitial.scrollWidth > mailingInitial.clientWidth + 1) {
      failures.push(`admin mailing [${device}]: horizontal overflow ${mailingInitial.scrollWidth} > ${mailingInitial.clientWidth}`);
    }
    await page.click('.admin-mailing-template-grid button');
    await page.waitForFunction(() => document.querySelector('.admin-mailing-field input')?.value === 'Новая статья Manacost');
    await page.click('.admin-mailing-preview-toolbar fieldset button:last-child');
    const mobilePreviewSelected = await page.$eval('.admin-mailing-preview-stage', element => element.classList.contains('is-mobile'));
    if (!mobilePreviewSelected) failures.push(`admin mailing [${device}]: mobile preview mode did not activate`);
    await page.evaluate(() => { window.confirm = () => true; });
    await page.click('.admin-mailing-actions button:nth-child(2)');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Тестовое письмо принято'));
    await page.click('.admin-mailing-actions button:nth-child(3)');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Рассылка поставлена в очередь'));
    await page.waitForFunction(() => document.querySelectorAll('.admin-mailing-history > div').length === 2);
    const mailingViolationCount = await auditAccessibility(page, `admin mailing [${device}]`, '.admin-workspace-content');

    await page.goto(`${BASE}/admin?section=contests`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.contest-entry-row').length === 2);
    await page.screenshot({ path: `${OUT}/admin-contests-${device}.png`, fullPage: false });
    const contestsState = await page.evaluate(() => ({
      summaryButtons: document.querySelectorAll('.admin-contest-summary-grid button').length,
      selectedTitle: document.querySelector('.admin-selected-contest h3')?.textContent?.trim() || '',
      entries: document.querySelectorAll('.contest-entry-row').length,
      disabledEntries: document.querySelectorAll('.contest-entry-row input:disabled').length,
      dangerButton: (() => {
        const element = document.querySelector('.admin-contest-detail .admin-danger-button');
        if (!(element instanceof HTMLButtonElement)) return null;
        const style = getComputedStyle(element);
        return {
          borderColor: style.borderColor,
          color: style.color,
          backgroundColor: style.backgroundColor,
        };
      })(),
      viewSwitch: (() => {
        const element = document.querySelector('.admin-view-switch');
        if (!(element instanceof HTMLElement)) return null;
        const style = getComputedStyle(element);
        return {
          display: style.display,
          width: element.getBoundingClientRect().width,
          buttons: element.querySelectorAll('button').length,
        };
      })(),
      operationsHeaderWidth: document.querySelector('.admin-operations-header')?.getBoundingClientRect().width || 0,
      workspaceWidth: document.querySelector('.admin-workspace-content')?.getBoundingClientRect().width || 0,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (contestsState.summaryButtons !== 6 || contestsState.selectedTitle !== 'Контрольный конкурс' || contestsState.entries !== 2 || contestsState.disabledEntries !== 1) {
      failures.push(`admin contests [${device}]: summary, selection or entries fixture did not render`);
    }
    if (contestsState.scrollWidth > contestsState.clientWidth + 1) {
      failures.push(`admin contests [${device}]: horizontal overflow ${contestsState.scrollWidth} > ${contestsState.clientWidth}`);
    }
    if (contestsState.operationsHeaderWidth < contestsState.workspaceWidth * 0.92) {
      failures.push(`admin contests [${device}]: operations header does not span the workspace (${contestsState.operationsHeaderWidth} < ${contestsState.workspaceWidth})`);
    }
    if (!contestsState.dangerButton
      || contestsState.dangerButton.borderColor !== 'rgb(226, 168, 168)'
      || contestsState.dangerButton.color !== 'rgb(179, 45, 46)'
      || contestsState.dangerButton.backgroundColor !== 'rgb(255, 247, 247)') {
      failures.push(`admin contests [${device}]: danger action lost its owned visual state (${JSON.stringify(contestsState.dangerButton)})`);
    }
    if (!contestsState.viewSwitch
      || contestsState.viewSwitch.display !== 'flex'
      || contestsState.viewSwitch.buttons !== 2
      || contestsState.viewSwitch.width > 360) {
      failures.push(`admin contests [${device}]: view switch lost its compact owned layout (${JSON.stringify(contestsState.viewSwitch)})`);
    }
    await page.click('.contest-entry-row:not(.is-disabled) input[type="checkbox"]');
    await page.waitForFunction(() => document.querySelector('.admin-winner-publish button')?.disabled === false);
    await page.evaluate(() => { window.confirm = () => true; });
    await page.click('.admin-winner-publish button');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Победители опубликованы.'));
    await page.waitForFunction(() => document.querySelector('.admin-selected-contest .admin-status-badge')?.textContent?.includes('Завершен'));

    await page.click('.admin-form-actions .contest-secondary-button');
    await page.waitForFunction(() => document.querySelector('.admin-contest-form h2')?.textContent?.includes('Редактирование'));
    const contestEditorState = await page.evaluate(() => ({
      title: document.querySelector('.admin-contest-form input:not([type="datetime-local"]):not([type="file"])')?.value || '',
      previewTitle: document.querySelector('.admin-contest-preview-card h3')?.textContent?.trim() || '',
    }));
    if (contestEditorState.title !== 'Контрольный конкурс' || contestEditorState.previewTitle !== 'Контрольный конкурс') {
      failures.push(`admin contests [${device}]: edit action did not populate form and preview`);
    }
    await replaceControlledInputValue(page, '.admin-contest-section:first-of-type input', 'Контрольный конкурс — обновлён');
    await page.click('.admin-contest-submit-row button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Конкурс сохранен.'));
    await page.goto(`${BASE}/admin?section=contests`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-contest-manage-card', { timeout: 20_000 });
    await page.waitForFunction(() => [...document.querySelectorAll('.admin-contest-list button strong')]
      .some(element => element.textContent?.trim() === 'Контрольный конкурс — обновлён'));

    await page.click('.admin-operations-actions .admin-view-switch button:last-child');
    await page.waitForFunction(() => document.querySelector('.admin-contest-form h2')?.textContent?.trim() === 'Новый конкурс');
    const contestMainInputs = await page.$$('.admin-contest-section:first-of-type input');
    if (contestMainInputs.length < 2) throw new Error('Contest title and prize inputs are missing');
    await contestMainInputs[0].type('Новый QA конкурс');
    await contestMainInputs[1].type('QA приз');
    await page.click('.admin-contest-submit-row button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Конкурс сохранен.'));
    await page.goto(`${BASE}/admin?section=contests`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-contest-manage-card', { timeout: 20_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-contest-list > div').length === 2);
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.admin-contest-list button')]
        .find(element => element.querySelector('strong')?.textContent?.trim() === 'Новый QA конкурс');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Created contest is missing from manager');
      button.click();
    });
    await page.waitForFunction(() => document.querySelector('.admin-selected-contest h3')?.textContent?.trim() === 'Новый QA конкурс');
    await page.evaluate(() => { window.confirm = () => true; });
    await page.click('.admin-contest-detail .admin-danger-button');
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Конкурс удален.'));
    await page.waitForFunction(() => document.querySelectorAll('.admin-contest-list > div').length === 1);

    await page.click('.admin-contest-summary-grid button:nth-child(6)');
    await page.waitForFunction(() => document.querySelectorAll('.admin-contest-list button').length === 0);
    const contestEmptyState = await page.$eval('.admin-contest-list [role="status"]', element => element.textContent?.trim() || '');
    if (!contestEmptyState.includes('нет')) failures.push(`admin contests [${device}]: filtered empty state is missing`);
    const contestsViolationCount = await auditAccessibility(page, `admin contests [${device}]`, '.admin-workspace-content');
    adminState.contestReadFailure = true;
    await page.goto(`${BASE}/admin?section=contests`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelector('.admin-toast')?.textContent?.includes('Не удалось загрузить конкурсы'));
    const contestReadFailureState = await page.$eval('.admin-workspace-content', element => ({
      text: element.textContent?.replace(/\s+/g, ' ').trim() || '',
      contests: element.querySelectorAll('.admin-contest-list > div').length,
    }));
    if (contestReadFailureState.contests !== 0 || /private|sqlite|token/i.test(contestReadFailureState.text)) {
      failures.push(`admin contests [${device}]: storage failure fallback is unsafe or incomplete (${JSON.stringify(contestReadFailureState)})`);
    }
    adminState.contestReadFailure = false;

    await page.goto(`${BASE}/admin?section=users`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-people-row').length === 2);
    await page.screenshot({ path: `${OUT}/admin-users-${device}.png`, fullPage: false });
    const usersState = await page.evaluate(() => {
      const text = element => element?.textContent?.replace(/\s+/g, ' ').trim() || '';
      const rows = [...document.querySelectorAll('.admin-people-row')];
      const contacts = rows[0]?.querySelector('.admin-people-contacts');
      const pill = rows[0]?.querySelector('.admin-crm-pill');
      const menuWrap = rows[0]?.querySelector('.contest-user-action-menu-wrap');
      return {
        rows: rows.length,
        summary: text(document.querySelector('.admin-people-summary')),
        headers: [...document.querySelectorAll('.admin-people-table thead th')].map(text),
        access: rows.map(row => text(row.querySelector('.admin-crm-pill'))),
        pillBackground: pill ? getComputedStyle(pill).backgroundColor : '',
        searchHeight: document.querySelector('.admin-people-search')?.getBoundingClientRect().height ?? 0,
        segmentPressed: text(document.querySelector('.admin-crm-segment[aria-pressed="true"]')),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        contactsText: text(contacts),
        contactsRight: contacts?.getBoundingClientRect().right ?? 0,
        tableRight: document.querySelector('.admin-people-table')?.getBoundingClientRect().right ?? 0,
        menuWrapPosition: menuWrap ? getComputedStyle(menuWrap).position : '',
      };
    });
    if (usersState.rows !== 2 || !usersState.summary.includes('Всего 2') || !usersState.segmentPressed.startsWith('Все')) {
      failures.push(`admin users [${device}]: deterministic people list did not render (${JSON.stringify(usersState)})`);
    }
    if (JSON.stringify(usersState.headers.slice(0, 5)) !== JSON.stringify(['Человек', 'Доступ', 'Контакты', 'Активность', 'Теги'])) {
      failures.push(`admin users [${device}]: table columns changed (${JSON.stringify(usersState.headers)})`);
    }
    if (JSON.stringify(usersState.access) !== JSON.stringify(['Подписка', 'Заблокирован']) || ['', 'rgba(0, 0, 0, 0)'].includes(usersState.pillBackground)) {
      failures.push(`admin users [${device}]: access status is missing or unstyled (${JSON.stringify(usersState)})`);
    }
    if (usersState.searchHeight < 44) failures.push(`admin users [${device}]: search field is below the 44px target (${usersState.searchHeight})`);
    if (usersState.scrollWidth > usersState.clientWidth + 1) {
      failures.push(`admin users [${device}]: horizontal overflow ${usersState.scrollWidth} > ${usersState.clientWidth}`);
    }
    if (!usersState.contactsText.includes('hearthpulse.community.manager.with.a.long.address@example.test') || usersState.contactsRight > usersState.tableRight + 1) {
      failures.push(`admin users [${device}]: long contact details are hidden or overflow the table (${JSON.stringify(usersState)})`);
    }
    if (usersState.menuWrapPosition !== 'relative') failures.push(`admin users [${device}]: action menu lost its anchor (${usersState.menuWrapPosition})`);

    // The person's name opens the client card as a modal sheet and returns focus when it closes.
    await page.click('.admin-people-row .admin-crm-open');
    await page.waitForFunction(() => document.querySelector('.admin-crm-sheet[role="dialog"] h2')?.textContent?.trim() === 'Первый пользователь');
    await page.waitForSelector('.admin-crm-timeline li', { timeout: 20_000 });
    const cardState = await page.evaluate(() => ({
      focused: document.activeElement?.getAttribute('aria-label') || '',
      sections: [...document.querySelectorAll('.admin-crm-sheet .admin-crm-section h3')].map(element => element.textContent?.trim() || ''),
      referral: [...document.querySelectorAll('.admin-crm-sheet dd')].some(element => element.textContent?.includes('QA campaign')),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }));
    if (cardState.focused !== 'Закрыть карточку' || cardState.overflow || !cardState.referral
      || JSON.stringify(cardState.sections) !== JSON.stringify(['Доступ', 'Теги', 'Заметки', 'Аккаунты и контакты', 'История'])) {
      failures.push(`admin users [${device}]: client card did not open correctly (${JSON.stringify(cardState)})`);
    }
    const cardViolationCount = await auditAccessibility(page, `admin client card [${device}]`, '.admin-crm-sheet');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.admin-crm-sheet'));
    const cardFocusRestored = await page.evaluate(() => document.activeElement?.classList.contains('admin-crm-open') === true);
    if (!cardFocusRestored) failures.push(`admin users [${device}]: closing the client card did not restore focus to the name`);
    console.log(`✓ admin client card [${device}] open + axe (${cardViolationCount} violations) + focus restore`);

    await page.click('.contest-user-menu-trigger');
    await page.waitForSelector('.contest-user-menu[role="menu"]', { visible: true });
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'menuitem');
    const menuVisualState = await page.evaluate(() => {
      const firstLabel = document.querySelector('.contest-user-menu button > span');
      const firstHint = firstLabel?.querySelector('small');
      const divider = document.querySelector('.contest-user-menu-divider');
      const labelStyle = firstLabel ? getComputedStyle(firstLabel) : null;
      const hintStyle = firstHint ? getComputedStyle(firstHint) : null;
      const dividerStyle = divider ? getComputedStyle(divider) : null;
      return {
        labelDisplay: labelStyle?.display || '',
        labelColor: labelStyle?.color || '',
        hintDisplay: hintStyle?.display || '',
        hintColor: hintStyle?.color || '',
        dividerDisplay: dividerStyle?.display || '',
        dividerHeight: divider?.getBoundingClientRect().height || 0,
        dividerBackground: dividerStyle?.backgroundColor || '',
        dividerPadding: dividerStyle?.padding || '',
      };
    });
    if (menuVisualState.labelDisplay !== 'block'
      || menuVisualState.labelColor !== 'rgb(36, 56, 74)'
      || menuVisualState.hintDisplay !== 'block'
      || menuVisualState.hintColor !== 'rgb(82, 96, 109)'
      || menuVisualState.dividerDisplay !== 'block'
      || menuVisualState.dividerHeight !== 1
      || menuVisualState.dividerBackground !== 'rgb(227, 233, 239)'
      || menuVisualState.dividerPadding !== '0px') {
      failures.push(`admin users [${device}]: menu visual ownership changed (${JSON.stringify(menuVisualState)})`);
    }
    const obscuredTriggerState = await page.$$eval('.contest-user-menu-trigger[aria-expanded="false"]', triggers => (
      triggers.map(trigger => getComputedStyle(trigger).visibility)
    ));
    if (obscuredTriggerState.some(visibility => visibility !== 'hidden')) {
      failures.push(`admin users [${device}]: background menu triggers remain exposed below the open popover`);
    }
    await page.keyboard.press('ArrowDown');
    const focusedMenuItem = await page.evaluate(() => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim() || '');
    if (!focusedMenuItem.includes('Сделать администратором')) {
      failures.push(`admin users [${device}]: ArrowDown did not move focus to the next menu action`);
    }
    const usersViolationCount = await auditAccessibility(page, `admin users menu [${device}]`, '.admin-workspace-content');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.contest-user-menu'));
    const focusRestored = await page.evaluate(() => document.activeElement?.classList.contains('contest-user-menu-trigger') === true);
    if (!focusRestored) failures.push(`admin users [${device}]: Escape did not restore focus to the action trigger`);
    await page.evaluate(() => { window.confirm = () => true; });
    for (const actionText of ['Дать полный доступ', 'Сделать администратором', 'Заблокировать']) {
      console.log(`→ admin users [${device}] ${actionText}`);
      await page.click('.admin-people-row:first-child .contest-user-menu-trigger');
      await page.waitForSelector('.contest-user-menu[role="menu"]', { visible: true });
      await page.evaluate(text => {
        const button = [...document.querySelectorAll('.contest-user-menu button[role="menuitem"]')]
          .find(element => element.textContent?.includes(text));
        if (!(button instanceof HTMLButtonElement)) throw new Error(`Missing user action: ${text}`);
        button.click();
      }, actionText);
      if (actionText === 'Дать полный доступ') {
        await page.waitForSelector('.admin-access-dialog[role="dialog"]', { visible: true });
        await page.select('.admin-access-dialog select', '30');
        await page.click('.admin-access-dialog button[type="submit"]');
      }
      await page.waitForFunction(text => {
        const row = document.querySelector('.admin-people-row:first-child');
        if (!row) return false;
        if (text === 'Дать полный доступ') return row.textContent?.includes('выдан вручную');
        if (text === 'Сделать администратором') return row.textContent?.includes('администратор');
        return row.querySelector('.admin-crm-pill')?.textContent?.includes('Заблокирован');
      }, {}, actionText);
      await page.waitForFunction(() => !document.querySelector('.contest-user-menu'));
      await page.waitForFunction(() => !document.querySelector('.contest-user-menu-trigger')?.hasAttribute('disabled'));
      console.log(`✓ admin users [${device}] ${actionText}`);
    }
    console.log(`→ admin users [${device}] persistence reload`);
    await page.goto(`${BASE}/admin?section=users`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForFunction(() => document.querySelectorAll('.admin-people-row').length === 2);
    const persistedUser = await page.$eval('.admin-people-row:first-child', element => element.textContent?.replace(/\s+/g, ' ').trim() || '');
    if (!persistedUser.includes('администратор') || !persistedUser.includes('Заблокирован') || !persistedUser.includes('ручной доступ сохранён')) {
      failures.push(`admin users [${device}]: role/block/manual-access mutations did not persist after navigation`);
    }
    console.log(`✓ admin users [${device}] persistence reload`);

    const previouslyUncoveredSections = [
      ['fun-decks', 'Фановые колоды', '.admin-standard-operations', '.admin-fun-decks__stats strong', '0'],
      ['api-keys', 'Public API', '.admin-api-keys', '.admin-api-key-empty', 'Ключей пока нет'],
      ['referrals', 'Реферальная ссылка', '.admin-referral-layout', '.admin-referral-row strong', 'QA campaign'],
    ];
    let previouslyUncoveredViolationCount = 0;
    for (const [section, heading, selector, loadedSelector, loadedText] of previouslyUncoveredSections) {
      console.log(`→ admin ${section} [${device}]`);
      await page.goto(`${BASE}/admin?section=${section}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForFunction(expectedHeading => (
        document.querySelector('#admin-section-title')?.textContent?.trim() === expectedHeading
      ), {}, heading);
      await page.waitForSelector(selector, { timeout: 20_000 });
      await page.waitForFunction((readySelector, expectedText) => {
        const workspace = document.querySelector('.admin-workspace-content');
        const ready = document.querySelector(readySelector);
        return ready?.textContent?.includes(expectedText)
          && !workspace?.querySelector('[aria-busy="true"]');
      }, { timeout: 20_000 }, loadedSelector, loadedText);
      if (section === 'referrals') await page.screenshot({ path: `${OUT}/admin-referrals-${device}.png`, fullPage: false });
      const sectionState = await page.evaluate(expectedSection => ({
        section: new URL(window.location.href).searchParams.get('section'),
        content: document.querySelector('.admin-workspace-content')?.textContent?.trim() || '',
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        // `next dev` always mounts its portal for the indicator; only an open error dialog counts.
        overlay: Boolean(document.querySelector('nextjs-portal')?.shadowRoot?.querySelector('[data-nextjs-dialog-overlay]')),
        error: document.querySelector('.admin-workspace-content [role="alert"]')?.textContent?.trim() || '',
        busy: Boolean(document.querySelector('.admin-workspace-content [aria-busy="true"]')),
      }), section);
      if (sectionState.section !== section || !sectionState.content || sectionState.overflow
        || sectionState.overlay || sectionState.error || sectionState.busy) {
        failures.push(`admin ${section} [${device}]: section did not mount safely (${JSON.stringify(sectionState)})`);
      }
      previouslyUncoveredViolationCount += await auditAccessibility(
        page,
        `admin ${section} [${device}]`,
        '.admin-workspace-content',
      );
      console.log(`✓ admin ${section} [${device}]`);
    }

    for (const removedSection of ['analytics', 'arena-synergies']) {
      await page.goto(`${BASE}/admin?section=${removedSection}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForFunction(() => document.querySelector('#admin-section-title')?.textContent?.trim() === 'Центр управления');
      const removedSectionState = await page.evaluate(section => ({
        section: new URL(window.location.href).searchParams.get('section'),
        staleNavigation: Boolean(document.querySelector(`[data-section="${section}"]`)),
      }), removedSection);
      if (removedSectionState.section !== 'dashboard' || removedSectionState.staleNavigation) {
        failures.push(`admin removed section ${removedSection} [${device}]: did not fall back to dashboard (${JSON.stringify(removedSectionState)})`);
      }
    }

    await page.goto(`${BASE}/?login`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.account-dashboard .account-plan--active .account-access__tile', { timeout: 20_000 });
    const profileState = await page.evaluate(() => {
      const arenaMainStyle = getComputedStyle(document.querySelector('.arena-main'));
      const arenaContent = document.querySelector('.arena-content.arena-content-open');
      const arenaContentStyle = getComputedStyle(arenaContent);
      const profilePlaqueStyle = getComputedStyle(arenaContent, '::before');
      const header = document.querySelector('.account-hero');
      const controls = [...document.querySelectorAll('.account-dashboard :is(a, button, input, select, summary)')]
        .filter(control => control.getClientRects().length > 0 && control.getAttribute('type') !== 'checkbox');
      return {
        title: document.title,
        headings: [...document.querySelectorAll('h1')].map(heading => heading.id),
        headerBackground: header ? getComputedStyle(header).backgroundColor : '',
        openSections: document.querySelectorAll('a.account-access__tile').length,
        // The sign-out stands apart, in the plate's corner.
        publicProfileActions: [...document.querySelectorAll('.account-hero .identity-plate__actions > :is(a, button)')]
          .map(action => action.textContent.trim()),
        signOut: [...document.querySelectorAll('.account-hero .account-logout')].map(action => action.textContent.trim()),
        contactsVisible: Boolean(document.querySelector('#account-settings input#account-telegram')?.getClientRects().length),
        smallControls: controls.filter(control => control.getBoundingClientRect().height < 40)
          .map(control => (control.textContent || control.getAttribute('aria-label') || control.tagName).trim().slice(0, 40)),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        routeShell: {
          mainPadding: arenaMainStyle.padding,
          contentMaxWidth: arenaContentStyle.maxWidth,
          contentPadding: arenaContentStyle.padding,
          plaqueContent: profilePlaqueStyle.content,
          plaqueBackground: profilePlaqueStyle.backgroundImage,
        },
      };
    });
    if (profileState.title !== 'Личный кабинет — HearthPulse'
      || profileState.headings.join() !== 'account-title'
      || profileState.headerBackground !== 'rgb(21, 24, 29)'
      || profileState.openSections < 1
      || profileState.publicProfileActions.join('|') !== 'Моя статистика|Мой профиль|Поделиться'
      || profileState.signOut.join('|') !== 'Выйти'
      || profileState.contactsVisible !== true
      || profileState.smallControls.length > 0
      || profileState.scrollWidth > profileState.clientWidth + 1) {
      failures.push(`profile [${device}]: account layout, access or targets regressed (${JSON.stringify(profileState)})`);
    }
    if (device === 'mobile' && (profileState.routeShell.mainPadding !== '0px'
      || profileState.routeShell.contentMaxWidth !== '1331.1px'
      || profileState.routeShell.contentPadding !== '24px 17.55px 56px')) {
      failures.push(`profile [${device}]: responsive route shell changed (${JSON.stringify(profileState.routeShell)})`);
    }
    if (profileState.routeShell.plaqueContent !== 'none' || profileState.routeShell.plaqueBackground !== 'none') {
      failures.push(`profile [${device}]: retired profile plaque returned (${JSON.stringify(profileState.routeShell)})`);
    }
    const profileTourViolationCount = await auditPageTour(page, {
      label: `profile [${device}]`,
      minSteps: 5,
      mobile: device === 'mobile',
    });
    await page.click('#account-settings button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.account-message--ok')?.textContent?.includes('Профиль обновлен.'));
    const accountMessage = selector => page.$eval(selector, element => {
      const rect = element.getBoundingClientRect();
      return {
        role: element.getAttribute('role'),
        color: getComputedStyle(element).color,
        edge: getComputedStyle(element).borderLeftColor,
        inViewport: rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth,
        onTop: element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)),
      };
    });
    const successMessage = await accountMessage('.account-message--ok');
    if (successMessage.role !== 'status' || successMessage.color !== 'rgb(231, 233, 236)' || successMessage.edge !== 'rgb(76, 199, 100)' || !successMessage.inViewport || !successMessage.onTop) {
      failures.push(`profile [${device}]: save confirmation is not a visible status (${JSON.stringify(successMessage)})`);
    }
    adminState.profileSaveFailure = true;
    await page.click('#account-settings button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.account-message--err')?.textContent?.includes('Контрольная ошибка сохранения'));
    const errorMessage = await accountMessage('.account-message--err');
    if (errorMessage.role !== 'alert' || errorMessage.color !== 'rgb(231, 233, 236)' || errorMessage.edge !== 'rgb(255, 111, 102)' || !errorMessage.inViewport || !errorMessage.onTop) {
      failures.push(`profile [${device}]: save error is not a visible alert (${JSON.stringify(errorMessage)})`);
    }
    adminState.profileSaveFailure = false;
    // The error stays until closed, so the floating message is audited too.
    const profileViolationCount = await auditAccessibility(page, `profile [${device}]`, '.account-dashboard')
      + await auditAccessibility(page, `profile message [${device}]`, '.account-message');
    await page.screenshot({ path: `${OUT}/profile-${device}.png`, fullPage: false });

    if (runtimeErrors.length) failures.push(`admin dashboard [${device}]: ${runtimeErrors.join(' | ')}`);
    await page.screenshot({ path: `${OUT}/admin-dashboard-${device}.png`, fullPage: false });
    console.log(`✓ all 16 admin sections plus profile [${device}] interactions + axe (${violationCount + articlesViolationCount + translationsViolationCount + mechanicTranslationsViolationCount + standardOpsViolationCount + galleryViolationCount + boostyViolationCount + telegramViolationCount + mailingViolationCount + contestsViolationCount + usersViolationCount + previouslyUncoveredViolationCount + profileViolationCount + profileTourViolationCount} violations)`);
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      body: document.body?.innerText.slice(0, 320).replace(/\s+/g, ' ') || 'empty body',
      stats: [...document.querySelectorAll('.admin-stat-grid > div')].map(element => ({
        value: element.querySelector('strong')?.textContent?.trim() || '',
        detail: element.querySelector('small')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      })),
      url: window.location.href,
    })).catch(() => ({ body: 'unavailable body', stats: [], url: page.url() }));
    failures.push(`admin dashboard [${device}]: ${error.message}; runtime: ${runtimeErrors.join(' | ') || 'none'}; state: ${JSON.stringify(diagnostic)}`);
  } finally {
    await page.close();
  }
}

// The parser remains available to administrators on narrow phones.
for (const width of [320, 430]) {
  const page = await createQaPage();
  const runtimeErrors = collectRuntimeErrors(page);
  await page.setViewport({ width, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mockApplicationApi(page, { authenticated: true, admin: true, adminState: {} });
  try {
    await page.goto(`${BASE}/admin?section=standard-data`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-parser-control', { timeout: 20_000 });
    await page.waitForSelector('.admin-parser-audit__entry', { timeout: 20_000 });
    // Audit and schedule load independently; an audit entry does not mean schedule controls are ready.
    await page.waitForSelector('.admin-parser-schedule__rules summary', { visible: true, timeout: 20_000 });
    await page.waitForSelector('.admin-parser-schedule__state', { visible: true, timeout: 20_000 });
    await page.click('.admin-parser-audit__details summary');
    const parserControlNarrowState = await page.evaluate(() => {
      const root = document.querySelector('.admin-parser-control');
      const reasonInput = document.querySelector('.admin-parser-run-actions input');
      const scheduleSummary = document.querySelector('.admin-parser-schedule__rules summary');
      const scheduleState = document.querySelector('.admin-parser-schedule__state');
      const auditSummary = document.querySelector('.admin-parser-audit__details summary');
      return {
        rootOverflow: (root?.scrollWidth ?? 0) > (root?.clientWidth ?? 0) + 1,
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        reasonInputFontSize: reasonInput ? parseFloat(getComputedStyle(reasonInput).fontSize) : 0,
        scheduleSummaryHeight: scheduleSummary?.getBoundingClientRect().height ?? 0,
        scheduleStateText: scheduleState?.textContent?.trim() ?? '',
        auditSummaryHeight: auditSummary?.getBoundingClientRect().height ?? 0,
      };
    });
    if (parserControlNarrowState.rootOverflow || parserControlNarrowState.documentOverflow
      || parserControlNarrowState.reasonInputFontSize < 16 || parserControlNarrowState.scheduleSummaryHeight < 44
      || parserControlNarrowState.auditSummaryHeight < 44 || parserControlNarrowState.scheduleStateText !== 'Активен') {
      failures.push(`admin parser control [${width}px]: mobile containment or touch inputs regressed (${JSON.stringify(parserControlNarrowState)})`);
    }
    await auditAccessibility(page, `admin parser control narrow ${width}px`, '.admin-parser-control');
    await page.screenshot({ path: `${OUT}/admin-parser-control-${width}px.png`, fullPage: false });
    if (runtimeErrors.length) failures.push(`admin parser control [${width}px]: ${runtimeErrors.join(' | ')}`);
    console.log(`✓ Admin parser control mobile adaptation [${width}px] interactions + axe`);
  } catch (error) {
    failures.push(`Admin parser control mobile adaptation [${width}px]: ${error.message}`);
  } finally {
    await page.close();
  }
}

// Reflow and operating-system accessibility modes. A 640 CSS-pixel viewport
// is the layout width of a 1280-pixel desktop viewport at 200% zoom.
{
  const page = await createQaPage();
  await page.setViewport({ width: 640, height: 900, deviceScaleFactor: 2 });
  await mockApplicationApi(page, { authenticated: true, admin: true, adminState: {} });
  const client = await page.createCDPSession();
  try {
    await client.send('Emulation.setEmulatedMedia', {
      media: 'screen',
      features: [
        { name: 'forced-colors', value: 'active' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    });
    await page.goto(`${BASE}/faq`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await waitForMeaningfulPage(page, 'Частые вопросы');
    await page.waitForSelector('.faq-page__questions details');
    await page.focus('.arena-skip-link');
    const state = await page.evaluate(() => {
      const skip = document.querySelector('.arena-skip-link');
      const style = getComputedStyle(skip);
      return {
        forcedColors: matchMedia('(forced-colors: active)').matches,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        transitionSeconds: Math.max(...style.transitionDuration.split(',').map(value => parseFloat(value) || 0)),
        focusOutlineWidth: parseFloat(style.outlineWidth) || 0,
        focusOutlineStyle: style.outlineStyle,
      };
    });
    if (!state.forcedColors || !state.reducedMotion) failures.push('accessibility media: Chromium did not activate the requested modes');
    if (state.scrollWidth > state.clientWidth + 1) failures.push(`200% reflow: horizontal overflow ${state.scrollWidth} > ${state.clientWidth}`);
    if (state.transitionSeconds > 0.001) failures.push(`reduced motion: skip-link transition still lasts ${state.transitionSeconds}s`);
    if (state.focusOutlineWidth < 2 || state.focusOutlineStyle === 'none') failures.push('forced colors: focused skip link has no durable outline');
    const violationCount = await auditAccessibility(page, '/faq [200% reflow + forced colors + reduced motion]');
    await page.goto(`${BASE}/admin?section=standard-data`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-parser-control', { timeout: 20_000 });
    await page.waitForSelector('.admin-parser-audit__entry', { timeout: 20_000 });
    // The schedule panel loads independently of the audit log.
    await page.waitForSelector('.admin-parser-schedule__state', { timeout: 20_000 });
    await page.click('.admin-parser-audit__details summary');
    const parserControlReflow = await page.evaluate(() => {
      const root = document.querySelector('.admin-parser-control');
      const reasonInput = document.querySelector('.admin-parser-run-actions input');
      const scheduleSummary = document.querySelector('.admin-parser-schedule__rules summary');
      const scheduleState = document.querySelector('.admin-parser-schedule__state');
      const auditSummary = document.querySelector('.admin-parser-audit__details summary');
      return {
        rootOverflow: (root?.scrollWidth ?? 0) > (root?.clientWidth ?? 0) + 1,
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        reasonInputFontSize: reasonInput ? parseFloat(getComputedStyle(reasonInput).fontSize) : 0,
        scheduleSummaryHeight: scheduleSummary?.getBoundingClientRect().height ?? 0,
        scheduleStateText: scheduleState?.textContent?.trim() ?? '',
        auditSummaryHeight: auditSummary?.getBoundingClientRect().height ?? 0,
      };
    });
    if (parserControlReflow.rootOverflow || parserControlReflow.documentOverflow
      || parserControlReflow.reasonInputFontSize < 16 || parserControlReflow.scheduleSummaryHeight < 44
      || parserControlReflow.auditSummaryHeight < 44 || parserControlReflow.scheduleStateText !== 'Активен') {
      failures.push(`admin parser control [200% reflow]: containment or touch inputs regressed (${JSON.stringify(parserControlReflow)})`);
    }
    await auditAccessibility(page, 'admin parser control [200% reflow + forced colors + reduced motion]', '.admin-parser-control');
    console.log(`✓ 200% reflow, forced colors and reduced motion (${violationCount} axe violations)`);
  } catch (error) {
    failures.push(`accessibility media and reflow: ${error.message}`);
  } finally {
    await client.detach().catch(() => {});
    await page.close();
  }
}

// Public auth keeps one material owner across login, registration and reset.
for (const [device, viewport] of [
  ['desktop', { width: 1280, height: 800, deviceScaleFactor: 1 }],
  ['mobile', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
]) {
  const page = await createQaPage();
  const runtimeErrors = collectRuntimeErrors(page);
  await page.setViewport(viewport);
  await mockApplicationApi(page, { authenticated: false });
  try {
    await page.goto(`${BASE}/?login`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.login-card', { visible: true, timeout: 20_000 });
    await page.waitForSelector('.login-provider-grid', { visible: true, timeout: 10_000 });
    const loginState = await page.evaluate(() => {
      const card = document.querySelector('.login-card');
      const input = document.querySelector('.login-field input');
      // Links inside the legal sentence are inline text links, exempt from target size.
      const actionable = [...document.querySelectorAll('.login-card :is(button, a)')]
        .filter(element => !element.closest('.login-legal'));
      const socialProviders = [...document.querySelectorAll('.login-provider')];
      const cardStyle = getComputedStyle(card);
      return {
        headings: [...document.querySelectorAll('h1')].map(heading => heading.textContent?.trim() || ''),
        background: cardStyle.backgroundColor,
        radius: cardStyle.borderRadius,
        inputHeight: input.getBoundingClientRect().height,
        smallestAction: Math.min(...actionable.map(element => element.getBoundingClientRect().height)),
        inlineOwners: document.querySelectorAll('.login-page [style]').length,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        labelledFields: [...document.querySelectorAll('.login-field')].every(label => Boolean(label.querySelector(':scope > span'))),
        socialProviderCount: socialProviders.length,
        socialProvidersLabelled: socialProviders.every(provider => provider.textContent?.trim()
          && provider.getBoundingClientRect().height >= 44),
        socialIconsLoaded: socialProviders.every(provider => {
          const icon = provider.querySelector('img');
          return icon?.complete && icon.naturalWidth > 0;
        }),
        legalLinks: [...document.querySelectorAll('.login-legal a')].map(link => link.getAttribute('href')).join(),
      };
    });
    loginState.stylesheetLoaded = (await loadedCssOwners(page)).loginPanel;
    if (!loginState.stylesheetLoaded
      || loginState.headings.join('|') !== 'Вход в HearthPulse'
      || loginState.background !== LOGIN_CARD_BACKGROUND[device]
      || loginState.radius !== '8px'
      || loginState.inputHeight < 48
      || loginState.smallestAction < 44
      || loginState.inlineOwners !== 0
      || loginState.horizontalOverflow
      || !loginState.labelledFields
      || loginState.socialProviderCount !== 5
      || !loginState.socialProvidersLabelled
      || !loginState.socialIconsLoaded
      || loginState.legalLinks !== '/terms/,/privacy/') {
      failures.push(`public auth [${device}]: material or geometry changed (${JSON.stringify(loginState)})`);
    }

    await page.evaluate(() => [...document.querySelectorAll('.login-mode-tab')]
      .find(button => button.textContent?.includes('Регистрация'))?.click());
    await page.waitForSelector('.login-consent');
    const registrationState = await page.evaluate(() => ({
      title: document.querySelector('h1')?.textContent?.trim() || '',
      name: Boolean(document.querySelector('input[autocomplete="name"]')),
      country: Boolean(document.querySelector('.login-field select')),
      consentHeight: document.querySelector('.login-consent')?.getBoundingClientRect().height || 0,
      // The newsletter is an optional choice, never a condition of registration.
      consentRequired: Boolean(document.querySelector('.login-consent input')?.required),
      consentChecked: Boolean(document.querySelector('.login-consent input')?.checked),
      activeMode: document.querySelector('.login-mode-tab[aria-pressed="true"]')?.textContent?.trim() || '',
    }));
    if (registrationState.title !== 'Регистрация в HearthPulse' || !registrationState.name || !registrationState.country
      || registrationState.consentHeight < 44 || registrationState.consentRequired || registrationState.consentChecked
      || registrationState.activeMode !== 'Регистрация') {
      failures.push(`public auth [${device}]: registration fields are incomplete (${JSON.stringify(registrationState)})`);
    }

    await page.evaluate(() => [...document.querySelectorAll('.login-mode-tab')]
      .find(button => button.textContent?.trim() === 'Вход')?.click());
    await page.click('.login-card > .login-link-button');
    await page.waitForFunction(() => document.querySelector('#login-card-title')?.textContent?.includes('Восстановление'));
    const resetState = await page.evaluate(() => ({
      title: document.querySelector('#login-card-title')?.textContent?.trim() || '',
      emailLabel: document.querySelector('.login-field > span')?.textContent?.trim() || '',
      returnTarget: document.querySelector('.login-card > .login-link-button')?.getBoundingClientRect().height || 0,
    }));
    if (!resetState.title.includes('Восстановление') || resetState.emailLabel !== 'Почта' || resetState.returnTarget < 44) {
      failures.push(`public auth [${device}]: reset mode changed (${JSON.stringify(resetState)})`);
    }

    await page.click('.login-card > .login-link-button');
    await page.type('.login-field input[type="email"]', 'qa@example.test');
    await page.type('.login-password-field input', 'qa-password');
    await page.click('.login-submit');
    await page.waitForFunction(() => document.querySelector('.login-message--err')?.textContent?.includes('Контрольная ошибка входа'));
    const messageState = await page.$eval('.login-message--err', element => ({
      role: element.getAttribute('role'),
      radius: getComputedStyle(element).borderRadius,
      color: getComputedStyle(element).color,
    }));
    if (messageState.role !== 'alert' || messageState.radius !== '0px' || messageState.color !== 'rgb(255, 147, 140)') {
      failures.push(`public auth [${device}]: error feedback changed (${JSON.stringify(messageState)})`);
    }
    const violationCount = await auditAccessibility(page, `public auth [${device}]`, '.login-page');
    if (runtimeErrors.length) failures.push(`public auth [${device}]: ${runtimeErrors.join(' | ')}`);
    await page.screenshot({ path: `${OUT}/public-auth-${device}.png`, fullPage: false });
    console.log(`✓ public auth login/register/reset [${device}] + axe (${violationCount} violations)`);
  } catch (error) {
    failures.push(`public auth [${device}]: ${error.message}`);
  } finally {
    await page.close();
  }
}

// Check the actual responses without following redirects to another site or sending it QA cookies.
for (const [source, destination] of [
  ['/standard/archetypes/', '/archetypes/'], ['/standard/meta/', '/meta/'], ['/standard/cards/', '/library/'],
  ['/standard/matchups/', '/matchups/'], ['/standard/vicious-gold/', '/vs-radar/'],
  ['/standard/fun-decks/', '/fun-decks/'], ['/streamers/Thijs/', '/streamers/thijs/'],
  ['/leaderboards/?mode=wild&region=EU&q=test', '/leaderboards/?mode=wild&region=EU'],
  ['/cosmetics/coins/', '/cosmetics/coins/'],
]) {
  const response = await fetch(BASE + source, { redirect: 'manual' });
  await response.body?.cancel();
  if (response.status !== 301 || response.headers.get('location') !== 'https://hs-manacost.ru' + destination) {
    failures.push(`unexpected migration response for ${source}: ${response.status} ${response.headers.get('location')}`);
  }
}

// Admin resilience: a section whose code cannot be downloaded shows its own error while the menu
// and the other sections keep working, and a request refused because the session ended tells the
// administrator to sign in again without dropping what is on the page.
{
  const page = await createQaPage();
  const adminState = {
    users: structuredClone(adminFixtures['/api/admin/users'].users),
    articles: structuredClone(adminFixtures['/api/articles'].articles),
  };
  await page.setViewport({ width: 1440, height: 900 });
  await mockApplicationApi(page, { authenticated: true, admin: true, adminState, strictApi: true });
  const openSection = label => page.evaluate(name => {
    const button = [...document.querySelectorAll('.admin-console .ui-sidebar__item')]
      .find(item => item.textContent?.trim() === name);
    if (!(button instanceof HTMLButtonElement)) throw new Error(`Missing admin navigation item: ${name}`);
    button.click();
  }, label);
  try {
    await page.goto(`${BASE}/admin?section=dashboard`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForSelector('.admin-overview-actions button', { timeout: 20_000 });
    adminState.adminChunkFailure = true;
    await openSection('Галерея');
    await page.waitForFunction(() => document.querySelector('.admin-workspace-content [data-recovery-state="error"]')
      ?.textContent?.includes('Раздел нужно обновить'), { timeout: 15_000 });
    adminState.adminChunkFailure = false;
    const sectionFailure = await page.evaluate(() => ({
      title: document.querySelector('#admin-section-title')?.textContent?.trim() || '',
      navigation: document.querySelectorAll('.admin-console .ui-sidebar__item').length,
      action: document.querySelector('.admin-workspace-content .recoverable-surface__action')?.textContent?.trim() || '',
      appError: Boolean(document.querySelector('[data-app-error]')),
    }));
    if (sectionFailure.title !== 'Галерея' || sectionFailure.navigation < 10 || sectionFailure.action !== 'Обновить страницу' || sectionFailure.appError) {
      failures.push(`admin recovery: a failed section chunk was not contained (${JSON.stringify(sectionFailure)})`);
    }
    // The menu still works: the next section opens normally.
    await openSection('Пользователи');
    await page.waitForFunction(() => document.querySelectorAll('.admin-people-row').length > 0, { timeout: 15_000 });

    adminState.sessionLost = true;
    await openSection('Статьи');
    await page.waitForFunction(() => document.querySelector('.admin-session-notice')?.textContent?.includes('Нет доступа к админке'), { timeout: 15_000 });
    const noticeState = await page.$eval('.admin-session-notice', element => ({
      role: element.getAttribute('role'),
      login: element.querySelector('a')?.getAttribute('href') || '',
      loginTarget: element.querySelector('a')?.getAttribute('target') || '',
      buttonHeight: element.querySelector('button')?.getBoundingClientRect().height || 0,
    }));
    if (noticeState.role !== 'alert' || noticeState.login !== '/?login' || noticeState.loginTarget !== '_blank' || noticeState.buttonHeight < 44) {
      failures.push(`admin recovery: signed-out notice contract changed (${JSON.stringify(noticeState)})`);
    }
    const noticeViolations = await auditAccessibility(page, 'admin signed-out notice', '.admin-session-notice');
    // After signing in again in another tab, «Проверить вход» clears the notice.
    adminState.sessionLost = false;
    await page.click('.admin-session-notice__actions button');
    await page.waitForFunction(() => !document.querySelector('.admin-session-notice'), { timeout: 15_000 });
    console.log(`✓ admin section failure stays local; signed-out notice appears and clears (${noticeViolations} violations)`);
  } catch (error) {
    failures.push(`admin recovery: ${error.message}`);
  } finally {
    await page.close();
  }
}

// Keyboard entry: the skip link must be the first application control, become
// visible on focus and move focus to the main landmark without a pointer.
{
  const page = await createQaPage();
  await page.setViewport({ width: 1440, height: 900 });
  await mockApplicationApi(page, { authenticated: true });
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await waitForAuthenticatedShell(page);
    await page.keyboard.press('Tab');
    await page.waitForFunction(
      () => document.activeElement?.classList.contains('arena-skip-link'),
      { timeout: 5_000 },
    );
    const skipState = await page.evaluate(() => {
      const element = document.activeElement;
      const rect = element?.getBoundingClientRect();
      const root = document.querySelector('#root');
      const shell = root?.firstElementChild?.matches('.arena-app-shell') ? root.firstElementChild : root;
      return {
        className: element?.className || '',
        firstControl: shell?.querySelector('a[href], button, input, select, textarea, [tabindex="0"]') === element,
        width: rect?.width || 0,
        height: rect?.height || 0,
        top: rect?.top || 0,
      };
    });
    if (!String(skipState.className).includes('arena-skip-link') || !skipState.firstControl) failures.push('keyboard: skip link is not the first application control');
    if (skipState.height < 44 || skipState.width < 44 || skipState.top < 0) failures.push(`keyboard: skip link is not visibly actionable (${skipState.width}×${skipState.height}, top ${skipState.top})`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => location.hash === '#main-content' && document.activeElement?.id === 'main-content',
      { timeout: 5_000 },
    );
    console.log('✓ keyboard skip link and main landmark focus');
  } catch (error) {
    failures.push(`keyboard skip link: ${error.message}`);
  } finally {
    await page.close();
  }
}

// Tracker home with a menu of its own, language choice, the signed-in profile and its compact sidebar.
{
  const page = await createQaPage();
  const runtimeErrors = collectRuntimeErrors(page);
  await page.setViewport({ width: 1440, height: 900 });
  await mockApplicationApi(page, { authenticated: true });
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await waitForAuthenticatedShell(page);
    await page.waitForSelector('.app-landing__copy--ru h1', { visible: true });
    const landing = await page.evaluate(() => ({
      shell: [...document.querySelectorAll('.arena-sidebar, .arena-mobile-topbar, .arena-mobile-tabbar')].filter(node => node.checkVisibility()).length,
      profile: document.querySelector('#tracker-ru .tl-header__cta')?.getAttribute('href'),
      missing: [...document.querySelectorAll('.tl-header a[href^="#"]')].filter(a => !document.querySelector(a.hash)).map(a => a.hash),
      stats: Boolean(document.querySelector('.app-landing a[href="https://hs-manacost.ru/meta/"]')),
      tracker: document.querySelector('.app-landing')?.innerText.includes('январе 2027 года'),
    }));
    if (landing.shell || landing.profile !== '/?login=register' || landing.missing.length
      || !landing.stats || !landing.tracker) failures.push(`tracker landing: ${JSON.stringify(landing)}`);
    await auditAccessibility(page, 'tracker home', '.app-landing');
    await page.click('#tracker-ru .tl-header__features');
    await page.waitForSelector('#tracker-menu-ru', { visible: true });
    await auditAccessibility(page, 'tracker menu', '#tracker-menu-ru');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#tracker-menu-ru', { hidden: true });
    await page.click('label[for="app-landing-en"]');
    await page.waitForSelector('.app-landing__copy--en', { visible: true });
    await page.click('label[for="app-landing-ru"]');
    await page.waitForSelector('.app-landing__copy--ru', { visible: true });
    await page.screenshot({ path: `${OUT}/tracker-home.png`, fullPage: true });
    await page.click('.app-landing__copy--ru .tracker-profile');
    await page.waitForSelector('.account-dashboard', { visible: true, timeout: 15000 });
    // The account has the bar of the app; the sidebar of the site is on its other pages.
    await page.goto(`${BASE}/privacy/`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await waitForAuthenticatedShell(page);
    const toggle = '.arena-sidebar-compact-toggle';
    const initial = await page.$eval(toggle, button => button.getAttribute('aria-pressed'));
    for (const pressed of [initial === 'true' ? 'false' : 'true', initial]) {
      await page.click(toggle);
      await page.waitForSelector(`${toggle}[aria-pressed="${pressed}"]`, { timeout: 5000 });
    }
    if (runtimeErrors.length) failures.push(`tracker: ${runtimeErrors.join(' | ')}`);
  } catch (error) {
    failures.push(`tracker: ${error.message}`);
  } finally {
    await page.close();
  }
}

// Mobile drawer of the shell: navigation and background scroll lock. The landing and the account have bars of their own; an unknown address keeps the shell of the site.
{
  const page = await createQaPage();
  let stage = 'load';
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mockApplicationApi(page, { authenticated: true });
  try {
    await page.goto(`${BASE}/no-such-page/`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await waitForAuthenticatedShell(page);
    stage = 'open';
    await page.click('.arena-mobile-nav-toggle');
    await page.waitForSelector('.arena-mobile-menu', { visible: true });
    stage = 'initial focus';
    await page.waitForFunction(() => document.querySelector('#arena-mobile-menu')?.contains(document.activeElement), { timeout: 5_000 });
    await page.waitForFunction(() => (
      document.querySelector('.auth-avatar > span')?.textContent === 'QS'
      && getComputedStyle(document.querySelector('.auth-avatar img')).display === 'none'
    ), { timeout: 5_000 }).catch(() => {});
    const openState = await page.evaluate(() => {
      const topbar = document.querySelector('.arena-mobile-topbar');
      const brand = document.querySelector('.arena-mobile-brand');
      const toggle = document.querySelector('.arena-mobile-nav-toggle');
      const menu = document.querySelector('.arena-mobile-menu');
      const profile = document.querySelector('.arena-mobile-menu-profile');
      const activeLink = menu?.querySelector('a.hp-nav-link[aria-current="page"]');
      const rect = profile?.getBoundingClientRect();
      const topbarStyles = topbar ? getComputedStyle(topbar) : null;
      const toggleStyles = toggle ? getComputedStyle(toggle) : null;
      const menuStyles = menu ? getComputedStyle(menu) : null;
      const activeLinkStyles = activeLink ? getComputedStyle(activeLink) : null;
      const profileStyles = profile ? getComputedStyle(profile) : null;
      const activeContract = {
        borderColor: activeLinkStyles?.borderLeftColor || '',
        color: activeLinkStyles?.color || '',
        background: activeLinkStyles?.backgroundColor || '',
        plate: activeLink ? getComputedStyle(activeLink, '::before').opacity : '',
        indicator: activeLink ? getComputedStyle(activeLink, '::after').opacity : '',
      };
      return {
        bodyPosition: getComputedStyle(document.body).position,
        htmlOverflow: getComputedStyle(document.documentElement).overflow,
        profileWidth: rect?.width || 0,
        profileRight: rect?.right || 0,
        viewportWidth: innerWidth,
        links: [...menu.querySelectorAll('.hp-nav-link')].map(link => link.getAttribute('href')),
        profileHref: profile?.getAttribute('href'),
        modeButtons: menu ? menu.querySelectorAll('details.hp-mode > summary').length : 0,
        iconSizes: [...new Set([...(menu?.querySelectorAll('.hp-nav-top .hp-nav-art') ?? [])].map(img => `${img.getAttribute('width')}x${img.getAttribute('height')}`))],
        overflowX: menu ? menu.scrollWidth - menu.clientWidth : -1,
        avatarFallback: document.querySelector('.auth-avatar > span')?.textContent || '',
        avatarImageHidden: getComputedStyle(document.querySelector('.auth-avatar img')).display === 'none',
        avatarFrame: getComputedStyle(document.querySelector('.auth-avatar')).backgroundImage,
        avatarSurface: getComputedStyle(document.querySelector('.auth-avatar > span')).backgroundImage,
        toggleSize: (() => {
          const toggleRect = toggle?.getBoundingClientRect();
          return { width: toggleRect?.width || 0, height: toggleRect?.height || 0 };
        })(),
        topbarMinHeight: topbarStyles?.minHeight || '',
        topbarBorder: topbarStyles?.borderBottomWidth || '',
        topbarBorderImage: topbarStyles?.borderImageSource || '',
        topbarBorderImageWidth: topbarStyles?.borderImageWidth || '',
        topbarColor: topbarStyles?.color || '',
        topbarBackground: topbarStyles?.backgroundImage || '',
        topbarShadow: topbarStyles?.boxShadow || '',
        topbarBackdrop: topbarStyles?.backdropFilter || '',
        brandColor: brand ? getComputedStyle(brand).color : '',
        brandSize: brand ? getComputedStyle(brand).fontSize : '',
        toggleBorder: toggleStyles?.borderTopColor || '',
        toggleRadius: toggleStyles?.borderRadius || '',
        toggleColor: toggleStyles?.color || '',
        toggleBackground: toggleStyles?.backgroundColor || '',
        toggleShadow: toggleStyles?.boxShadow || '',
        menuTop: menuStyles?.top || '',
        menuGap: menuStyles?.gap || '',
        menuPadding: menuStyles?.padding || '',
        menuBorder: menuStyles?.borderTopWidth || '',
        menuBorderImage: menuStyles?.borderImageSource || '',
        menuBorderImageWidth: menuStyles?.borderImageWidth || '',
        menuRadius: menuStyles?.borderRadius || '',
        menuBackground: menuStyles?.backgroundImage || '',
        menuShadow: menuStyles?.boxShadow || '',
        menuBackdrop: menuStyles?.backdropFilter || '',
        linkMinHeight: activeLinkStyles?.minHeight || '',
        linkPadding: activeLinkStyles?.padding || '',
        linkBorderTop: activeLinkStyles?.borderTopWidth || '',
        linkBorderLeft: activeLinkStyles?.borderLeftWidth || '',
        linkRadius: activeLinkStyles?.borderRadius || '',
        linkSize: activeLinkStyles?.fontSize || '',
        linkWeight: activeLinkStyles?.fontWeight || '',
        linkShadow: activeLinkStyles?.textShadow || '',
        activeColor: activeContract.color,
        activeBackground: activeContract.background,
        activePlate: activeContract.plate,
        activeIndicator: activeContract.indicator,
        linkHeight: activeLink?.getBoundingClientRect().height || 0,
        linkFont: activeLinkStyles?.fontFamily || '',
        profilePosition: profileStyles?.position || '',
        profileMinHeight: profileStyles?.minHeight || '',
        profilePadding: profileStyles?.padding || '',
        profileOverflow: profileStyles?.overflow || '',
        profileBorder: profileStyles?.borderTopWidth || '',
        profileRadius: profileStyles?.borderRadius || '',
        profileColor: profileStyles?.color || '',
        profileBackground: profileStyles?.backgroundImage || '',
        profileShadow: profileStyles?.boxShadow || '',
        profileAfterDisplay: profile ? getComputedStyle(profile, '::after').display : '',
        undersizedControls: [...document.querySelectorAll('#arena-mobile-menu a[href], #arena-mobile-menu button:not([disabled])')]
          .filter(element => element.checkVisibility())
          .map(element => element.getBoundingClientRect())
          .filter(rect => rect.width < 44 || rect.height < 44)
          .length,
      };
    });
    if (openState.bodyPosition !== 'fixed' || openState.htmlOverflow !== 'hidden') failures.push('mobile menu: background is not scroll-locked');
    if (openState.links.join() !== '/' || openState.modeButtons || openState.profileHref !== '/?login') {
      failures.push(`mobile menu: unexpected tracker links ${openState.links} / ${openState.profileHref}`);
    }
    if (openState.iconSizes.length !== 1 || openState.iconSizes[0] !== '40x40') failures.push(`mobile menu: icons must be painted 40 px images (${openState.iconSizes})`);
    if (openState.overflowX > 0) failures.push(`mobile menu: the drawer scrolls horizontally by ${openState.overflowX} px`);
    if (/hsdisplay|hs-display/i.test(openState.linkFont)) failures.push('mobile menu: menu text must not use the HSDisplay font');
    if (openState.linkHeight < 56) failures.push(`mobile menu: tracker link shrank (${openState.linkHeight})`);
    if (!openState.profileWidth || openState.profileRight > openState.viewportWidth + 1) failures.push('mobile menu: profile control frame overflows');
    if (openState.avatarFallback !== 'QS' || !openState.avatarImageHidden) failures.push('mobile menu: broken avatar did not fall back to user initials');
    if (!openState.avatarFrame.includes('conic-gradient') || !openState.avatarSurface.includes('radial-gradient')) failures.push('mobile menu: branded avatar frame or personalized surface is missing');
    if (openState.toggleSize.width < 44 || openState.toggleSize.height < 44) failures.push(`mobile menu: toggle target is ${openState.toggleSize.width}×${openState.toggleSize.height}`);
    if (openState.undersizedControls) failures.push(`mobile menu: ${openState.undersizedControls} visible controls are smaller than 44×44`);
    if (openState.topbarMinHeight !== '61px'
      || openState.topbarBorder !== '10px'
      || !openState.topbarBorderImage.includes('main-page-rail-border.png')
      || openState.topbarBorderImageWidth !== '0 0 10px'
      || openState.topbarColor !== 'rgb(255, 241, 202)'
      || !openState.topbarBackground.includes('arena-rail-red.jpg')
      || openState.topbarShadow === 'none'
      || openState.topbarBackdrop !== 'none'
      || openState.brandColor !== 'rgb(255, 240, 196)'
      || openState.brandSize !== '18.88px'
      || openState.toggleBorder !== 'rgb(241, 210, 126)'
      || openState.toggleRadius !== '4px'
      || openState.toggleColor !== 'rgb(255, 239, 199)'
      || openState.toggleBackground !== 'rgba(45, 4, 7, 0.62)'
      || openState.toggleShadow === 'none'
      || openState.menuTop !== '61px'
      || openState.menuGap !== '8px'
      || openState.menuPadding !== '11.2px 11.2px 16px'
      || openState.menuBorder !== '0px'
      || !openState.menuBorderImage.includes('main-page-rail-border.png')
      || openState.menuBorderImageWidth !== '0 7px 0 0'
      || openState.menuRadius !== '0px'
      || !openState.menuBackground.includes('arena-rail-red.jpg')
      || openState.menuShadow === 'none'
      || openState.menuBackdrop !== 'none'
      || openState.linkMinHeight !== '56px'
      || openState.linkPadding !== '6px 12px 6px 10px'
      || openState.linkBorderTop !== '0px'
      || openState.linkBorderLeft !== '0px'
      || openState.linkRadius !== '12px'
      || openState.linkSize !== '17px'
      || openState.linkWeight !== '600'
      || openState.linkShadow === 'none'
      || openState.activeIndicator !== '1'
      || openState.activeColor !== 'rgb(255, 250, 240)'
      || openState.activePlate !== '1'
      || openState.profilePosition !== 'relative'
      || openState.profileMinHeight !== '50px'
      || openState.profilePadding !== '10.88px 12.8px'
      || openState.profileOverflow !== 'hidden'
      || openState.profileBorder !== '1px'
      || openState.profileRadius !== '2px'
      || openState.profileColor !== 'rgb(255, 240, 200)'
      || openState.profileBackground === 'none'
      || openState.profileShadow === 'none'
      || openState.profileAfterDisplay !== 'none') {
      failures.push(`mobile menu: parchment visual contract changed (${JSON.stringify(openState)})`);
    }
    await auditAccessibility(page, 'mobile menu open');
    await page.screenshot({ path: `${OUT}/mobile-menu-open.png`, fullPage: false });

    stage = 'forward focus trap';
    await page.evaluate(() => {
      const menu = document.querySelector('#arena-mobile-menu');
      const visible = [...menu.querySelectorAll('a[href], button:not([disabled]), summary')]
        .filter(element => element.checkVisibility());
      visible.at(-1)?.focus();
    });
    await page.keyboard.press('Tab');
    const cycledToFirst = await page.evaluate(() => document.activeElement === document.querySelector('#arena-mobile-menu .hp-nav-top a'));
    if (!cycledToFirst) failures.push('mobile menu: Tab escaped instead of cycling to the first control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    const cycledToLast = await page.evaluate(() => {
      const visible = [...document.querySelectorAll('#arena-mobile-menu a[href], #arena-mobile-menu button:not([disabled]), #arena-mobile-menu summary')]
        .filter(element => element.checkVisibility());
      return document.activeElement === visible.at(-1);
    });
    if (!cycledToLast) failures.push('mobile menu: Shift+Tab escaped instead of cycling to the last control');
    stage = 'escape close and restore';
    await page.keyboard.press('Escape');
    await page.waitForSelector('.arena-mobile-menu', { hidden: true });
    await page.waitForFunction(() => document.activeElement?.classList.contains('arena-mobile-nav-toggle'), { timeout: 5_000 });

    stage = 'backdrop close';
    await page.click('.arena-mobile-nav-toggle');
    await page.waitForSelector('.arena-mobile-menu', { visible: true });
    // The full-screen backdrop is partly covered by the drawer. Click its exposed edge.
    const edge = await page.evaluate(() => {
      const backdrop = document.querySelector('.arena-mobile-drawer-backdrop');
      for (const [x, y] of [[innerWidth - 5, innerHeight / 2], [innerWidth / 2, innerHeight - 5], [5, innerHeight / 2]]) {
        if (document.elementFromPoint(x, y) === backdrop) return { x, y };
      }
      throw new Error('No exposed drawer backdrop');
    });
    await page.mouse.click(edge.x, edge.y);
    await page.waitForSelector('.arena-mobile-menu', { hidden: true });
    const closedPosition = await page.evaluate(() => getComputedStyle(document.body).position);
    if (closedPosition === 'fixed') failures.push('mobile menu: scroll lock was not released');
    await page.screenshot({ path: `${OUT}/mobile-menu-closed.png`, fullPage: false });
    console.log('✓ mobile menu interaction and scroll lock');
  } catch (error) {
    const active = await page.evaluate(() => ({
      tag: document.activeElement?.tagName || '',
      className: document.activeElement?.className || '',
      label: document.activeElement?.getAttribute('aria-label') || '',
    })).catch(() => ({}));
    failures.push(`mobile menu [${stage}]: ${error.message}; active=${JSON.stringify(active)}`);
  } finally {
    await page.close();
  }
}

await browser.close();

if (failures.length) {
  console.error('\nE2E QA FAILURES:');
  failures.forEach(failure => console.error(`  ✗ ${failure}`));
  process.exit(1);
}

console.log(`\nAll authenticated/mobile E2E checks passed. Screenshots: ${OUT}`);
