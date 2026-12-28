import type { ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import { AuthAvatar, type AuthUser } from '../../modules/identity/public';
// The light entry: the module's `public.ts` would bring every statistics page and its styles into this bar.
import { CabinetNav, cabinetSectionOfPath } from '../../modules/playerStats/public/index';
import './account-bar.css';

const PROFILE_URL = '/?login';

/**
 * The bar of the player's own pages. A signed-in player moves between the statistics sections in it; a guest
 * gets the tracker, the answers and the sign-in. Until the session is known the server HTML carries both, and
 * the browser's own memory of its reader (`data-hp-viewer`) picks one, so nothing changes after hydration.
 */
export function AccountBar({ pathname, user, checking, children }: {
  pathname: string;
  user: AuthUser | null;
  checking: boolean;
  /** The site search and the help menu. */
  children: ReactNode;
}) {
  const statistics = /^\/me(?:\/|$)/.test(pathname);
  const account = pathname === '/profile/';
  const viewer = user ? 'known' : checking ? undefined : 'guest';
  return (
    <header className="account-bar" data-viewer-state={viewer} data-statistics={statistics || undefined}>
      <div className="account-bar__inner">
        <a className="account-bar__brand" href="/">
          <img src="/hearthpulse-logo.webp" width={32} height={35} alt="" />
          <span>HearthPulse</span>
        </a>
        <div className="account-bar__sections" data-viewer="known">
          <CabinetNav current={statistics ? cabinetSectionOfPath(pathname) : null} />
        </div>
        {!statistics && (
          <nav className="account-bar__guest" data-viewer="guest" aria-label="О сайте">
            <a href="/">О трекере</a>
            <a href="/faq/">Вопросы</a>
          </nav>
        )}
        <div className="account-bar__tools">
          {children}
          <a className="account-bar__account" data-viewer="known" href={PROFILE_URL} aria-current={account ? 'page' : undefined}>
            {user ? <AuthAvatar user={user} size={32} /> : <UserRound size={20} aria-hidden="true" />}
            <span>Аккаунт</span>
          </a>
          {!account && <a className="account-bar__sign-in" data-viewer="guest" href={PROFILE_URL}>Войти</a>}
        </div>
      </div>
    </header>
  );
}
