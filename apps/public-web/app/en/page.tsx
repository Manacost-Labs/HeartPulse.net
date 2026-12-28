import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerHome } from '@/apps/public-web/ui/TrackerHome';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/en', 'HearthPulse, a Hearthstone deck tracker with hints over the board');

export default function Page() {
  return <>
    <SeoStructuredData path="/en" />
    <HomePageClient lang="en"><TrackerHome lang="en" /></HomePageClient>
  </>;
}
