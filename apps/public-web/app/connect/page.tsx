import { seoStaticPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { ApplicationConnectPageClient } from '@/apps/public-web/ui/ApplicationConnectPageClient';
import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';

export const viewport = GRAPHITE_VIEWPORT;

export const generateMetadata = seoStaticPageMetadata('/connect');

export default function Page() {
  return <ApplicationConnectPageClient />;
}
