import type { PlayerGame } from '../model/game.js';

/** The site's labels of one list's archetype names, distinct within the list; a name without a label may be missing. */
export type LabelArchetypes = (names: readonly string[]) => ReadonlyMap<string, string>;
export type LoadArchetypeNames = () => Promise<LabelArchetypes>;
export type NameArchetype = (name: string) => string;

const CYRILLIC = /[а-яё]/i;
/** The dictionary is remote behind its cache; a slow one never holds the page. */
const DICTIONARY_WAIT_MS = 1_500;
/** Looking a name up scans the dictionary. A format has about 150 archetypes; made-up names beyond this stay as sent. */
const MAX_LABELLED_NAMES = 200;

export const asSent: NameArchetype = name => name;

export type ArchetypeDictionary = {
  /** False when no dictionary has ever answered: the names are as sent, and the answer must not be cached. */
  ready: boolean;
  /** English names → the site's names, for the names of one list. Russian names (older app versions) stay as sent. */
  naming: (names: Iterable<string | null>) => NameArchetype;
};

/** For answers that show no archetypes: they wait for no dictionary. */
export const NO_ARCHETYPES: ArchetypeDictionary = { ready: true, naming: () => asSent };

/**
 * Reads the site's dictionary. Only the first read waits for it: a known one
 * answers at once and is refreshed behind the answer.
 */
export function createArchetypeDictionary(load: LoadArchetypeNames | undefined): () => Promise<ArchetypeDictionary> {
  let known: LabelArchetypes | null = null;
  return async () => {
    if (!load) return NO_ARCHETYPES;
    // A late answer still becomes the known one, for the next read; a failed one leaves the known one.
    const refresh = Promise.resolve().then(load).then(labels => { known = labels; }, () => {});
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>(resolve => { timer = setTimeout(resolve, DICTIONARY_WAIT_MS); });
    if (!known) await Promise.race([refresh, late]);
    clearTimeout(timer);
    const label = known;
    return { ready: label !== null, naming: names => {
      if (!label) return asSent;
      const english = new Set<string>();
      for (const name of names) {
        if (english.size >= MAX_LABELLED_NAMES) break;
        if (name && !CYRILLIC.test(name)) english.add(name);
      }
      const labels = label([...english]);
      return name => labels.get(name) || name;
    } };
  };
}

/** The archetype names of these games, their own and their opponents', in the games' order. */
export function archetypesOf(games: readonly PlayerGame[]): Array<string | null> {
  return games.flatMap(game => (game.mode === 'standard' || game.mode === 'wild'
    ? [game.constructed.archetype, game.constructed.opponentArchetype] : []));
}
