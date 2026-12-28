import { useLayoutEffect, useRef } from 'react';
import { CABINET_NAV, cabinetPath, type CabinetSection } from '../../model/cabinetRoutes';

/**
 * The sections of the statistics, shown in the bar of the player's pages (src/app/shell/AccountBar.tsx, which
 * also owns the styles). Plain links; the public navigation bridge turns them into client navigations.
 *
 * No game counts here: `/modes` counts tracker events, which Standard and Wild share and which include Arena
 * run records, so a number would mislead.
 */
export function CabinetNav({ current }: { current: CabinetSection | null }) {
  const list = useRef<HTMLUListElement>(null);
  // On a phone the row scrolls sideways: bring the current section into view by
  // scrolling the row itself, never the page.
  useLayoutEffect(() => {
    const row = list.current;
    const item = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !item || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2);
  }, [current]);
  return (
    <nav className="player-cabinet-nav" aria-label="Разделы статистики">
      <ul ref={list}>
        {CABINET_NAV.map(item => (
          <li key={item.section}>
            <a href={cabinetPath({ section: item.section })} aria-current={item.section === current ? 'page' : undefined}>{item.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
