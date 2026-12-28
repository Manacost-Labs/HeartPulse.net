/**
 * What the app knows of one game besides its result, for scripts/dev-seed-player-games.ts:
 * the tribes, the anomaly, the opponents and the offered cards of a Battlegrounds game, the
 * starting hand and the opponent's cards of the other modes. Everything follows from the
 * number of the game, so the rest of the synthetic account does not depend on it.
 */
import { decodeDeckCardCounts } from '../server/deckCardData.js';

type CatalogCard = Record<string, unknown>;
type Minion = { id: string; tier: number };
type Opponent = { playerClass: string; opponentClass: string; deckCode?: string };

const TRIBES = ['ABERRATION', 'BEAST', 'DEMON', 'DRAGON', 'ELEMENTAL', 'MECHANICAL', 'MURLOC', 'NAGA', 'PIRATE', 'QUILBOAR', 'UNDEAD'];
const TRINKET_TURNS = [6, 9];
/** The starting hero of a class; `HERO_01` … is the numbering of the game. */
const CLASS_HEROES: Record<string, string> = { WARRIOR: 'HERO_01', SHAMAN: 'HERO_02', ROGUE: 'HERO_03', PALADIN: 'HERO_04', HUNTER: 'HERO_05',
  DRUID: 'HERO_06', WARLOCK: 'HERO_07', MAGE: 'HERO_08', PRIEST: 'HERO_09', DEMONHUNTER: 'HERO_10', DEATHKNIGHT: 'HERO_11' };

/** `count` neighbours of a list from the place `seed` names; the same numbers always give the same cards. */
const slice = <T>(items: readonly T[], seed: number, count: number): T[] =>
  Array.from({ length: Math.min(count, items.length) }, (_, index) => items[(seed * 7 + index * 3) % items.length])
    .filter((item, index, all) => all.indexOf(item) === index);

/** `catalog` is the HearthstoneJSON card list; empty offline, and then no game has details. */
export function createGameDetails(catalog: readonly CatalogCard[], heroes: readonly string[], minions: readonly Minion[]) {
  const idsOf = (type: string, pattern: RegExp) => catalog.filter(card => card.type === type && pattern.test(String(card.id))).map(card => String(card.id));
  const trinkets = idsOf('BATTLEGROUND_TRINKET', /^BG30_MagicItem_\d+$/);
  const anomalies = idsOf('BATTLEGROUND_ANOMALY', /^BG27_Anomaly_\d+$/);
  const idByDbf = new Map(catalog.map(card => [card.dbfId, String(card.id)]));
  const deckOf = (code?: string) => (code ? decodeDeckCardCounts(code).flatMap(({ dbfId, count }) => {
    const id = idByDbf.get(dbfId);
    return id ? Array.from({ length: count }, () => id) : [];
  }) : []);
  const classCards = (playerClass: string) => catalog.filter(card => card.collectible === true && card.cardClass === playerClass
    && String(card.id).startsWith('CORE_') && card.type !== 'HERO').map(card => String(card.id));

  return {
    battlegrounds(index: number, turns: number) {
      if (!catalog.length) return { opponents: [], detail: {} };
      const discovers = [4, 7, 10, 12].filter(turn => turn <= turns).map((turn, place) => {
        const offered = slice(minions.filter(minion => minion.tier === Math.min(6, 2 + place)).map(minion => minion.id), index + place, 3);
        return { turn, kind: 'discover', offered, picked: offered[(index + place) % offered.length] };
      });
      const chosen = TRINKET_TURNS.filter(turn => turn <= turns).map((turn, place) => {
        const offered = slice(trinkets, index * 2 + place, 4);
        return { turn, kind: 'trinket', offered, picked: offered[index % offered.length] };
      });
      const opponents = Array.from({ length: turns }, (_, turn) => heroes[(index * 5 + (turn % 7) * 11) % heroes.length]);
      return { opponents, detail: {
        races: slice(TRIBES, index, 5),
        ...(index % 2 === 0 ? { anomalyCardId: anomalies[index % anomalies.length] } : {}),
        offers: [...discovers, ...chosen].filter(offer => offer.offered.length).sort((left, right) => left.turn - right.turn),
      } };
    },

    duel(index: number, { playerClass, opponentClass, deckCode }: Opponent, wentFirst: boolean, ladder: boolean) {
      const deck = deckOf(deckCode);
      const opponentCards = slice(classCards(opponentClass), index, 9);
      const observed = opponentCards.length ? { opponentDeck: { observedCards: [...opponentCards, ...opponentCards.slice(0, 2)] } } : {};
      // The app reads the starting hand on the ladder only (docs/profile-upload.md of the client).
      if (!ladder) return observed;
      const initial = slice(deck, index, wentFirst ? 3 : 4);
      const replaced = initial.filter((_, place) => (index + place) % 3 === 0);
      const drawn = slice(deck, index + 5, replaced.length);
      const after = initial.map(cardId => (replaced.includes(cardId) ? drawn[replaced.indexOf(cardId)] ?? cardId : cardId));
      return { ...observed, heroCardId: CLASS_HEROES[playerClass], opponentHeroCardId: CLASS_HEROES[opponentClass],
        ...(initial.length ? { playerMulligan: { initial, kept: initial.filter(cardId => !replaced.includes(cardId)), replaced, after } } : {}) };
    },
  };
}
export type GameDetails = ReturnType<typeof createGameDetails>;
