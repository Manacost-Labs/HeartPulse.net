import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { describe, it } from 'node:test';
import { startPublicCardPilot } from './helpers/publicCardPilot.mjs';

// Large image, full snippet and video previews, as the shared URL policy
// (`src/shared/seo/robots.ts`) grants every indexable page.
const INDEXABLE_ROBOTS = '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"/>';

// Pages built with apps/public-web/lib/seoPageMetadata.ts, rendered by Next.
async function head(origin, path) {
  const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
  assert.equal(response.status, 200, path);
  return (await response.text()).match(/<head>([\s\S]*?)<\/head>/)?.[1] ?? '';
}

const INVENTORY_ROUTES = JSON.parse(readFileSync('src/shared/seo/publicRouteInventory.json', 'utf8')).routes;
const YEAR = String(new Date().getUTCFullYear());
// Pages whose data this runtime has: their data templates apply (none since the patch notes page was taken off the site).
const DATA_TEXTS = {};
const REGISTRY_PAGES = Object.entries(JSON.parse(readFileSync('config/public-seo-pages.json', 'utf8')).pages)
  .map(([path, page]) => ({
    path, url: path === '/' ? '/' : `${path}/`, sitemap: page.sitemap, policyRouteId: page.policyRouteId,
    title: page.title.replaceAll('{year}', YEAR), description: page.description.replaceAll('{year}', YEAR),
    ...DATA_TEXTS[path],
  }));

