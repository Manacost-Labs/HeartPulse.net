import type { FeaturesCopy, PanelId } from './trackerFeaturesCopy';
import { sceneFile, type LandingLang } from './trackerScenes';

type Panel = { id: PanelId; size: Record<LandingLang, [number, number]>; long?: boolean };

const same = (width: number, height: number) => ({ ru: [width, height], en: [width, height] }) satisfies Panel['size'];

/** Real panels at twice their size on the screen, in columns of about one height. `long`: a list that goes on below. */
const COLUMNS: Panel[][] = [
  [{ id: 'pool', size: same(700, 1832), long: true }, { id: 'counters', size: { ru: [464, 788], en: [464, 756] } }],
  [{ id: 'archetype', size: same(472, 876) }, { id: 'strategy', size: same(548, 1206), long: true }],
  [{ id: 'secrets', size: same(420, 352) }, { id: 'arena', size: same(520, 1496), long: true }],
  [{ id: 'library', size: { ru: [544, 1308], en: [530, 1308] }, long: true }, { id: 'graveyard', size: same(472, 828) }],
];

/** The panels of the overlay that open only at their moment, cut out of the program. */
export function TrackerPanels({ lang, copy }: { lang: LandingLang; copy: FeaturesCopy['panels'] }) {
  return (
    <div className="tl-panels" role="region" aria-label={copy.title} tabIndex={0}>
      {COLUMNS.map(column => (
        <div key={column[0]?.id}>
          {column.map(({ id, size, long }) => (
            <figure key={id} data-panel={id} data-long={long}>
              <img src={sceneFile(`panel-${id}-${lang}.webp`)} width={size[lang][0]} height={size[lang][1]} alt="" loading="lazy" decoding="async" />
              <figcaption><b>{copy.items[id].title}</b>{copy.items[id].text}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
