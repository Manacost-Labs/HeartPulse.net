import type { CSSProperties } from 'react';
import type { PanelId } from './trackerFeaturesCopy';
import { sceneFile, type LandingLang } from './trackerScenes';

/** `long`: a list that goes on below. `file`: a piece of the game scene instead of a panel of its own. */
type Panel = { size: Record<LandingLang, [number, number]>; long?: boolean; file?: string };

const same = (width: number, height: number) => ({ ru: [width, height], en: [width, height] }) satisfies Panel['size'];

/** Real panels at twice their size on the screen. */
const PANELS: Record<PanelId, Panel> = {
  pool: { size: same(700, 1832), long: true },
  counters: { size: { ru: [464, 788], en: [464, 756] } },
  archetype: { size: same(472, 876) },
  strategy: { size: same(548, 1206), long: true },
  secrets: { size: same(420, 352) },
  arena: { size: same(520, 1496), long: true },
  library: { size: { ru: [544, 1308], en: [530, 1308] }, long: true },
  graveyard: { size: same(472, 828) },
  warband: { size: same(988, 518), file: 'fight-popup' },
  lobby: { size: same(682, 104), file: 'fight-lobby' },
};
/** Short panels in the first row, long ones in the second. */
export const HOME_PANELS: PanelId[][] = [['archetype', 'pool'], ['counters', 'strategy'], ['secrets', 'library'], ['graveyard', 'arena']];

/** The panels of the overlay that open only at their moment, cut out of the program: the name first, the picture under it. */
export function TrackerPanels({ lang, copy, columns }: { lang: LandingLang; copy: { title: string; items: Partial<Record<PanelId, { title: string; text: string }>> }; columns: PanelId[][] }) {
  // Columns of the same length share their rows, so every name and every picture of a row starts on one line.
  const [first = []] = columns;
  const rows = columns.every(column => column.length === first.length) || undefined;
  return (
    <div className="tl-panels" data-rows={rows} style={{ '--columns': columns.length, '--lines': first.length * 2 } as CSSProperties} role="region" aria-label={copy.title} tabIndex={0}>
      {columns.map(column => (
        <div key={column[0]}>
          {column.map(id => (
            <figure key={id} data-panel={id} data-long={PANELS[id].long}>
              <figcaption><b>{copy.items[id]?.title}</b>{copy.items[id]?.text}</figcaption>
              <img src={sceneFile(`${PANELS[id].file ?? `panel-${id}`}-${lang}.webp`)} width={PANELS[id].size[lang][0]} height={PANELS[id].size[lang][1]} alt="" loading="lazy" decoding="async" />
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
