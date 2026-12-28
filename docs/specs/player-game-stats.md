# Player game statistics

## Objective

A signed-in player sees personal statistics on the account page `/profile/`
in the spirit of HSReplay «My Stats», in four tabs: Battlegrounds, Standard,
Wild and Arena. The games come from the desktop tracker through the existing
[tracker ingestion](tracker-ingestion.md); the site never parses logs and
adds no second upload path. Local tracking in the desktop application stays
authoritative; this page only reads what the tracker uploaded.

Owners: `server/modules/trackerIngestion` (upload, storage),
`server/modules/playerGames` (statistics payload check, aggregation),
`src/modules/playerStats` with its Valyro composition in
`src/features/playerStats` (the account tabs).

## Upload

The tracker keeps using `POST /api/v1/tracker/events/batch` with the OAuth
device-flow token of client `manacost-tracker` and scope `tracker.write`
([tracker ingestion](tracker-ingestion.md)): batches of 1–50 events,
idempotent by `eventId`, `202` with `accepted` and `rejected`. Authorization
and idempotency do not change. Why version 2 exists and what it costs:
[ADR 2026-10-23](../decisions/2026-10-23-tracker-events-schema-v2.md).

### Versions

- `schemaVersion: 1` stays what it was: an opaque, bounded payload. A v1
  event appears in the statistics only when its payload already carries the
  version 2 fields below; otherwise it is stored and ignored by the page.
- `schemaVersion: 2` uses the same event types and every v1 list field
  (`playerMulligan.*`, `opponentDeck.observedCards`, `finalBoard.minions`,
  `offeredCardIds`, `finalDeckCardIds`) with the same limits, and adds the
  statistics fields. `arena_draft_pick` and `collection_snapshot` are not
  checked further.
- A version 2 `battlegrounds_match`, `constructed_match`, `arena_match` or
  `arena_run` payload is at most 32 KiB (an event above it is rejected with
  `EVENT_LIMIT_EXCEEDED`) and is stored normalized: the documented fields of
  its type plus the v1 lists; any other field is dropped.
- An invalid statistics field, or a game time before 2014-01-01 or more than
  a day ahead of the server, does not reject the event. It is accepted and
  stored with its v1 lists and `statisticsError` (the first failing field),
  the statistics skip it, and the response adds
  `warnings: [{ eventId, code: "INVALID_STATISTICS", field }]` (present only
  when not empty). Fix the client; resending the same `eventId` changes
  nothing.
- An account stores at most 100 000 tracker events. A new event above the
  quota is rejected with `QUOTA_EXCEEDED`; a replay of a stored id is still
  acknowledged.
- `occurredAt` of a game is the time the game started; of `arena_run`, the
  time of the run's latest record.
- Send a game once, when it is over: the first stored copy of an `eventId`
  wins and later copies are only acknowledged.

Opponent names, BattleTags, chat and log lines are not part of any payload.
Free text (`deckName`, `archetype`, `opponentArchetype`) containing control or
bidi characters or anything shaped like a BattleTag (`#` and 3–6 digits) is an
invalid statistics field.

### Common game fields (v2)

- `durationSeconds`: integer, 0–14 400. Required.
- `turns`: integer, 0–200, optional. Constructed and Arena: the player's own
  turns; Battlegrounds: tavern turns.
- `result`: `win`, `loss` or `tie`. Required for `constructed_match` and
  `arena_match`; Battlegrounds derives it from the placement (top 4, Duos
  top 2). A tie counts as «not a win» in every win rate on the page, and
  every record shows it as a third number (`56–33–3`, `formatRecord`).

### `battlegrounds_match` (v2)

- `heroCardId`: card id of the hero played. Required.
- `placement`: 1–8; Duos 1–4. Required.
- `duos`: boolean, default `false`.
- `ratingBefore`, `ratingAfter`: 0–30 000 or null. The app cannot always read
  the rating after a game. The best and current rating then come from what is
  known of each game (`knownRatings`: before, then after). Such a game has no
  point on the line and no change of its own; the summary's change and a hero's
  net rating take it from the next game's `ratingBefore` of the same queue
  (`ratingMoves`; a next game from 0 or more than 500 points away is a season
  reset and is left out).
