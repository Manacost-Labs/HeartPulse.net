'use client';

import dynamic from 'next/dynamic';
import { GraphitePageShell } from '@/src/app/shell/GraphitePageShell';
import { usePublicAccess } from './usePublicAccess';
import { navigate } from './navigation';

const HomeAccountView = dynamic(() => import('./HomeAccountView'), { ssr: false });

/** The account and the sign-in, `/?login`. */
export function AccountPageClient() {
  const access = usePublicAccess();
  return <GraphitePageShell pathname="/profile/" access={access} navigate={navigate}>
    <div style={{ minHeight: '100svh' }}>
      <HomeAccountView user={access.user} checking={access.checking || access.provisional} onAuthChange={access.onAuthChange} />
    </div>
  </GraphitePageShell>;
}
