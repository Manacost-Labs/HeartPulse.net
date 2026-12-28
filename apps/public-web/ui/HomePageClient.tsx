'use client';

import type { ReactNode } from 'react';
import { PublicPageShell } from '@/src/app/shell/PublicPageShell';
import { usePublicAccess } from './usePublicAccess';
import { navigate } from './navigation';

/** The tracker landing on `/`; the account on `/?login` is AccountPageClient. */
export function HomePageClient({ children }: { children: ReactNode }) {
  const access = usePublicAccess();
  return <PublicPageShell activeTab="home" pathname="/" access={access} navigate={navigate}>{children}</PublicPageShell>;
}
