import { PROFILE_URL } from './trackerScenes';

/** The main button. A browser that remembers its reader (lib/authPrefetch.ts) offers their profile instead of a new one. */
export function TrackerProfileLink({ className, create, mine }: { className: string; create: string; mine: string }) {
  return (
    <a className={className} href={PROFILE_URL}>
      <span data-viewer="guest">{create}</span>
      <span data-viewer="known">{mine}</span>
    </a>
  );
}
