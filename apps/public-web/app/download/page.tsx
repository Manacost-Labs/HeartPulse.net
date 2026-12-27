import '@/src/route-parchment.css';
import './download.css';
import type { Metadata } from 'next';
import { TrackerLanding } from '@/apps/public-web/ui/TrackerLanding';
import { SharedPageShell } from '@/apps/public-web/ui/SharedPageShell';
import { INDEXABLE_ROBOTS } from '@/src/shared/seo/robots';
import { loadAppDownloads } from '@/apps/public-web/lib/appDownloads';

// The release links refresh hourly; the page itself needs no request input.
export const revalidate = 3600;

const TITLE = 'Hearthpulse — бесплатный трекер колоды и оверлей для Hearthstone';
const DESCRIPTION = 'Трекер колоды, оверлей Полей сражений, статистика и реплеи. Бесплатно, без рекламы и Overwolf. Windows, macOS, Linux.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: 'https://hearthpulse.net/download/' },
  robots: INDEXABLE_ROBOTS,
  openGraph: {
    type: 'website', siteName: 'Hearthpulse', url: 'https://hearthpulse.net/download/', title: TITLE, description: DESCRIPTION,
    images: [{ url: 'https://hearthpulse.net/main_assets/app/app-battlegrounds.webp', width: 960, height: 533 }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

/** «Сделано в Hearthpulse» landing: what the app is, three screenshots, downloads; Russian and English without JavaScript. */
export default async function Page() {
  return <SharedPageShell pathname="/download/">
    <TrackerLanding release={await loadAppDownloads()} />
  </SharedPageShell>;
}
