import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';
import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { TrackerBattlegrounds } from '@/apps/public-web/ui/TrackerBattlegrounds';

export const viewport = GRAPHITE_VIEWPORT;
export const generateMetadata = seoStaticPageMetadata('/tracker/battlegrounds', 'HearthPulse — трекер Полей сражений с шансами на бой');

export default function Page() {
  return <>
    <SeoStructuredData path="/tracker/battlegrounds" />
    <HomePageClient page="battlegrounds"><TrackerBattlegrounds lang="ru" /></HomePageClient>
  </>;
}
