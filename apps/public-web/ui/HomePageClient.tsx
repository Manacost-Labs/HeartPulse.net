'use client';

import type { ReactNode } from 'react';
import { PublicPageShell } from '@/src/app/shell/PublicPageShell';
import { trackerPath, type TrackerLang, type TrackerPage } from '@/src/app/routing/trackerPages';
import { usePublicAccess } from './usePublicAccess';
import { navigate } from './navigation';

/** The shell of the tracker pages; the account on `/?login` is AccountPageClient. */
export function HomePageClient({ lang = 'ru', page = 'home', children }: { lang?: TrackerLang; page?: TrackerPage; children: ReactNode }) {
  const access = usePublicAccess();
  return <PublicPageShell activeTab="home" pathname={trackerPath(page, lang)} access={access} navigate={navigate}>{children}</PublicPageShell>;
}
