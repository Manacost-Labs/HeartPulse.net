import './tracker-platforms.css';
import { Check, Minus } from 'lucide-react';
import { TrackerHead } from './TrackerParts';
import { PLATFORMS_COPY } from './trackerPlatformsCopy';
import type { LandingLang } from './trackerScenes';

/** What works on which system, as a table: the first thing people ask about a tracker on a Mac, Linux or a phone. */
export function TrackerPlatforms({ lang }: { lang: LandingLang }) {
  const copy = PLATFORMS_COPY[lang];
  const cell = (value: boolean | string) => {
    if (typeof value === 'string') return value;
    const Icon = value ? Check : Minus;
    return <><Icon size={22} strokeWidth={value ? 3 : 2} aria-hidden="true" /><span className="sr-only">{value ? copy.yes : copy.no}</span></>;
  };
  return (
    <section id={`tracker-platforms-${lang}`} className="tl-band tl-band--platforms">
      <TrackerHead title={copy.title} lead={copy.lead} />
      <table className="tl-platforms" aria-label={copy.title}>
        <thead>
          <tr>
            <td />
            {copy.systems.map(({ name, note }) => <th key={name} scope="col">{name}<small>{note}</small></th>)}
          </tr>
        </thead>
        <tbody>
          {copy.rows.map(({ name, cells }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {cells.map((value, index) => <td key={copy.systems[index]?.name} data-has={value !== false || undefined}>{cell(value)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
