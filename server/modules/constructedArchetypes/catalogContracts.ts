export type StandardMetaClassKey =
  | 'deathknight'
  | 'demonhunter'
  | 'druid'
  | 'hunter'
  | 'mage'
  | 'paladin'
  | 'priest'
  | 'rogue'
  | 'shaman'
  | 'warlock'
  | 'warrior';

export type ConstructedArchetypeFormat = 'standard' | 'wild';

export type ConstructedArchetypeBuild = {
  deckCode: string;
  games: number | null;
  winrate: number | null;
  sourceUrl: string;
  updatedAt: string | null;
  classKey: StandardMetaClassKey | null;
  sampleRank: string;
  samplePeriod: string;
  /** `replays`: built from replays, not HSGuru deck stats. */ sampleSource?: 'stats' | 'replays';
};

export type ConstructedArchetypeItem = {
  slug: string;
  archetype: string;
  archetypeLabel: string;
  translated: boolean;
  classKey: StandardMetaClassKey | null;
  format: ConstructedArchetypeFormat;
  games: number;
  winrate: number | null;
  popularity: number | null;
  turns: number | null;
  durationMinutes: number | null;
  climbingSpeed: number | null;
  deckCount: number;
  builds: ConstructedArchetypeBuild[];
  sourceUrl: string;
};

export type ConstructedArchetypeCatalog = {
  format: ConstructedArchetypeFormat;
  formatLabel: string;
  patch: string;
  /** HSGuru period of the catalog (`black_empire_ban`, `black_empire`, `patch_36.6.3`), null when the source omits it. */
  period: string | null;
  /** Periods the source can build the catalog for; the Bans window among them opens the pages. */
  availablePeriods: string[];
  minimumGames: number;
  updatedAt: string | null;
  coverage: Record<string, unknown>;
  items: ConstructedArchetypeItem[];
};
