import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerArena } from '@/apps/public-web/ui/TrackerArena';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/en/tracker/arena', 'HearthPulse, a Hearthstone Arena draft helper');

export default function Page() {
  return <>
    <SeoStructuredData path="/en/tracker/arena" />
    <HomePageClient lang="en" page="arena"><TrackerArena lang="en" /></HomePageClient>
  </>;
}
