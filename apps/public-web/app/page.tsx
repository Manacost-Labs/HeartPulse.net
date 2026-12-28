import type { Metadata } from 'next';
import { TrackerLanding } from '@/apps/public-web/ui/TrackerLanding';
import { AccountPageClient } from '@/apps/public-web/ui/AccountPageClient';
import { HomePageClient } from '@/apps/public-web/ui/HomePageClient';
import { type PageSearchParams } from '@/apps/public-web/lib/searchParams';
import { seoPageMetadata } from '@/apps/public-web/lib/seoPageMetadata';
import { SeoStructuredData } from '@/apps/public-web/ui/SeoStructuredData';
import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';

export const viewport = GRAPHITE_VIEWPORT;

export const dynamic = 'force-dynamic';
const homeMetadata = seoPageMetadata('/', 'HearthPulse — Hearthstone');

/** `/?login` is the account page: its own tab title, noindex from the URL policy. */
export async function generateMetadata({ searchParams }: { searchParams: PageSearchParams }): Promise<Metadata> {
  const metadata = await homeMetadata({ searchParams });
  return 'login' in await searchParams ? { ...metadata, title: 'Личный кабинет — HearthPulse' } : metadata;
}

export default async function Page({ searchParams }: { searchParams: PageSearchParams }) {
  if ('login' in await searchParams) return <AccountPageClient />;
  return <>
    <SeoStructuredData path="/" />
    <HomePageClient><TrackerLanding /></HomePageClient>
  </>;
}
