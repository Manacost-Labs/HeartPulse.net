/**
 * Path parameters of the section `/me/` on the client: the same patterns as the server's
 * (server/modules/playerGames/model/cabinet.ts) and shared/playerCabinetIds.ts, which a module may not import;
 * tests/player-cabinet-ids.test.ts holds the copies equal.
 */
export const HERO_CARD_ID_PATTERN = /^[A-Za-z0-9_]{2,64}$/;
export const DECK_ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;
/** A tracker event id (UUID), the id of a game. */
export const GAME_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
