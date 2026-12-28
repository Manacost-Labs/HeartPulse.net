import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerMulligan } from '@/apps/public-web/ui/TrackerMulligan';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/tracker/mulligan', 'HearthPulse — оценка карт на муллигане в Hearthstone');

export default function Page() {
  return <>
    <SeoStructuredData path="/tracker/mulligan" />
    <HomePageClient page="mulligan"><TrackerMulligan lang="ru" /></HomePageClient>
  </>;
}
