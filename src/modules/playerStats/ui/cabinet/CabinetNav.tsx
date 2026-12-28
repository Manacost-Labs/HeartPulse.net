import { useLayoutEffect, useRef } from 'react';
import { useLocationSearch } from '../../../../shared/navigation/locationSearch';
import { CABINET_NAV, cabinetPath, periodQuery, type CabinetSection } from '../../model/cabinetSections';

/**
 * The sections of the statistics, shown in the bar of the player's pages (src/app/shell/AccountBar.tsx, which
 * also owns the styles). Plain links; the public navigation bridge turns them into client navigations. The period
 * chosen on one page goes along to the next.
 *
 * No game counts here: `/modes` counts tracker events, Arena run records among them, so a number would differ
 * from the games the pages show.
 */
export function CabinetNav({ current }: { current: CabinetSection | null }) {
  const list = useRef<HTMLUListElement>(null);
  const search = useLocationSearch();
  const period = current ? periodQuery(search) : '';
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
            <a href={`${cabinetPath({ section: item.section })}${period}`} aria-current={item.section === current ? 'page' : undefined}>{item.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
