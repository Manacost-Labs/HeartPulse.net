/**
 * The current whole-card render. A preview shows it before the site's own card
 * picture, whose cache is not refreshed after balance patches (#574).
 */
export function cardRenderUrl(cardId: string): string {
  return `/api/public-resource/hsjson/v1/render/latest/ruRU/512x/${encodeURIComponent(cardId)}.png`;
}
