import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerMulligan } from '@/apps/public-web/ui/TrackerMulligan';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/en/tracker/mulligan', 'HearthPulse, card grades on the Hearthstone mulligan');

export default function Page() {
  return <>
    <SeoStructuredData path="/en/tracker/mulligan" />
    <HomePageClient lang="en" page="mulligan"><TrackerMulligan lang="en" /></HomePageClient>
  </>;
}
