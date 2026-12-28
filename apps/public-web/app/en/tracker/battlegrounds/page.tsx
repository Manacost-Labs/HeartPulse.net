import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerBattlegrounds } from '@/apps/public-web/ui/TrackerBattlegrounds';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/en/tracker/battlegrounds', 'HearthPulse, a Battlegrounds tracker with combat odds');

export default function Page() {
  return <>
    <SeoStructuredData path="/en/tracker/battlegrounds" />
    <HomePageClient lang="en" page="battlegrounds"><TrackerBattlegrounds lang="en" /></HomePageClient>
  </>;
}
