import type { Metadata } from 'next';
import type { CabinetPage } from '@/src/modules/playerStats/public';
import { playerCabinetTitle } from './playerCabinetTitle';

/**
 * `/me/` pages are the signed-in player's own statistics: never indexed (Nginx
 * adds `X-Robots-Tag` too) and outside the public SEO registry, like `/?login`.
 */
export function playerCabinetMetadata(page: CabinetPage): Metadata {
  return { title: playerCabinetTitle(page), robots: { index: false, follow: false } };
}
