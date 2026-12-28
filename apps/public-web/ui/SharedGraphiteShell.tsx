'use client';
import type { ReactNode } from 'react';
import { GraphitePageShell } from '@/src/app/shell/GraphitePageShell';
import { usePublicAccess } from './usePublicAccess';
import { navigate } from './navigation';

/**
 * The Graphite shell of the pages players share by link: a replay and the year in review. Their content is
 * server-rendered and arrives as children.
 */
export function SharedGraphiteShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  const access = usePublicAccess();
  return <GraphitePageShell pathname={pathname} access={access} navigate={navigate}>{children}</GraphitePageShell>;
}