- `anomalyCardId`: card id or null.
- `races`: at most 6 of `ABERRATION`, `BEAST`, `DEMON`, `DRAGON`, `ELEMENTAL`,
  `MECHANICAL`, `MURLOC`, `NAGA`, `PIRATE`, `QUILBOAR`, `UNDEAD`. A tribe name
  the server does not know yet is left out and the game keeps its statistics;
  anything that is not a tribe name fails the field.
- `tavernTier`: 1–7.
- `finalBoard.minions`: at most 7 `{ cardId, attack, health, golden }`;
  attack and health 0–100 000.
- `combats`: at most 60 `{ turn, result, damageDealt, damageTaken,
  opponentHeroCardId }`; turn 1–60, result `win`/`loss`/`tie`, damage 0–200.
- `heroOptions`: at most 4 hero card ids offered at the start, including the
  one picked. Pick rate counts only games whose options include the hero.
- `offers`: at most 80 `{ turn, kind, offered, picked }`; kind `hero`,
  `discover`, `trinket`, `quest`, `reward`, `buddy` or `other`; `offered` at
  most 8 card ids; `picked` a card id or null.

Card ids match `[A-Za-z0-9_]{2,64}`.

### `constructed_match` (v2)

- `format`: `standard` or `wild`. Required.
- `ranked`: boolean, default `true`; casual games count in the totals only.
- `playerClass`, `opponentClass`: `DEATHKNIGHT`, `DEMONHUNTER`, `DRUID`,
  `HUNTER`, `MAGE`, `PALADIN`, `PRIEST`, `ROGUE`, `SHAMAN`, `WARLOCK`,
  `WARRIOR`. Required.
- `heroCardId`, `opponentHeroCardId`: optional card ids.
- `deckCode`: optional deck string, 4–256 base64 characters.
- `deckName`, `archetype`, `opponentArchetype`: optional text, at most 80
  characters, no control characters. The app sends HSGuru's English archetype
  names, versions before 0.16 sent Russian ones. Answers give an English name in
  the site's Russian (the archetype dictionary, `service/archetypeNames.ts`),
  distinct within the answer; a name with Cyrillic letters stays as sent. The
  stored event keeps what came, and the names as sent tell decks without a code
  apart (`deckId`) and find the global win rate, so a new translation breaks no
  link. The last known dictionary names the archetypes while it is refreshed; an
  answer made before it ever loaded is not kept by the server.
- `wentFirst`: boolean or null; `false` means the player had the coin.
- `rankBefore`, `rankAfter`: `{ starLevel, stars, legendRank }` or null;
  `starLevel` 1–51 as the client counts it (Bronze 10 = 1 … Diamond 1 = 50,
  Legend = 51), `stars` 0–3, `legendRank` 1–1 000 000 only with level 51.
  A ranked game's rank is `rankAfter`, or `rankBefore` when it has none
  (`gameRank`): Hearthpulse sends only `rankBefore`, so its players' current
  rank trails by one game. A Casual game has no rank. The best and current
  rank, the rank line, «Последние игры» and the chat's `!rank` all read it.
- v1 fields `playerMulligan` and `opponentDeck` stay as they were.

### `arena_match` (v2)

- `runId`: the run's id, 8–64 of `A-Z a-z 0-9 . _ : -`. Required.
- `playerClass`, `opponentClass`: class names as above. Required.
- `gameNumber`: 1–20, the game's place in the run. Required.
- `winsBefore` (0–12), `lossesBefore` (0–3): optional record before the game.
- `underground`: boolean, default `false`; `wentFirst`; `deckCode`.

### `arena_run` (v2)

