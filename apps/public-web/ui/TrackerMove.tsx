import './tracker-move.css';
import type { TrackerCopy } from './trackerLandingCopy';

/** What the program finds in the old trackers and the one history it makes of it: an example, drawn as text so it reads on a phone. */
export function TrackerMove({ copy }: { copy: TrackerCopy['move'] }) {
  const { found, result, note } = copy.example;
  return (
    <div className="tl-move">
      <div>
        <h2>{copy.title}</h2>
        <p className="tl-proof"><strong>{copy.proof.value}</strong> {copy.proof.text}</p>
        {copy.text.map(text => <p key={text}>{text}</p>)}
      </div>
      <figure className="tl-transfer">
        <ul>
          {found.map(({ name, text }) => (
            <li key={name} className="tl-transfer__box"><strong>{name}</strong><small>{text}</small></li>
          ))}
        </ul>
        <div className="tl-transfer__box tl-transfer__result">
          <img src="/hearthpulse-logo.webp" width={44} height={48} alt="" loading="lazy" decoding="async" />
          <div><strong>{result.name}</strong><small>{result.text}</small></div>
        </div>
        <figcaption>{note}</figcaption>
      </figure>
    </div>
  );
}
