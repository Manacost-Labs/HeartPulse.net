export const teaser = {
  slug: 'arena-100-percent', title: 'Арена 100% побед', description: 'Подробное описание',
  image: '/images/arena.png', publishedAt: '2026-07-10T12:00:00.000Z',
  kind: 'Гайды', kindSlug: 'guides', menuName: 'Арена',
  updatedAt: '2026-07-10T12:00:00.000Z',
  excerptHtml: '<p>Открытый текст гайда.</p><h2 id="guide-heading-1">Открытый раздел</h2><p>Продолжение открытого текста.</p>',
  toc: [{ id: 'guide-heading-1', text: 'Открытый раздел', level: 2 }, { id: 'guide-heading-2', text: 'Платный раздел', level: 2 }],
  hasPaid: true, indexable: true,

};

export const guide = { ...teaser, id: 1, menuCode: 'arena', oldUrl: null, keywords: null, replyCount: 0,
  fallbackText: '', sourceUrl: null, contentHtml: '<p>Только для подписчика</p>' };

export function serveTeaser(request, response) {
  if (!request.url.startsWith('/api/guides-archive/teaser/')) return response.writeHead(401).end();
  response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(teaser));
}