- `runId`, `playerClass`, `wins` (0–12), `losses` (0–3). Required.
- `complete`: boolean or null. The page does not trust it alone: a run is over
  when it is `true`, when the score reached the limit of its Arena
  (`ARENA_LIMITS`: the regular Arena 5 wins or 2 losses, Underground 12 wins
  or 3 losses, [Blizzard's rules](https://hearthstone.blizzard.com/en-us/news/24208800))
  or when a newer run of the same Arena exists (`arenaRunIsOver`,
  `closeOlderRuns`).
- `underground`: boolean. v1 `finalDeckCardIds` stays as it was.

The newest `arena_run` record of a run is its score on the page, even when
not every game of the run was uploaded.

### Example

```json
{
  "events": [
    {
      "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4b",
      "type": "battlegrounds_match",
      "schemaVersion": 2,
      "occurredAt": "2026-10-22T15:04:11Z",
      "payload": {
        "durationSeconds": 1260,
        "turns": 13,
        "heroCardId": "BG20_HERO_242",
        "placement": 2,
        "duos": false,
        "ratingBefore": 6412,
        "ratingAfter": 6451,
        "races": ["BEAST", "DEMON", "MECHANICAL", "NAGA", "UNDEAD"],
        "tavernTier": 6,
        "finalBoard": {
          "minions": [
            { "cardId": "BG25_008", "attack": 48, "health": 51, "golden": true }
          ]
        },
        "combats": [
          { "turn": 1, "result": "tie", "damageDealt": 0, "damageTaken": 0 },
          { "turn": 2, "result": "win", "damageDealt": 3, "damageTaken": 0 }
        ],
        "heroOptions": ["BG20_HERO_242", "BG22_HERO_000"]
      }
    },
    {
      "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4c",
      "type": "constructed_match",
      "schemaVersion": 2,
      "occurredAt": "2026-10-22T19:10:00Z",
      "payload": {
        "format": "standard",
        "ranked": true,
        "result": "win",
        "durationSeconds": 540,
        "turns": 9,
        "playerClass": "DEATHKNIGHT",
        "opponentClass": "MAGE",
        "deckCode": "AAECAfHhBAA=",
        "deckName": "Blood DK",
        "archetype": "Blood Death Knight",
        "wentFirst": false,
        "rankBefore": { "starLevel": 46, "stars": 2 },
        "rankAfter": { "starLevel": 46, "stars": 3 },
        "playerMulligan": { "initial": ["CARD_1"], "kept": ["CARD_1"] }
      }
    },
    {
      "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4d",
      "type": "arena_match",
      "schemaVersion": 2,
      "occurredAt": "2026-10-22T20:00:00Z",
      "payload": {
        "result": "loss",
        "durationSeconds": 720,
        "runId": "arena-0199b2d2-0001",
        "playerClass": "PALADIN",
        "opponentClass": "ROGUE",
        "gameNumber": 5,
        "winsBefore": 3,
        "lossesBefore": 1
      }
    },
    {
      "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4e",
      "type": "arena_run",
      "schemaVersion": 2,
      "occurredAt": "2026-10-22T21:30:00Z",
      "payload": {
        "runId": "arena-0199b2d2-0001",
        "playerClass": "PALADIN",
        "wins": 6,
        "losses": 3,
        "complete": true
      }
    }
  ]
}
```

A v2 event with an invalid statistics field is still accepted and named in
`warnings`; an event above the size limit or the quota is rejected:

```json
{
  "accepted": [
    "0199b2d2-7cc7-7d75-bcea-7d28b628ef4b",
    "0199b2d2-7cc7-7d75-bcea-7d28b628ef4d"
  ],
  "rejected": [
    { "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4e",
      "code": "QUOTA_EXCEEDED" }
  ],
  "warnings": [
    { "eventId": "0199b2d2-7cc7-7d75-bcea-7d28b628ef4d",
      "code": "INVALID_STATISTICS", "field": "gameNumber" }
  ]
}
```

## Storage

The statistics read `tracker_profile_events`
(`server/modules/trackerIngestion`) through that module's
`listEvents(userId, { types, since, limit })` and `countEventsByField`; there
is no second table. The ingestion module creates the index
`(user_id, event_type, occurred_at DESC)` at start-up (`CREATE INDEX IF NOT
EXISTS`, no separate migration step). Rows cascade-delete with the account.
Development databases seeded by an early build of this branch may hold an
unused `player_games` table; it can be dropped by hand.

## Switch

The account statistics are off unless `PLAYER_STATS_ENABLED=1`: then the
routes below exist and `GET /api/account/game-stats/modes` answers
`{ "modes": { "battlegrounds": 2, "standard": 0, "wild": 3, "arena": 0 },
"battlegroundsQueues": { "solo": 0, "duos": 2 } }`: the readable version 2
games and runs per tab, Standard and Wild apart (by the payload's `format`),
and the Battlegrounds games per queue (by `duos`; `battlegrounds` is their
sum). Each tab counts events by one top-level payload field
(`countEventsByField`, Arena by `underground`), so an event stored with a
`statisticsError` opens no tab; the answer is cached and dropped like the
statistics below. Since 2026-11-26 Standard and Wild no longer both count
every `constructed_match`, and `battlegroundsQueues` is new. The account's
«Моя статистика» tab shows the statistics when a count is above zero, with a
mode choice only for such a mode, and opens Battlegrounds on Duos when Solo
has no games (`openOnDuos`); while off (404) or without events it shows
«Пока игр нет», what will appear and «Установить Hearthpulse» (`/download/`).

The views (`src/features/playerStats`, profile redesign of 2026-11-07) put
one dark header strip on top: the mode and period switches and four numbers
of the shown mode (Standard and Wild: win rate, games, best rank, time;
Battlegrounds: best rating, average place, games, time; Arena: average wins,
best run, game win rate, time). Below it, Standard and Wild show deck cards
(class art, the key cards of a readable code, win rate against 50%, record,
the line of `decks[].results`),
the rank line, a matchup heat grid (own classes × opponent classes plus
«Всего»; turned on phones; under five games uncoloured) and «Последние
игры» with the replay's link preview and «Смотреть». Battlegrounds shows
the placement columns, the rating line, the strongest final board of the games
on that line, heroes with portraits and the latest games; Arena its runs and classes. There are no separate class, archetype or
opponent tables: the decks and the heat grid carry the same numbers. The
derived values live in `src/modules/playerStats/model/profileView.ts`, the
Russian and English copy in `model/profileText.ts`.
Version 2 events are accepted in both states.

An owner may show the same statistics on their public profile; the public
copy, its routes and its limits are in
[public profiles](public-profiles.md#public-statistics). The views read the
public copy through `GameStatsSourceContext` and show its dates without a
time (`useGameDateFormat`).
In production the variable lives in `/etc/hs-arena/hs-arena.env` (the
`EnvironmentFile` of `deploy/hs-arena.service`); a release does not set it, so
switching on is adding the line there and restarting `hs-arena.service`.

## Statistics: `GET /api/account/game-stats`

The site's own account session (the cookie the page sends; the site's
session token as `Authorization: Bearer` works the same), never a tracker
token, no CORS; 401 without a session, 400 for an unknown parameter value,
120 requests per minute per address. Query: `mode` (required), `period` `all`
(default), `7`, `30`, `90` days or `season` (since the first day of the
current month, the Hearthstone ranked season, counted in UTC); for
Battlegrounds `duos` `0`/`1` and `mmr`, the global bracket `TOP_50_PERCENT`
(default), `TOP_20_PERCENT`, `TOP_5_PERCENT` or `TOP_1_PERCENT`; for Arena
`underground` `0` or `1`, one of the two Arenas (both when absent; the
public copy does not take it). The server
reads at most the newest 5 000 events of the mode and period (Battlegrounds:
Solo and Duos together; Standard and Wild together), then filters.

Every answer has `games` (count); a mode or filter without games shows
«В этом режиме пока нет игр» or «За выбранный период игр нет». An answer is
cached per account and query for five minutes, and storing new events of the
account drops its cache.

- Battlegrounds: `summary` (highest rating, average placement, games, time
  played, placement counts 1–8, top-4 rate, first places), `ratingSeries`
  (per game: time, hero, placement, rating after, change, final board),
  `heroes` (games, net rating, average placement, placement counts, combat
  win rate by turn, times offered/picked when the client sent hero options),
  `strongest` (the final board with the most attack and health together and
  its game; null without a board) and `placeGames` (per place, the newest 40
  games: id and hero). `recentGames` have `tavernTier` and the final `board`,
  with or without a rating. The public copy has none of these, and `cards`
  and `cardMeta` there name only what it shows.
- Standard and Wild: `summary` (games, wins, win rate, average duration and
  turns, time played, best and current rank, coin/first split, `streak` of
  equal results up to the newest game; ranks as read under
  `constructed_match` above), `rankSeries` (each ranked game's rank),
  `decks` (the 40 with the most games and the 3 played last; each with
  `results`: its latest results, oldest first, at most
  30, for the deck's win rate line; the public copy keeps them, since
  results carry no time), `archetypes`, `opponentClasses`,
  `opponentArchetypes` (every game of the answer whose opponent archetype the
  tracker recognised, by opponent class and archetype, at most 40 rows; empty
  in the public copy), `matchups` (own class × opponent class), `lengths`
  (results by turns: 1–5, 6–7, 8–9, 10–11, 12 and more).
- Arena: `summary` (runs, average wins, best run, `fullRuns` that reached all
  the wins of their Arena, `byArena` with the runs and average wins of
  `regular` and `underground` apart, game win rate, time played), `runs`,
  `classes`. Averages, also of a class, count finished runs only and are null
  without one, so a run just started does not pull them down. `byArena` names
  both Arenas also in an answer about one. A run has the `deckCode` of its
  newest game that carries one; the public copy leaves it out.
- `keyCards` of a deck or a run: up to six card ids it is known by, its
  legendaries first and then the most expensive cards, as the app picks them;
  empty when the code does not read. `cards` names them.

Every mode also has `recentGames`: up to 50 newest games of the answer
(Battlegrounds: of the chosen Solo or Duos), newest first, each with `id`
(the tracker event id), `startedAt`, `durationSeconds`, `result`, `turns` and
`replayId`, plus per mode: Standard and Wild `playerClass`, `opponentClass`,
`deckName`, `archetype`, `opponentArchetype`, `ranked`, `rankAfter` and
`rank` (the rank the page shows: `rankAfter`, else `rankBefore`; null for
Casual; the page falls back to `rankAfter` when an older answer lacks it);
Battlegrounds `heroCardId`, `placement`, `ratingAfter`, `delta`; Arena
`playerClass`, `opponentClass`, `gameNumber`, `underground`. `replayId` is the
account's live web replay of that game ([web replays](web-replays.md): the
app sends the game's event id with the upload), or null; it is looked up on
every answer, outside the five-minute cache, so an upload or a delete shows at
once. The page lists them as «Последние игры» (ten per page) with «Смотреть»
for a replay.

Each entry of `decks` has `id`: a 16-character URL-safe digest of `key`,
the deck's address on the statistics pages (`/me/<format>/decks/<id>/`).

## Cabinet API

The section `/me/` ([player statistics pages](player-stats-pages.md)) reads
these with the same session rule (cookie or the site token, never a tracker
token, no CORS, `Cache-Control: no-store`, 401 without a session), the same
switch (absent while `PLAYER_STATS_ENABLED` is not `1`), 120 requests per
minute per address (`/api/account/game-stats` and `/api/account/games` each:
the pages prepare their neighbours, about 45 answers when a player walks
through everything) and the same bound of the newest 5 000 events. Every read
is scoped to the session's account: no parameter names an account. Unknown
query values and impossible combinations answer 400 `{ error }`; a failing
read 503.

- `GET /api/account/game-stats/overview?period=`: every mode in short from
  the cached mode answers (no paid comparison): `battlegrounds` and `duos`
  (`games`, `averagePlacement`, `top4Rate`, `currentRating`, `highestRating`,
  `ratingChange`, `series` of `{ startedAt, rating }`), `standard` and `wild`
  (`games`, `wins`, `winrate`, `currentRank`, `bestRank`, `series` of
  `{ startedAt, value, rank }`), `arena` (`runs`, `games`, `averageWins`,
  `gameWinrate`, `bestRun`); series oldest first, at most 100 points;
  `latestGames` (the newest 10 history rows of every mode), `latestDecks` (the
  three decks played last, with `format`), `lastGameAt` (the newest game of
  the whole history, whatever the period) and `cards` (the names shown).
- `GET /api/account/game-stats/battlegrounds/heroes/<heroCardId>?period&duos&mmr`:
  the Battlegrounds answer computed from this hero's games only, plus `hero`
  (its `heroes` entry, or null without games); `cards` always names the hero,
  also when the filters leave none of its games. Global comparison as above.
- `GET /api/account/game-stats/<standard|wild>/decks/<deckId>?period`: the
  constructed answer computed from this deck's games only (its
  `opponentArchetypes` are the deck's), plus `deck` (its `decks` entry, or
  null) and `cardList` (every card with name, cost, count and `legendary`,
  by cost; empty when the code does not read).
- `GET /api/account/games`: the game history, newest first, 20 per page. Query:
  `mode` (any when absent), `duos` `0` (Solo only) or `1` (Duos only; either
  implies Battlegrounds, absent means both), `period`, `class` and
  `opponentClass` (Standard, Wild, Arena), `hero` (a hero card id; implies
  Battlegrounds), `deck` (a deck id; Standard or Wild), `underground` (`0`
  or `1`; implies Arena), `result` (`win`, `loss`), `search` (at most 60
  characters; every word must be in the hero's name, or in the deck,
  archetype or class names), `tz` (an IANA time zone for `days`, UTC when
  absent or unknown to the server), `page` (1–10 000).
  Answer: `games` (rows: `id`, `mode`, `startedAt`, `durationSeconds`, `result`,
  `turns`, `replayId`; Battlegrounds `heroCardId`, `placement`, `duos`,
  `ratingAfter`, `delta`; Standard and Wild `playerClass`, `opponentClass`,
  `deckId`, `deckName`, `archetype`, `opponentArchetype`, `ranked`, `rankAfter`,
  `rank` (as in `recentGames`);
  Arena `playerClass`, `opponentClass`, `runId`, `gameNumber`, `underground`;
  Battlegrounds rows also have `tavernTier` and the final `board`, the others
  `keyCards`),
  `days` (every day of the page: `day`, `games`, `wins`, `losses`,
  `averagePlacement`, summed over the whole filtered day; places are neither
  wins nor losses),
  `pagination` (`page`, `pageSize`, `totalItems`, `totalPages`), `truncated`
  (the 5 000 bound was reached; older games are not counted), `cards` (names
  of the page) and `cardMeta` of its minions. A page past the end has no
  games. The rows of an account,
  mode family and period are cached for five minutes and dropped with the
  statistics cache when events are stored or deleted; `replayId` is looked up on
  every answer.
- `GET /api/account/games/<gameId>`: one game of the account: the row fields,
  the mode's full detail (`battlegrounds`, `constructed` with `deckId`, or
  `arena`), `cardLists` (`mulligan`, `opponentCards`, `finalDeck`: card ids
  of the v1 lists), `decks` (`own` from the deck code, else from `finalDeck`,
  and `opponent` from the seen cards: `cardId`, `name`, `cost`, `count`,
  `legendary`, cheapest first; empty for Battlegrounds and for a code the site
  cannot read), `previousId` and `nextId` (the account's games of any mode
  around it, null at the ends and past the 5 000 bound), `run` (every game of
  its Arena run, oldest first: `id`, `opponentClass`, `result`) and `cards`
  (names of every card id shown). Another
  account's game, a missing or malformed id, an Arena run record and an event
  without statistics all answer the same 404 `{ "error": "Игра не найдена" }`.

### Global comparison

The «vs Global» values use only data the site already publishes, read in
process through `server/app/playerGamesGlobalSources.ts` and cached for an
hour per query:

- Battlegrounds heroes: average placement, pick rate and placement
  distribution from the HSReplay mirror (`/api/bg/heroes`, selected `mmr`
  bracket, current patch), combat win rate by turn from the hero detail for
  the eight most played heroes. Duos has no placement distribution.
- Standard and Wild: archetype win rate from the HSGuru meta (all ranks,
  past week) matched by English or Russian name, class win rate as the
  games-weighted mean of its archetypes. There is no global class-vs-class
  constructed matchup, so the matchup grid has no comparison.
- Arena: no global comparison. The only per-class Arena dataset with run
  results is Firestone's, whose data the site may not use; Arena answers carry
  `global.availability: "none"` and the page shows no note about it.

These datasets are paid sections of the site. The comparison is filled only
when the viewer has that section's entitlement (Wild uses Standard's);
otherwise `global.availability` is `subscription` and every global field is
`null`. A failing source gives `unavailable`. The page hides a comparison
whose value is `null` instead of inventing one.

Card and hero names come from HearthstoneJSON (`HEARTHSTONE_RU_CARDS_URL`),
loaded once a day; without them the page shows card art only.

On the page a comparison is called «в среднем по данным Hearthpulse»; the
page names no third-party source. Whether the site may show the Battlegrounds
and constructed datasets this way is the owner's decision (legal review
L-M4); switching `PLAYER_STATS_ENABLED` off hides every comparison.

