'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
import { PublicPageShell } from '@/src/app/shell/PublicPageShell';
import { usePublicAccess } from './usePublicAccess';
import { navigate } from './navigation';

const HomeAccountView = dynamic(() => import('./HomeAccountView'), { ssr: false });

export function HomePageClient({ login = false, children }: { login?: boolean; children?: ReactNode }) {
  const access = usePublicAccess();
  return <PublicPageShell activeTab="home" pathname={login ? '/profile/' : '/'} account={login}
    access={access} navigate={navigate}>
    {login ? <div style={{ minHeight: '100svh' }}>
      <HomeAccountView user={access.user} checking={access.checking || access.provisional} onAuthChange={access.onAuthChange} />
    </div> : children}
  </PublicPageShell>;
}
