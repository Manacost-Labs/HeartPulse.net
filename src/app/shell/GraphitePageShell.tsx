import type { ComponentProps, ReactNode } from 'react';
import { PublicPageShell } from './PublicPageShell';
import { AccountBar } from './AccountBar';
import './graphite-heading.css';
import './graphite-shell.css';

/** The shell of the player's own pages: account, statistics, public profile, replay, year in review, sign-in to the app. */
export function GraphitePageShell({ children, pathname, access, navigate }: {
  children: ReactNode;
} & Pick<ComponentProps<typeof PublicPageShell>, 'pathname' | 'access' | 'navigate'>) {
  return (
    <PublicPageShell activeTab="home" account pathname={pathname} access={access} navigate={navigate}
      bar={tools => <AccountBar pathname={pathname} user={access.user} checking={access.checking}>{tools}</AccountBar>}>
      {children}
    </PublicPageShell>
  );
}