// React escapes text and attribute values in server HTML.
function decoded(value) {
  return value.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

/** Text a reader gets without JavaScript: no tags and no script or style contents. */
function visibleText(html) {
  const lower = html.toLowerCase();
  let text = '';
  let index = 0;
  while (index < html.length) {
    const open = html.indexOf('<', index);
    if (open === -1) { text += html.slice(index); break; }
    text += html.slice(index, open);
    const close = html.indexOf('>', open);
    if (close === -1) break;
    index = close + 1;
    const name = lower.slice(open + 1, close).split(/[\s/]/, 1)[0];
    if (name === 'script' || name === 'style') {
      const end = lower.indexOf(`</${name}`, index);
      index = end === -1 ? html.length : html.indexOf('>', end) + 1;
    }
  }
  return decoded(text);
}

function assertOnce(html, pattern, expected, label) {
  assert.deepEqual([...html.matchAll(pattern)].map(match => decoded(match[1])), [expected], label);
}

function jsonLdGraph(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map(match => JSON.parse(match[1]))
    .find(data => Array.isArray(data['@graph']));
}

describe('search console ownership codes come from config/search-verification.json', () => {
  const SEARCH_VERIFICATION = JSON.parse(readFileSync('config/search-verification.json', 'utf8'));
  // Verification tag already live on production since 2026-09-30 (fd8f222a).
  const LIVE_GOOGLE_CODE = 'aGEyRvNTeG7FHSUUER0Tsfyyyd3sdRywc4qLycYIcpo';

  it('lists only google and yandex, each a list of distinct codes without spaces or quotes', () => {
    assert.deepEqual(Object.keys(SEARCH_VERIFICATION).sort(), ['google', 'yandex']);
    for (const [engine, codes] of Object.entries(SEARCH_VERIFICATION)) {
      assert.ok(Array.isArray(codes), `${engine} is a list`);
      for (const code of codes) {
        assert.match(code, /^[^\s"'<>&\\]+$/, `${engine} code ${JSON.stringify(code)}`);
      }
      assert.equal(new Set(codes).size, codes.length, `${engine} has duplicate codes`);
    }
  });

  it('keeps the google code that production already serves', () => {
    assert.equal(SEARCH_VERIFICATION.google[0], LIVE_GOOGLE_CODE);
  });

  it('prints every code as a meta tag on the home page and never an empty tag', async () => {
    const runtime = await startPublicCardPilot({ pagesEnabled: true, galleryEnabled: true });
    try {
      const home = await head(runtime.nextOrigin, '/');
      for (const [engine, codes] of Object.entries(SEARCH_VERIFICATION)) {
        const name = { google: 'google-site-verification', yandex: 'yandex-verification' }[engine];
        const printed = [...home.matchAll(new RegExp(`<meta name="${name}" content="([^"]*)"/>`, 'g'))].map(match => match[1]);
        assert.deepEqual(printed, codes, `${name} tags`);
      }
      assert.ok(!/name="[a-z-]*verification" content=""/.test(home), 'no empty verification tag');
    } finally {
      await runtime.close();
    }
  });
});

test('registry pages render canonical, robots, share metadata and JSON-LD from the SEO registries', async () => {
  const runtime = await startPublicCardPilot({ pagesEnabled: true, galleryEnabled: true });
  try {

    const home = await head(runtime.nextOrigin, '/');
    assert.match(home, /<link rel="canonical" href="https:\/\/hearthpulse\.net\/"\/>/);
    assert.match(home, /<meta property="og:image" content="https:\/\/hearthpulse\.net\/assets\/og\/hearthpulse-default\.png\?v=\d{8}"\/>/);

    for (const path of ['/faq/', '/developers/api/', '/gallery/']) {
      assert.ok((await head(runtime.nextOrigin, path)).includes(INDEXABLE_ROBOTS), `${path} robots`);
    }

    // Every entry of the structured-data registry must reach its page.
    const structuredData = JSON.parse(readFileSync('config/public-seo-structured-data.json', 'utf8')).pages;
    for (const [path, nodes] of Object.entries(structuredData)) {
      const response = await fetch(`${runtime.nextOrigin}${path === '/' ? '/' : `${path}/`}`);
      assert.equal(response.status, 200, path);
      const types = nodes.map(node => node['@type']);
      const html = await response.text();
      // A listing may add its ItemList; every other node is the registry's, behind the one organization.
      assert.deepEqual(jsonLdGraph(html)?.['@graph'].map(node => node['@type'])
        .filter(type => type !== 'ItemList'),
        ['Organization', ...types], `${path} JSON-LD`);
    }

    // /articles/ is a collection of kolodahearthstone.com articles: noindex, follow
    // and no canonical or share tags, since it is outside the sitemap. The prerendered
    // HTML is the same for every query; Nginx marks the paginated URL noindex.
    for (const path of ['/articles/', '/articles/?page=2']) {
      const articles = await head(runtime.nextOrigin, path);
      assert.match(articles, /<meta name="robots" content="noindex, follow"\/>/, `${path} robots`);
      assert.doesNotMatch(articles, /<link rel="canonical"/, `${path} has no canonical`);
      assert.match(articles, /<title>Подборка статей Hearthstone[^<]*<\/title>/, `${path} title`);
    }
    const landing = await (await fetch(runtime.nextOrigin + '/')).text();
    assert.match(landing, /январе 2027 года/);
    assert.match(landing, /href="\/\?login"/);
    assert.match(landing, /href="https:\/\/hs-manacost\.ru\/meta\/"/);
    assert.doesNotMatch(landing, /href="\/(?:standard|cosmetics|streamers|leaderboards|gallery)\//);
    for (const path of ['/leaderboards/', '/streamers/', '/standard/meta/', '/cosmetics/heroes/']) {
      const moved = await fetch(runtime.nextOrigin + path, { redirect: 'manual' });
      assert.equal(moved.status, 301);
      assert.equal(new URL(moved.headers.get('location')).hostname, 'hs-manacost.ru');
    }
  } finally {
    await runtime.close();
  }
});

test('every SEO registry page takes its title, description and share metadata from the registry', async () => {
  const runtime = await startPublicCardPilot({ pagesEnabled: true, galleryEnabled: true });
  const registryHeadings = new Map();
  const registryTexts = new Map();
  try {
    for (const page of REGISTRY_PAGES) {
      const response = await fetch(`${runtime.nextOrigin}${page.url}`, { redirect: 'manual' });
      assert.equal(response.status, 200, page.path);
      const html = await response.text();
      assertOnce(html, /<title>([^<]*)<\/title>/g, page.title, `${page.path} title`);
      assertOnce(html, /<meta name="description" content="([^"]*)"/g, page.description, `${page.path} description`);
      registryTexts.set(page.path, {
        title: decoded(html.match(/<title>([^<]*)<\/title>/)[1]),
        description: decoded(html.match(/<meta name="description" content="([^"]*)"/)[1]),
      });
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${page.path} must render exactly one H1`);
      registryHeadings.set(page.path, visibleText(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]).replace(/\s+/g, ' ').trim());
      if (!page.sitemap) {
        // Outside the sitemap means noindex; the inventory decides whether links are followed.
        const robots = INVENTORY_ROUTES.find(route => route.id === page.policyRouteId)?.indexPolicy === 'noindex-follow'
          ? 'noindex, follow' : 'noindex, nofollow';
        assertOnce(html, /<meta name="robots" content="([^"]*)"/g, robots, `${page.path} robots`);
        if (page.path === '/standard/deck-builder') {
          // The one noindex page that names itself canonical (E21 S8): a copy with ?code= points here.
          assertOnce(html, /<link rel="canonical" href="([^"]*)"/g, 'https://hearthpulse.net/standard/deck-builder/', `${page.path} canonical`);
        } else {
          assert.doesNotMatch(html, /<link rel="canonical"/, `${page.path} must not expose a canonical URL`);
        }
        assert.doesNotMatch(html, /<meta property="og:url"/, `${page.path} must not expose og:url`);
        assert.doesNotMatch(html, /application\/ld\+json/, `${page.path} must not carry structured data`);
        continue;
      }
      const canonical = `https://hearthpulse.net${page.url}`;
      const indexable = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
      assertOnce(html, /<meta name="robots" content="([^"]*)"/g, indexable, `${page.path} robots`);
      assertOnce(html, /<link rel="canonical" href="([^"]*)"/g, canonical, `${page.path} canonical`);
      assertOnce(html, /<meta property="og:title" content="([^"]*)"/g, page.title, `${page.path} og:title`);
      assertOnce(html, /<meta property="og:description" content="([^"]*)"/g, page.description, `${page.path} og:description`);
      assertOnce(html, /<meta property="og:url" content="([^"]*)"/g, canonical, `${page.path} og:url`);
      assertOnce(html, /<meta name="twitter:title" content="([^"]*)"/g, page.title, `${page.path} twitter:title`);
      assertOnce(html, /<meta name="twitter:description" content="([^"]*)"/g, page.description,
        `${page.path} twitter:description`);
    }

    // Every page answers its own query: no two registry pages share an H1, and the key pages say what they list.
    const byHeading = new Map();
    for (const [path, heading] of registryHeadings) byHeading.set(heading, [...(byHeading.get(heading) ?? []), path]);
    assert.deepEqual([...byHeading].filter(([, paths]) => paths.length > 1), [], 'registry pages with the same H1');
    for (const [path, heading] of Object.entries({
      '/': 'Дек-трекер Hearthstone, который подсказывает прямо над столом',
    })) assert.equal(registryHeadings.get(path), heading, `${path} H1`);

    // What a visitor and a crawler get: every page's own title (up to 60 characters) and description (70-160), none repeated.
    for (const [path, { title, description }] of registryTexts) {
      assert.ok(title.length <= 60, `${path} title is ${title.length} characters: ${title}`);
      assert.ok(description.length >= 70 && description.length <= 160, `${path} description is ${description.length} characters`);
      for (const [kind, text] of [['title', title], ['description', description], ['H1', registryHeadings.get(path)]]) {
        assert.doesNotMatch(text, /(^|[^А-Яа-я])БГ([^А-Яа-я]|$)/, `${path} ${kind} says «БГ»`);
        assert.ok(!text.includes('Сражений'), `${path} ${kind} spells «Полей сражений» with a capital`);
      }
    }
    for (const kind of ['title', 'description']) {
      const byText = new Map();
      for (const [path, texts] of registryTexts) byText.set(texts[kind], [...(byText.get(texts[kind]) ?? []), path]);
      assert.deepEqual([...byText].filter(([, paths]) => paths.length > 1), [], `pages with the same ${kind}`);
    }

    // The legal documents must stay readable without JavaScript.
    const legalPages = JSON.parse(readFileSync('src/modules/legalPages/content.json', 'utf8')).pages;
    for (const [kind, legal] of Object.entries(legalPages)) {
      const html = await (await fetch(`${runtime.nextOrigin}/${kind}/`)).text();
      const text = visibleText(html);
      assert.ok(text.includes(legal.title), `${kind} title`);
      for (const section of legal.sections) {
        assert.ok(text.includes(section.heading), `${kind} heading: ${section.heading}`);
        for (const paragraph of section.paragraphs) {
          const expected = paragraph.replace('{{telegram}}', 'Telegram Manacost')
            .replace('{{privacy}}', 'Политика конфиденциальности');
          assert.ok(text.includes(expected), `${kind} paragraph: ${expected.slice(0, 60)}`);
        }
      }
    }
  } finally {
    await runtime.close();
  }
});

test('registry pages without request input stay prerendered', () => {
  const prerendered = Object.keys(JSON.parse(readFileSync('apps/public-web/.next/prerender-manifest.json', 'utf8')).routes);
  for (const path of ['/faq', '/privacy', '/terms', '/developers/api', '/connect']) {
    assert.ok(prerendered.includes(path), `${path} must not read the request in generateMetadata`);
  }
});

test('indexable Next pages take their robots directives from the shared URL policy', () => {
  const sources = readdirSync('apps/public-web', { recursive: true })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join('apps/public-web', file));
  const handWritten = sources.filter(file => /robots:\s*\{\s*index:\s*(?:true|policy)/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(handWritten, [], 'use policy.robots or INDEXABLE_ROBOTS so preview directives are not dropped');
});
