import type { ReactNode } from 'react';
import { PlayerCabinetLayoutClient } from '@/apps/public-web/ui/PlayerCabinetLayoutClient';
import { GRAPHITE_VIEWPORT } from '@/apps/public-web/lib/graphiteViewport';

export const viewport = GRAPHITE_VIEWPORT;

// Every /me/ page reads the viewer's data in the browser only; the server renders the anonymous shell.
export const dynamic = 'force-dynamic';

/** The statistics section keeps its shell (navigation, mode counts) mounted across its pages. */
export default function Layout({ children }: { children: ReactNode }) {
  return <PlayerCabinetLayoutClient>{children}</PlayerCabinetLayoutClient>;
}
