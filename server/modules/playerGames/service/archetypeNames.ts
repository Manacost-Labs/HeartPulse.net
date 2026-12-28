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

/** Reads the site's dictionary; one that is late or fails gives way to the last one that answered. */
export function createArchetypeDictionary(load: LoadArchetypeNames | undefined): () => Promise<ArchetypeDictionary> {
  let known: LabelArchetypes | null = null;
  return async () => {
    if (!load) return { ready: true, naming: () => asSent };
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>(resolve => { timer = setTimeout(resolve, DICTIONARY_WAIT_MS); });
    try {
      // A late answer still becomes the known one, for the next read.
      await Promise.race([load().then(labels => { known = labels; }), late]);
    } catch {
      // The last known dictionary, or the names as sent.
    } finally {
      clearTimeout(timer);
    }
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
