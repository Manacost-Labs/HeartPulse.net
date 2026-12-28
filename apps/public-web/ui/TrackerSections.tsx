import { useEffect, useRef } from 'react';
import type { SectionsCopy } from './trackerSectionsCopy';

/** The sections of the page under the bar. `current`: the one being read; on a narrow screen the row brings it into view. */
export function TrackerSections({ copy, current }: { copy: SectionsCopy; current: string | undefined }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = ref.current;
    const link = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
  }, [current]);
  return (
    <nav ref={ref} className="tl-sections" aria-label={copy.label}>
      {copy.items.map(({ label, href }) => (
        <a key={href} href={href} aria-current={href === `#${current}` ? 'location' : undefined}>{label}</a>
      ))}
    </nav>
  );
}
