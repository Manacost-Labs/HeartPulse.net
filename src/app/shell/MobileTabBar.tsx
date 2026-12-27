import { MoreHorizontal, UserRound } from 'lucide-react';
import { NavigationIcon } from './NavigationIcon';
import './MobileTabBar.css';

export function MobileTabBar({ menuOpen, onToggleMenu }: {
  menuOpen: boolean; onToggleMenu: () => void;
}) {
  return <nav className="arena-mobile-tabbar lg:hidden" aria-label="Основные разделы">
    <a href="/" className="arena-mobile-tabbar__item">
      <NavigationIcon id="home" size={28} />
      <span>Трекер</span>
    </a>
    <a href="/?login" className="arena-mobile-tabbar__item">
      <UserRound size={26} aria-hidden="true" />
      <span>Профиль</span>
    </a>
    <button type="button" className="arena-mobile-tabbar__item" popoverTarget="arena-mobile-menu"
      aria-expanded={menuOpen} aria-controls="arena-mobile-menu"
      onClick={event => { event.preventDefault(); onToggleMenu(); }}>
      <MoreHorizontal size={26} aria-hidden="true" />
      <span>Ещё</span>
    </button>
  </nav>;
}
