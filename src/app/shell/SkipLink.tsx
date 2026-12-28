import { trackerPathLang } from '../routing/trackerPages';

/** The first stop of the keyboard on every page, in the language of the page. */
export function SkipLink({ pathname }: { pathname: string }) {
  const english = trackerPathLang(pathname) === 'en';
  return <a className="arena-skip-link" href="#main-content" lang={english ? 'en' : undefined}>{english ? 'Skip to the content' : 'К основному содержимому'}</a>;
}
