/**
 * Indexable pages whose server HTML carries data read from Express, and the
 * `marker` that only the HTML with that data has: a CSS class of the data
 * block, which does not depend on how much data there is (a word count does).
 * The copy without the data is what the build makes without Express, or what
 * a first-paint read that missed its 600 ms budget ships. `copyWords` and
 * `dataWords` are only what a stand measured on 2026-11-16 (the copy against the page with live data) and show the size
 * of the difference.
 * The warm-up after a deploy (`scripts/warm-prerendered-pages.mjs`) waits for
 * the marker, and a production monitor can use the same table.
 *
 * `isr` pages are prerendered at build time (the build has no Express), so
 * their copy is replaced through `/health/next/revalidate/`
 * (`DATA_PAGES` in apps/public-web/app/health/next/revalidate/route.ts must
 * list exactly these). Dynamic pages have no build copy; they ship without the
 * data when their first-paint read misses its budget (a cold or busy server).
 */
export const DATA_PAGES = [
  { path: '/articles/', isr: true, marker: 'article-card-modern', copyWords: 144, dataWords: 895 },
  { path: '/guides-archive/', isr: true, marker: 'guide-archive-card-meta', copyWords: 0, dataWords: 0 },
];

/** A streamer profile (`/streamers/<slug>/`): the slug is taken from the list page. */
export const STREAMER_PROFILE_PAGE = { marker: 'streamers-profile__identity', copyWords: 127, dataWords: 766 };

/** Whether the HTML has an element whose `class` names the marker. */
export function hasMarker(html, marker) {
  for (let from = html.indexOf('class="'); from !== -1; from = html.indexOf('class="', from + 7)) {
    const value = html.slice(from + 7, html.indexOf('"', from + 7));
    if (value.split(' ').includes(marker)) return true;
  }
  return false;
}

/** The text of an HTML document: tags are walked over one by one, `script` and `style` elements are skipped whole. */
export function visibleText(html) {
  const lower = html.toLowerCase();
  const parts = [];
  let position = 0;
  while (position < html.length) {
    const open = html.indexOf('<', position);
    if (open === -1) { parts.push(html.slice(position)); break; }
    parts.push(html.slice(position, open), ' ');
    const tagEnd = html.indexOf('>', open);
    if (tagEnd === -1) break;
    position = tagEnd + 1;
    for (const raw of ['script', 'style']) {
      if (!lower.startsWith(`<${raw}`, open) || !/[\s>/]/.test(lower[open + raw.length + 1] ?? '>')) continue;
      const close = lower.indexOf(`</${raw}`, position);
      position = close === -1 ? html.length : (html.indexOf('>', close) + 1 || html.length);
    }
  }
  return parts.join('');
}

/** Visible words of an HTML document. */
export function countWords(html) {
  return visibleText(html).split(/\s+/).filter(Boolean).length;
}
