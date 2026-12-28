'use client';

import { useEffect, useMemo, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { GraphitePageShell } from '@/src/app/shell/GraphitePageShell';
import { loginUrlReturningTo } from '@/src/modules/identity/public';
import { CabinetLayout, parseCabinetPath } from '@/src/modules/playerStats/public';
import { useLocationSearch } from '@/src/shared/navigation/locationSearch';
import { playerCabinetTitle } from '@/apps/public-web/lib/playerCabinetTitle';
import { PlayerCabinetBody } from './PlayerCabinetBody';
import { navigate } from './navigation';
import { useCabinetNeighbours, useCabinetState, useInPlaceCabinet } from './playerCabinetState';
import { usePublicAccess } from './usePublicAccess';

/**
 * The shell of every `/me/` page, kept mounted by `app/me/layout.tsx` while the
 * player moves between them. It decides the section's state from the session
 * and the mode counts and renders the page of the address itself, so moving
 * inside the section asks the server for data only. `children` (the route's
 * own render) is what an address outside the section shows: «не найдена».
 */
export function PlayerCabinetLayoutClient({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const search = useLocationSearch();
  const access = usePublicAccess();
  const { state, retry } = useCabinetState(access);
  const page = useMemo(() => parseCabinetPath(pathname), [pathname]);
  useInPlaceCabinet(pathname);
  useCabinetNeighbours(state, pathname, search);
  useEffect(() => { if (page) document.title = playerCabinetTitle(page); }, [page]);
  return <GraphitePageShell pathname={pathname} access={access} navigate={navigate}>
    <CabinetLayout state={state}
      loginHref={loginUrlReturningTo(`${pathname}${search ?? ''}`)} onRetry={retry}>
      {page ? <PlayerCabinetBody key={pathname} page={page} /> : children}
    </CabinetLayout>
  </GraphitePageShell>;
}
