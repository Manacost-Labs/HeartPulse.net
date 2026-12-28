import './tracker-profile.css';
import type { FeaturesCopy } from './trackerFeaturesCopy';

const file = (name: string) => `/main_assets/app/window/profile-${name}`;

/**
 * The profile on the site, which the main button of this page creates: the page
 * friends open and the statistics on a phone. Both are real pages with a made-up
 * history, in Russian like the site; a phone shows the second one only.
 */
export function TrackerProfile({ copy }: { copy: FeaturesCopy['profile'] }) {
  return (
    <div className="tl-profile">
      <div className="tl-profile__stage">
        <picture>
          <source type="image/avif" srcSet={`${file('page-2026-12-1260.avif')} 1260w, ${file('page-2026-12-2520.avif')} 2520w`} sizes="(max-width: 1440px) 76vw, 1090px" />
          <img src={file('page-2026-12-1260.webp')} width={1260} height={800} alt={copy.pageAlt} loading="lazy" decoding="async" />
        </picture>
        <picture>
          <source type="image/avif" srcSet={`${file('phone-2026-12-390.avif')} 390w, ${file('phone-2026-12-780.avif')} 780w`} sizes="(max-width: 767px) 300px, 24vw" />
          <img src={file('phone-2026-12-780.webp')} width={390} height={820} alt={copy.phoneAlt} loading="lazy" decoding="async" />
        </picture>
      </div>
      <ul>
        {copy.points.map(point => (
          <li key={point.title}>
            <h3>{point.title}</h3>
            <p>{point.text}</p>
          </li>
        ))}
      </ul>
      <p className="tl-profile__note">{copy.note}</p>
    </div>
  );
}
