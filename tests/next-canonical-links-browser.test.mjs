import assert from 'node:assert/strict';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib/browser-launch.mjs';
import { qaSessionCookie } from '../scripts/qa/mockApi.mjs';
import { startQaNextRuntime } from '../scripts/qa/nextRuntime.mjs';

// Each route names a content marker. Data listings require an entry link;
// compact hub pages use their breadcrumb or heading after removing related links.
const GUEST_ROUTES = [
  ['/', '.app-landing__head h1'],
  ['/articles/', '.arena-content a[href]'],
  ['/no-such-page/', '.arena-content a[href^="/articles"]'],
];
const SUBSCRIBER_ROUTES = [['/guides-archive/', '.arena-content a.guide-archive-card']];

/**
 * A page URL without its trailing slash answers with an uncached 301 and never
 * shares the canonical router-cache key. In-page (`#…`) and query-only (`?…`) links stay
 * on the current page; `/api/`, `/_next/` and files keep their own URLs.
 */
function slashlessPageHrefs(hrefs, pageUrl) {
  const { origin } = new URL(pageUrl);
  return [...new Set(hrefs)].filter(href => {
    if (!href || href.startsWith('#') || href.startsWith('?')) return false;
    const { origin: target, pathname } = new URL(href, pageUrl);
    return target === origin && !pathname.endsWith('/') && !/^\/(api|_next)\//.test(pathname)
      && !/\.[^/]*$/.test(pathname);
  });
}

// What crawlers, no-JS visitors and clicks before hydration follow.
function serverAnchorHrefs(html) {
  return [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map(match => match[1].replaceAll('&amp;', '&'));
}

// Reads every link of each route twice: in the server HTML and after hydration.
async function collectSlashless(page, origin, routes, cookie = '') {
  const found = {};
  for (const [route, contentLink] of routes) {
    const url = `${origin}${route}`;
    const html = await fetch(url, { headers: cookie ? { cookie } : {} }).then(response => response.text());
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForSelector(contentLink, { timeout: 15_000 })
      .catch(() => assert.fail(`${route} rendered no ${contentLink}; its fixture data did not load`));
    const hydrated = await page.$$eval('a[href]', anchors => anchors.map(anchor => anchor.getAttribute('href')));
    const slashless = slashlessPageHrefs([...serverAnchorHrefs(html), ...hydrated], url);
    if (slashless.length) found[route] = slashless;
  }
  return found;
}

// Records the requests the browser makes ahead of a visit.
test('pages link to canonical trailing-slash URLs for guests and subscribers', async () => {
  const runtime = await startQaNextRuntime();
  let browser;
  try {
    browser = await launchBrowser({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
      headless: true, defaultViewport: null, args: ['--no-sandbox', '--window-size=1440,900'] });
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const subscriberContext = await browser.createBrowserContext();
    const subscriberPage = await subscriberContext.newPage();
    subscriberPage.on('pageerror', error => pageErrors.push(error.message));
    const cookie = qaSessionCookie();
    const [name, value] = cookie.split('=');
    await subscriberPage.setCookie({ name, value, url: runtime.origin });

    const found = {
      guest: await collectSlashless(page, runtime.origin, GUEST_ROUTES),
      subscriber: await collectSlashless(subscriberPage, runtime.origin, SUBSCRIBER_ROUTES, cookie),
    };
    assert.deepEqual(found, { guest: {}, subscriber: {} },
      'page links must not point at URLs that only redirect to their trailing-slash form');
    assert.deepEqual(pageErrors, []);

  } finally {
    await browser?.close();
    await runtime.close();
  }
});
