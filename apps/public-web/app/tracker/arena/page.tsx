import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerArena } from '@/apps/public-web/ui/TrackerArena';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/tracker/arena', 'HearthPulse — помощник драфта Арены Hearthstone');

export default function Page() {
  return <>
    <SeoStructuredData path="/tracker/arena" />
    <HomePageClient page="arena"><TrackerArena lang="ru" /></HomePageClient>
  </>;
}
