/**
 * Route table for tests/skeleton-route-geometry-browser.test.mjs.
 *
 * Each route names the page, the fixture API answers it needs, the request
 * that is HELD while the skeleton is measured, and the parts to compare.
 * A part pairs a skeleton selector with the loaded selector it must match:
 *   check 'fixed'    — x/top ≤2/4 px, width ≤2 px, height ≤4 px;
 *   check 'text'     — x/width as fixed, height within the real short/long
 *                      loaded range (the route's `short` variant is loaded too);
 *   check 'viewport' — x/width as fixed, height reserves at least one viewport
 *                      of the loaded element (all of it when it is shorter);
 *   check 'width'    — x/width (and top) only, for unbounded content.
 * The FIRST part is the main container: the swap's layout shift is observed
 * with it scrolled to the top of the viewport.
 * `top: false` skips the vertical position check for parts that follow
 * variable-height content. `index` selects the n-th match (default 0).
 *
 * `via: { from, click }` reaches the page by a client navigation: the harness
 * loads `from`, starts holding, then clicks `click`.
 *
 * `respond(url, { browser, variant })` returns `{ status?, body }` or
 * `undefined` (falls through to the shared handlers). `browser` is true for
 * requests that came through the gateway (the browser), false for the Next
 * server's own reads. `hold(url, { browser })` marks the request(s) kept open
 * until the harness releases them. `variant` is 'long' or 'short'.
 */

const media = (width, height, tag = 'x') => `/fixture-media/${width}x${height}.svg?${tag}`;
const pick = (variant, long, short) => (variant === 'short' ? short : long);

function guideItem(index, variant) {
  return { id: index + 1, slug: index === 0 ? 'arena-100-percent' : `guide-${index + 1}`,
    title: pick(variant, `Подробный гайд по Арене номер ${index + 1}: как собрать колоду и выиграть двенадцать игр подряд`, `Гайд ${index + 1}`),
    description: pick(variant, 'Разбираем драфт, кривую маны, приоритеты выбора карт и типичные ошибки на старте забега, а также тонкости розыгрыша.', ''),
    image: media(1200, 675, `guide${index}`), publishedAt: '2026-07-10T12:00:00.000Z',
    menuName: pick(variant, 'Арена', null), menuCode: null, kind: 'Гайды', kindSlug: 'guides', oldUrl: null };
}
function guideDetail(variant) {
  const paragraph = 'Сильная Арена начинается с драфта: оценивайте карты по кривой маны, ищите удаление и не забывайте о синергиях. ';
  const contentHtml = pick(variant,
    Array.from({ length: 14 }, (_, index) => `<h2>Раздел ${index + 1}</h2><p>${paragraph.repeat(4)}</p>`).join(''),
    `<p>${paragraph}</p>`);
  return { ...guideItem(0, variant), keywords: null, replyCount: 3, contentHtml, fallbackText: '', sourceUrl: null };
}

const json = body => ({ body });

export const SKELETON_ROUTES = [
  {
    id: 'guide-detail', path: '/guides-archive/arena-100-percent/', textVariants: true,
    respond: (url, { variant }) => {
      if (url.pathname === '/api/guides-archive/teaser/arena-100-percent') {
        const { title, description, image, publishedAt, kind, kindSlug, menuName, slug } = guideItem(0, 'long');
        return json({ slug, title, description, image, publishedAt, kind, kindSlug, menuName });
      }
      return url.pathname === '/api/guides-archive/arena-100-percent' ? json(guideDetail(variant)) : undefined;
    },
    hold: (url, { browser }) => browser && url.pathname === '/api/guides-archive/arena-100-percent',
    // Either the whole detail is a skeleton, or the server teaser's back control,
    // banner and header stay on screen and only the reader is a placeholder.
    skeleton: '.loading-surface .guide-archive-reader', loaded: 'article.guide-archive-detail .guide-archive-reader',
    parts: [
      { name: 'detail', skeleton: '.loading-surface__blocks.guide-archive-detail, article.guide-archive-detail', loaded: 'article.guide-archive-detail', check: 'viewport' },
      { name: 'back', skeleton: '.guide-detail-skeleton__back, article.guide-archive-detail > .guide-archive-back', loaded: 'article.guide-archive-detail > .guide-archive-back', check: 'fixed' },
      { name: 'banner', skeleton: '.guide-detail-skeleton__banner, article.guide-archive-detail .section-banner-modern', loaded: 'article.guide-archive-detail .section-banner-modern', check: 'text' },
      { name: 'header', skeleton: '.loading-surface .guide-archive-detail-header, article.guide-archive-detail .guide-archive-detail-header', loaded: 'article.guide-archive-detail .guide-archive-detail-header', check: 'text', top: false },
      { name: 'reader', skeleton: '.loading-surface .guide-archive-reader', loaded: 'article.guide-archive-detail .guide-archive-reader', check: 'viewport', top: false },
    ],
  },
  {
    id: 'guides-list', path: '/guides-archive/', textVariants: true,
    respond: (url, { variant }) => url.pathname === '/api/guides-archive' ? json({ page: 1, limit: 18, total: 30, totalPages: 2,
      items: Array.from({ length: 18 }, (_, index) => guideItem(index, variant)),
      filters: { kinds: [{ slug: 'guides', label: 'Гайды', count: 30 }], menus: [] } }) : undefined,
    hold: (url, { browser }) => browser && url.pathname === '/api/guides-archive',
    skeleton: '.loading-surface__blocks.guide-archive-grid', loaded: '.guide-archive-grid > a.guide-archive-card',
    parts: [
      { name: 'grid', skeleton: '.loading-surface__blocks.guide-archive-grid', loaded: '.guide-archive-grid:not(.loading-surface__blocks)', check: 'viewport' },
      ...[0, 1, 2].map(index => ({ name: `card ${index + 1}`, index, check: 'text', top: index === 0,
        skeleton: '.loading-surface__blocks.guide-archive-grid > .guide-archive-card', loaded: '.guide-archive-grid > a.guide-archive-card' })),
      { name: 'card 1 cover', skeleton: '.guide-archive-card-skeleton .guide-archive-card-media', loaded: 'a.guide-archive-card .guide-archive-card-media', check: 'fixed', top: false },
    ],
  },
];
