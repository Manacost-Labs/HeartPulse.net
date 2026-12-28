import type { PlayerGame } from '../model/game.js';

/** Resolves to the site's dictionary: any source's archetype name → the name the site shows. */
export type LoadArchetypeNames = () => Promise<(name: string) => string>;
export type NameArchetype = (name: string) => string;

const CYRILLIC = /[а-яё]/i;
/** The dictionary is remote behind its cache; a slow one leaves the uploaded names, it never holds the page. */
const DICTIONARY_WAIT_MS = 1_500;

const unchanged: NameArchetype = name => name;

async function dictionary(load: LoadArchetypeNames): Promise<NameArchetype> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<NameArchetype>(resolve => { timer = setTimeout(() => resolve(unchanged), DICTIONARY_WAIT_MS); });
  try {
    return await Promise.race([load(), late]);
  } catch {
    return unchanged;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One name per archetype in the statistics: the desktop app sends HSGuru's
 * English names («Zee Shaman») or, in older versions, Russian ones. Russian
 * names stay as sent; each name is looked up once per read.
 */
export async function archetypeNaming(load: LoadArchetypeNames | undefined): Promise<NameArchetype> {
  if (!load) return unchanged;
  const translate = await dictionary(load);
  if (translate === unchanged) return unchanged;
  const known = new Map<string, string>();
  return name => {
    let label = known.get(name);
    if (label === undefined) {
      label = CYRILLIC.test(name) ? name : translate(name) || name;
      known.set(name, label);
    }
    return label;
  };
}

/** The game with its own and its opponent's archetype named by the site. */
export function withArchetypeNames<Game extends PlayerGame>(game: Game, name: NameArchetype): Game {
  if (game.mode !== 'standard' && game.mode !== 'wild') return game;
  const { archetype, opponentArchetype } = game.constructed;
  if (archetype === null && opponentArchetype === null) return game;
  return { ...game, constructed: { ...game.constructed,
    archetype: archetype === null ? null : name(archetype),
    opponentArchetype: opponentArchetype === null ? null : name(opponentArchetype) } };
}