## Own data: export and deletion

Independent of the switch, the account page lists what the tracker stored
and lets the player take it out or erase it (right of access and erasure):

- `GET /api/account/tracker-data`: `{ events, firstOccurredAt,
  lastOccurredAt }` of the account's tracker events;
- `GET /api/account/tracker-data/export`: every stored event of the account
  as one JSON file (`hearthpulse-tracker-data-YYYY-MM-DD.json`, events
  oldest first with `receivedAt`), streamed; 10 exports per hour per address.
  The server reads it page by page (at most 200 events or about 1 MiB a page),
  waits while the client has not taken the data and yields between pages, so
  an export never holds the whole history in memory or the server busy; one
  export per account runs at a time, a second one meanwhile gets 429;
- `DELETE /api/account/tracker-data`: deletes every tracker event of the
  account, `{ deleted }`; the statistics cache of the account is dropped.

All three need the site session (`no-store`, 401 without it); the deletion
is a cookie mutation and follows the site's CSRF rule. The block «Данные
приложения» appears on the account page only while events are stored; the
deletion asks for confirmation. Retention: events stay while the account
exists or until the player deletes them; deleting the account deletes them.
The privacy policy (`src/modules/legalPages/content.json`, section 6) says
the same.

## Development data

`npx tsx scripts/dev-seed-player-games.ts --dev-database --create-user` (or
`--user <id>`, with `--reset` to replace them) writes about 570 realistic
synthetic tracker events (`schemaVersion` 2), with the gaps of the real app
(only `rankBefore`, some games without `ratingAfter`, both Arenas), through
the same validation and storage as uploads, and with `--create-user` prints a
local session cookie. It writes only to `ECOSYSTEM_DB_FILE` and refuses
without `--dev-database`, with `NODE_ENV=production`, for a database whose
real path is under `/var/lib`, `/srv`, `/opt` or `/etc`, and for one with more
than 50 accounts. It takes real card ids from HearthstoneJSON; when that is
reachable, games also have tribes, opponents, offered cards, starting hands and
the opponent's cards (`scripts/devSeedGameDetails.ts`).
