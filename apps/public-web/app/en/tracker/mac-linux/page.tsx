import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerComputers } from '@/apps/public-web/ui/TrackerComputers';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/en/tracker/mac-linux', 'HearthPulse, a Hearthstone deck tracker for Mac and Linux');

export default function Page() {
  return <>
    <SeoStructuredData path="/en/tracker/mac-linux" />
    <HomePageClient lang="en" page="mac-linux"><TrackerComputers lang="en" /></HomePageClient>
  </>;
}
