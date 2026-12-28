/**
 * The addresses of the tracker pages. Every page has one language and a copy in the other: Russian at the
 * root, English under `/en/`. The pages paint their own bar, so the shell drops the site's navigation there.
 */
export type TrackerLang = 'ru' | 'en';
export type TrackerPage = 'home' | 'battlegrounds' | 'arena' | 'mulligan' | 'mac-linux';

const LANGS: readonly TrackerLang[] = ['ru', 'en'];
const PAGES: readonly TrackerPage[] = ['home', 'battlegrounds', 'arena', 'mulligan', 'mac-linux'];

export const trackerPath = (page: TrackerPage, lang: TrackerLang): string =>
  `${lang === 'en' ? '/en/' : '/'}${page === 'home' ? '' : `tracker/${page}/`}`;

const langByPath = new Map(LANGS.flatMap(lang => PAGES.map(page => [trackerPath(page, lang), lang] as const)));

/** The language of a tracker page; `null` for every other address. */
export function trackerPathLang(pathname: string): TrackerLang | null {
  return langByPath.get(pathname.endsWith('/') ? pathname : `${pathname}/`) ?? null;
}
