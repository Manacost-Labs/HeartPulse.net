import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerComputers } from '@/apps/public-web/ui/TrackerComputers';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/tracker/mac-linux', 'HearthPulse — дек-трекер Hearthstone для Mac и Linux');

export default function Page() {
  return <>
    <SeoStructuredData path="/tracker/mac-linux" />
    <HomePageClient page="mac-linux"><TrackerComputers lang="ru" /></HomePageClient>
  </>;
}
