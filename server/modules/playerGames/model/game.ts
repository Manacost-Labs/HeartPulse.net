export const PLAYER_GAME_MODES = ['battlegrounds', 'standard', 'wild', 'arena'] as const;
export type PlayerGameMode = typeof PLAYER_GAME_MODES[number];

export const HEARTHSTONE_CLASSES = [
  'DEATHKNIGHT', 'DEMONHUNTER', 'DRUID', 'HUNTER', 'MAGE', 'PALADIN',
  'PRIEST', 'ROGUE', 'SHAMAN', 'WARLOCK', 'WARRIOR',
] as const;
export type HearthstoneClass = typeof HEARTHSTONE_CLASSES[number];

export const BATTLEGROUNDS_RACES = [
  'ABERRATION', 'BEAST', 'DEMON', 'DRAGON', 'ELEMENTAL', 'MECHANICAL', 'MURLOC',
  'NAGA', 'PIRATE', 'QUILBOAR', 'UNDEAD',
] as const;

export const BATTLEGROUNDS_OFFER_KINDS = ['hero', 'discover', 'trinket', 'quest', 'reward', 'buddy', 'other'] as const;

export type GameResult = 'win' | 'loss' | 'tie';


export type BoardMinion = { cardId: string; attack: number; health: number; golden: boolean; keywords?: string[] };
export type CombatRound = {
  turn: number;
  result: GameResult;
  damageDealt: number;
  damageTaken: number;
  opponentHeroCardId: string | null;
};
export type BattlegroundsOffer = {
  turn: number;
  kind: typeof BATTLEGROUNDS_OFFER_KINDS[number];
  offered: string[];
  picked: string | null;
};

export type BattlegroundsDetail = {
  heroCardId: string;
  placement: number;
  duos: boolean;
  ratingBefore: number | null;
  ratingAfter: number | null;
  anomalyCardId: string | null;
  races: string[];
  tavernTier: number | null;
  finalBoard: BoardMinion[];
  combats: CombatRound[];
  heroOptions: string[];
  offers: BattlegroundsOffer[];
};

/** `starLevel` follows the game client: Bronze 10 = 1 … Diamond 1 = 50, Legend = 51. */
export type LadderRank = { starLevel: number; stars: number; legendRank: number | null };

export type ConstructedDetail = {
  ranked: boolean;
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  heroCardId: string | null;
  opponentHeroCardId: string | null;
  deckCode: string | null;
  deckName: string | null;
  archetype: string | null;
  opponentArchetype: string | null;
  wentFirst: boolean | null;
  rankBefore: LadderRank | null;
  rankAfter: LadderRank | null;
};

export type ArenaDetail = {
  runId: string;
  playerClass: HearthstoneClass;
  opponentClass: HearthstoneClass;
  gameNumber: number;
  winsBefore: number | null;
  lossesBefore: number | null;
  underground: boolean;
  wentFirst: boolean | null;
  deckCode: string | null;
};

/** `id` is the tracker event id; `startedAt` its `occurredAt`, the start of the game. */
type PlayerGameBase = {
  id: string;
  startedAt: number;
  durationSeconds: number;
  result: GameResult;
  turns: number | null;
};

/** One game read from a tracker event, in the shape the statistics aggregate. */
export type PlayerGame =
  | PlayerGameBase & { mode: 'battlegrounds'; battlegrounds: BattlegroundsDetail }
  | PlayerGameBase & { mode: 'standard' | 'wild'; constructed: ConstructedDetail }
  | PlayerGameBase & { mode: 'arena'; arena: ArenaDetail };

/** An `arena_run` event: the run's final or latest record, which wins over counting its games. */
export type ArenaRunRecord = {
  runId: string;
  playerClass: HearthstoneClass;
  wins: number;
  losses: number;
  complete: boolean | null;
  underground: boolean;
  occurredAt: number;
};

/** Battlegrounds wins are a top half finish: top 4 solo, top 2 in Duos. */
export function battlegroundsResult(placement: number, duos: boolean): GameResult {
  return placement <= (duos ? 2 : 4) ? 'win' : 'loss';
}

/** One comparable ladder value: four steps per star level, so a gained star always counts. */
export function ladderValue(rank: LadderRank): number {
  return rank.starLevel * 4 + rank.stars;
}

/**
 * The rank a ranked game shows: the rank after it, or the rank before it when
 * the client sent only that. Hearthpulse sends only `rankBefore`, so its
 * players' current rank trails by one game. A Casual game has no rank.
 */
export function gameRank(detail: Pick<ConstructedDetail, 'ranked' | 'rankBefore' | 'rankAfter'>): LadderRank | null {
  return detail.ranked ? detail.rankAfter ?? detail.rankBefore : null;
}

/**
 * What ends an Arena run: the regular Arena stops at 5 wins or 2 losses, Underground at 12 wins or 3 losses
 * (Hearthstone 32.4, June 2025). A regular run past those numbers was played by the longer rules, so it is measured by them.
 */
const ARENA_LIMITS = { regular: { wins: 5, losses: 2 }, long: { wins: 12, losses: 3 } } as const;
type RunScore = Pick<ArenaRunRecord, 'wins' | 'losses' | 'underground'>;
const arenaLimits = ({ wins, losses, underground }: RunScore) =>
  (underground || wins > ARENA_LIMITS.regular.wins || losses > ARENA_LIMITS.regular.losses ? ARENA_LIMITS.long : ARENA_LIMITS.regular);

/** The run won every game its Arena allows. */
export function arenaRunIsFull(run: RunScore): boolean {
  return run.wins >= arenaLimits(run).wins;
}

/** The score alone ends the run. */
export function arenaRunIsOver(run: RunScore): boolean {
  return arenaRunIsFull(run) || run.losses >= arenaLimits(run).losses;
}

/** The ratings a Battlegrounds game reports, before it first; the client may miss the one after a game. */
export function knownRatings(detail: Pick<BattlegroundsDetail, 'ratingBefore' | 'ratingAfter'>): number[] {
  return [detail.ratingBefore, detail.ratingAfter].filter((rating): rating is number => rating !== null);
}
