# Player statistics pages (`/me/`)

## Objective

A signed-in player opens a personal statistics section with its own address
per page, in the spirit of HSReplay «My Stats», instead of one tab of the
account page. Owner's decision of 2026-12-10: a separate section `/me/` with a
side navigation; account settings (subscription, sign-ins, contacts, decks,
the app's data export and deletion) stay on the account page `/?login`.
A public copy under `/id/<n>/` is not part of this version.

The data is the player's own games uploaded by the desktop tracker
([player game statistics](player-game-stats.md)); these pages add no upload
path and read only the account's own events.

Owners:

- `server/modules/playerGames`: the statistics, the game history, one game,
  per-hero and per-deck answers ([API](player-game-stats.md#cabinet-api)).
- `src/modules/playerStats`: client types, requests, hooks, the address model
  (`model/cabinetRoutes.ts`) and the section's vendor-free UI
  (`ui/cabinet/`): shell, side navigation, filters, header, states, Обзор.
- `apps/public-web/app/me/`: the Next routes; `ui/PlayerCabinetLayoutClient.tsx`
  composes the shell with `PublicPageShell` and the viewer's access.

## Why Next.js and a nested layout

The account page `/?login` and the public profile `/id/<n>/` are Next pages
of `apps/public-web` (README: every public HTML page is Next; new behaviour
goes into `src/modules/<domain>` behind `public.ts`). `/me/` follows them:

- One route file per address (`app/me/**/page.tsx`), so each page has its own
  URL, title, Back/Forward and code chunk, and the sessions that build the
  remaining pages each own their own route file and page component.
- `app/me/layout.tsx` holds the shell. A nested layout stays mounted while
  the visitor moves between `/me/` pages: the side navigation, the mode counts
  and the session state are loaded once, and only the page body changes.
- The layout itself renders the page of the address
  (`apps/public-web/ui/PlayerCabinetBody.tsx`, `parseCabinetPath`), so a move
  inside the section makes no request to Next: see «Instant switching». A
  route file gives its address a title and a 404 and renders nothing.
- The section's UI lives in `src/modules/playerStats/ui/cabinet/` and imports
  no `src/vendor` kit (modules may not, `docs/architecture/module-boundaries.md`).
  A mode page that wants the existing Valyro-based views of
  `src/features/playerStats` (heat grid, deck cards, placement charts) gets
  them from `PlayerCabinetBody.tsx`, the composition root, as the account page
  did through `AccountGameStatsSlot`.
- Viewer data is fetched in the browser from `/api/` and never rendered into
  server HTML (README «Rules»); the server render of every `/me/` page is the
  same anonymous shell with a loading state.

## Routes

All addresses end with `/` (`trailingSlash: true`); Nginx sends `/me` to
`/me/` and every `/me/…` address to Next with `noindex, nofollow` and
`Cache-Control: no-cache, no-store, must-revalidate`. Titles are
«{страница} — Моя статистика — HearthPulse»
(`apps/public-web/lib/playerCabinetMetadata.ts`, `robots: noindex, nofollow`).
Like `/?login`, the section is private and stays
out of the public SEO registry and the sitemap; the document caching list
(`documentCaching.mjs`) does not include it, so Next keeps `no-store`.

<!-- markdownlint-disable MD013 -->
| Address | Page | Built by |
| --- | --- | --- |
| `/me/` | Обзор | P1 |
| `/me/battlegrounds/` | Поля сражений | P2 |
| `/me/battlegrounds/heroes/<heroCardId>/` | one hero | P2 |
| `/me/standard/`, `/me/wild/` | Стандарт, Вольный | P3 |
| `/me/standard/decks/<deckId>/`, `/me/wild/decks/<deckId>/` | one own deck | P3 |
| `/me/arena/` | Арена | P4 |
| `/me/games/` | История игр | P4 |
| `/me/games/<gameId>/` | one game, with its web replay | P4 |
<!-- markdownlint-enable MD013 -->

Path parameters: `heroCardId` `[A-Za-z0-9_]{2,64}`, `deckId`
`[A-Za-z0-9_-]{16}`, `gameId` a tracker event UUID. The patterns live once in
`shared/playerCabinetIds.ts`, read by the API, the module and the routes.
A malformed id, or a game or deck the visitor does not have, answers HTTP 200
with the page's own not-found state («Игра не найдена», the deck's empty
state): the shell renders its page only in the browser, so the server cannot
set the status. A rewrite to `/_not-found/` from `proxy.ts` is not possible in
production (2026-12-10): Next 16 normalizes the rewrite's host `127.0.0.1` to
`localhost`, the router compares it with its own `127.0.0.1` origin from
`next start --hostname 127.0.0.1`, takes the rewrite for an external URL and
proxies it over https to its own http port (500). Every `/me/` page is
`noindex`, so the soft 404 costs nothing in search. A hero without games is
its empty state.

Every address and its query is built by `cabinetPath()` /
`cabinetHref()` in `src/modules/playerStats/model/cabinetRoutes.ts`; pages
never write `/me/...` strings by hand.

### Building a page

A page is a route file (metadata, id check), an address in
`model/cabinetRoutes.ts` (`cabinetPath`, `parseCabinetPath`), its requests in
`api/cabinetRequests.ts` (`cabinetPageRequests`) and a component in
`ui/cabinet/`, which `apps/public-web/ui/PlayerCabinetBody.tsx` renders with
the Valyro views of `src/features/playerStats` it needs. Read filters with
`useCabinetFilters()`, data
with the typed hooks below, render `CabinetPageHeader` (the page's only
`h1`), `CabinetFilters`, `CabinetSection`s and the shared states.

### Instant switching

Owner's request of 2026-12-28: sections, periods and modes switch at once.

- **In place.** While the section is mounted it registers itself with the
  public navigation bridge (`installInPlaceSection`,
  `apps/public-web/ui/navigation.ts`). The bridge hands it every link to a
  `/me/` page, and the section writes the address with `history.pushState`;
  Back, Forward, the title, the scroll to the top and the focus on the new page
  work as in a route change.
- **Kept answers.** `api/cabinetCache.ts` keeps the answers of this session in
  the tab's memory (never in storage). `useCabinetQuery` shows a kept answer at
  once; older than a minute, it is replaced quietly by a newer one, also when
  the player comes back to the tab. Every read and every answer compares the
  session tag with the one the cache was filled under: after a sign-out or a
  sign-in in another tab the cache is emptied, an answer on its way is refused
  and the section hides its page and checks the session again. A 401 empties
  the cache and asks for the same check, once per session, since the server may
  end a session whose tag the browser still has. A 404 removes the kept answer.
- **Early start.** With a session tag present the mode counts and the opened
  page's requests start together with the session check, not after it. Nothing
  is shown before the session is confirmed.
- **Prepared neighbours.** Pointing at a link loads that page's answers. Once a
  page is open, the other sections with games and then the other periods load
  one after another when the tab does not have them, only on a visible tab and
  never with Save-Data or a slow connection; the first refusal (for example
  the rate limit) stops them.
- **Period.** The section links carry the period chosen on the current page.

On the server the global comparison is kept for an hour and an older value
(up to a day) still answers while the next one loads
(`service/statsCaches.ts`), so players rarely wait for the source.

### Filters in the address

Filters are query parameters, written with `history.replaceState` (a filter
change is not a Back step); a page number is written with `pushState`.
Defaults are left out, so the bare address is the default view. Unknown or
invalid values are ignored (the default applies), never an error page.

<!-- markdownlint-disable MD013 -->
| Parameter | Values | Default | Pages |
| --- | --- | --- | --- |
| `period` | `7`, `30`, `90`, `season`, `all` | `all` | every page |
| `duos` | `1` (Duos), `0` (Solo) | Solo on Поля сражений and hero, Duos for a player without Solo games (`useBattlegroundsQueue`); Solo and Duos on История | Поля сражений, hero, История (implies `mode=battlegrounds`) |
| `mmr` | `TOP_20_PERCENT`, `TOP_5_PERCENT`, `TOP_1_PERCENT` | `TOP_50_PERCENT` | Поля сражений, hero |
| `mode` | `battlegrounds`, `standard`, `wild`, `arena` | all modes | История |
| `class`, `opponentClass` | class keys (`MAGE`, …) | any | История |
| `hero` | hero card id | any | История |
| `deck` | deck id | any | История |
| `underground` | `1` (Underground), `0` (the regular Arena) | both | Арена, История (implies `mode=arena`) |
| `result` | `win`, `loss` | any | История |
| `search` | up to 60 characters | none | История |
| `page` | 2, 3, … | 1 | История |
<!-- markdownlint-enable MD013 -->

`useCabinetFilters()` reads them (`useLocationSearch`, so Back/Forward and
other writers are followed) and returns `{ filters, setFilters(patch),
setPage(n) }`; `parseCabinetFilters(search)` and `cabinetQuery(filters)` are
the pure halves, shared with tests.

## Access, switch and states

The shell decides the state once per visit (and again when the session
changes), before a page body renders:

1. **Checking** — the session check (`usePublicAccess()`) or the mode counts
   are loading: the shell with its navigation and a body skeleton.
2. **Signed out** — no session: one card «Войдите, чтобы увидеть свою
   статистику» with «Войти» to `/?login&returnTo=<this address>`
   (`loginUrlReturningTo`), so the sign-in comes back to the same page and
   query. No statistics request is sent.
3. **Switched off** — `GET /api/account/game-stats/modes` answers 404
   (`PLAYER_STATS_ENABLED` is not `1`): «Статистика пока недоступна» and a link
   to the account page. The switch keeps its existing meaning; it is not read
   by Next.
4. **No games** — every mode count is 0: «Пока игр нет», what will appear (the
   three short notes of the signed-out state) and «Установить Hearthpulse»
   (`/download/`).
5. **Ready** — the page body. A mode without games still opens (its own empty
   state «В этом режиме пока нет игр»).
6. **Failed** — the counts request failed otherwise: «Не удалось загрузить
   статистику» with «Повторить».

Every page body has the same three states of its own data: skeleton while
the first answer loads (the previous answer stays on screen while a filter
change loads, `aria-busy`), an inline error with «Повторить» that keeps the
filters, and «За выбранный период игр нет» when filters leave nothing (with a
«Сбросить фильтры» link to the bare address).

## Layout and look

The pages wear the [Graphite shell](graphite-shell.md) and share its rules:
sections stand on the ground, numbers and charts sit on plates.

- **Navigation** (`CabinetNav`, a `nav` «Разделы статистики» in
  `src/app/shell/AccountBar.tsx`): Обзор, Поля сражений, Стандарт, Вольный,
  Арена, История игр, without counts (`/modes` counts events: Standard and
  Wild share theirs and Arena's include run records). The current page and its
  hero/deck/game sub-pages are marked with `aria-current="page"` and a gold
  line. Plain links (`<a href>`): the public navigation bridge turns them into
  client navigations. Below 1024 px the sections are one row that scrolls
  sideways inside itself, never the page, with the current one in view.
- **Page head** (`CabinetPageHeader`): the page's only `h1`, a link back on a
  sub-page, and the filters beside it or, when they do not fit, below.
- **Filters** (`CabinetFilters`): one row of segmented controls under the
  page header — period always, Solo/Duos and the global bracket where the page
  passes them; wraps on phones. They are real buttons with `aria-pressed`.
- At 320, 390, 768 and 1440 px nothing overflows the page horizontally; wide
  tables scroll inside a labelled region.

## Pages

### Обзор `/me/` (P1)

Data: `GET /api/account/game-stats/overview?period=` (one request).

- Filters: period.
- When the newest game of the whole history is older than two weeks, a line
  names its day and asks to check in the app that the player is signed in to
  this account (`gamesAreStale`): the app without a sign-in sends nothing.
- «Последняя игра»: the large plate of the page (`CabinetStage`) with the
  result or place, the hero or deck, rank or rating, length and the final
  board or the deck's key cards, and a link to the game.
- «Режимы»: one card per mode, in the navigation's order, each a link to the
  mode page: Поля сражений (Solo; Duos as a second line when played) — games,
  average place, top-4 share, current rating and its change (a player of Duos
  only gets the Duos numbers with «Топ-2» and a link to Duos); Стандарт and
  Вольный — games, win rate, «Последний ранг» (the app sends the rank before a
  game, so it trails by one) and best rank. When no game of the period carries a
  rating or a rank, the card leads with the average place or the win rate and
  counts wins in place of the best rank; Арена — runs, average wins, best
  run, game win rate. A mode without games in the period
  shows «Нет игр за период» and still links to its page.
- «Рейтинг и ранг»: the Solo and the Duos rating line (`RatingTimeline` data
  shape) and the Standard/Wild rank line (`RankTimeline`), each only when it
  has at least two points; four lines stand two and two, on phones they stack.
  A line played wholly in Legend plots the place («№2 500», the better the
  higher; a game without a known place is left out). A climb that reaches Legend
  goes on there: ranks up to «Легенда», the places above it on the upper half of
  the axis; a rank is labelled only where its label has room
  (`model/rankLine.ts`; the same line on the format page and in the profile).
- «Последние колоды»: the three decks played last over both formats, each with
  its key cards, win rate and record, a link to its page.
- «Последние игры»: the newest ten games of every mode, each a row linking to
  `/me/games/<id>/` (mode icon, class or hero, opponent, result or place, rank
  or rating after, date, «Повтор» when a web replay exists), and «Вся история»
  to `/me/games/`.

### Поля сражений `/me/battlegrounds/` (P2)

Data: `GET /api/account/game-stats?mode=battlegrounds&duos&mmr&period`.

- Filters: period, Solo/Duos, and the global bracket only while the answer
  carries the comparison (`global.availability: "available"`); the bracket
  changes nothing else.
- «Самый сильный стол»: the final board with the most attack and health of
  the period, with its place, hero, day, tavern tier and rating, and a link to
  the game; left out when no game has a board.
- «Итоги»: games, average place, top-4 share (Duos: top 2), first places,
  current rating, its change and the best rating (each only when known), time
  played.
- «Распределение мест» (`CabinetPlaceLanes`: a lane per place with the
  portraits of its latest games, each opening the game, the share and the
  count; `PlacementBars` with the average marker for an answer without
  `placeGames`) and «Рейтинг
  по играм» (`RatingTimeline`, at least two points) side by side from 1180 px.
- «Ваши герои»: a table of every hero of the answer — games, average place,
  top-4 (top-2) share, net rating (no such column while no game has a rating),
  «Победы в боях» (won combats over every turn), pick rate (only from games
  whose client
  reported the offered heroes); combat win rate by turn is on the hero page. Any
  number column sorts by a click on its header (`aria-sort`; the first click
  puts the best first, the next flips; a hero without the value stays last); the
  default is most games first. The whole row opens the hero page with the
  current period, Duos and bracket. A hero with fewer than three games is muted
  (`CABINET_LOW_SAMPLE`). With the comparison, average place and pick rate show
  their «в среднем по данным Hearthpulse» difference; without the subscription
  one note links to the account's access tab (`/?login#account-access`), a
  failing source says the comparisons are hidden. Below 768 px the table
  scrolls inside its own labelled region; below 600 px it shows the hero,
  games, average place and rating at once and leaves the rest to the hero page.
- «Все герои / От 3 / От 5 / От 10 игр» above the table leaves the heroes with
  enough games; only the limits some hero reaches are offered.
- «Последние игры»: the newest ten of `recentGames` as history rows with
  their final boards
  (`CabinetGameRow`, linking to `/me/games/<id>/`), «Вся история» to
  `/me/games/?mode=battlegrounds&duos=0|1[&period=…]` (the history's bare
  address means both, so Solo is named).
- No games: «В этом режиме пока нет игр» when the account never played the
  mode, otherwise «За выбранный период игр нет» with «Сбросить фильтры».

Code: `ui/cabinet/CabinetBattlegroundsPage.tsx`,
`ui/cabinet/CabinetBattlegroundsParts.tsx` (numbers row, global note, heroes
table, combat columns), `model/cabinetBattlegrounds.ts` (sort, top-half share);
composed by `apps/public-web/ui/PlayerCabinetBody.tsx`.

### Hero `/me/battlegrounds/heroes/<heroCardId>/` (P2)

Data: `GET /api/account/game-stats/battlegrounds/heroes/<heroCardId>?duos&mmr&period`
(the mode answer limited to this hero plus `hero`); its games:
`GET /api/account/games?mode=battlegrounds&hero=<id>&duos&period` (first
page). A hero without games in the filters shows the empty state, not a 404.

- Header: the hero's name as the `h1` («Герой» until the answer names it) and
  «Все герои» back to `/me/battlegrounds/` with the same filters; filters as
  on the mode page.
- «Итоги»: the portrait, games, average place, top-4 (top-2) share, first
  places, net rating, «Выбор: N из M» with the pick rate; average place and
  pick rate compared when allowed.
- «Распределение мест»: `PlacementBars` with the global distribution beside
  each place when allowed (Solo only; Duos has none).
- «Победы в боях по ходам»: one column per tavern turn 1–15 on a 0–100% scale
  with the 50% rule, green at or above half, red below; a gold tick is the
  global value of the turn when allowed; a turn with fewer than three combats
  is pale.
- «Игры на герое»: the first 20 history rows of the chosen Solo or Duos; with
  more pages, «Все N игр» to
  `/me/games/?mode=battlegrounds&duos=0|1&hero=<id>[&period=…]`.

### Стандарт / Вольный `/me/<format>/` (P3)

Data: `GET /api/account/game-stats?mode=<format>&period` and, for the latest
games, `GET /api/account/games?mode=<format>&period` (page 1). One
implementation serves both formats (`CabinetConstructedPage`, composed by
`apps/public-web/ui/PlayerCabinetBody.tsx`). Filters: period.

- «Самая частая колода»: the deck with the most games of the period on the
  large plate, with its key cards and a link to its page; left out when its
  code does not read.
- «Итоги»: win rate (wins–losses[–ties]), games (ranked ones when fewer),
  «Последний ранг» with the best one, going first and with the coin (only when
  the tracker sent the turn order), «Серия сейчас» (two or more equal results
  up to the newest game, ties skipped), average game and turns, time played.
- «Прогресс по рангу»: `RankTimeline` of `rankSeries`, from two points.
- «Мои колоды»: one row per deck (class icon, name, class · archetype, up to
  six key cards, games,
  win rate with the record, last game; the deck's win rate line is on its
  own page), sortable by name, games, win rate and last game
  (buttons with `aria-pressed`; a second press turns the order; a deck without
  a win rate stays last). The row opens `/me/<format>/decks/<deck.id>/` with
  the period; a deck without `id` (an answer cached before the cabinet) has
  no link. A copy button takes `deckCode` when present. With the comparison
  available the record adds «в среднем N%» (the archetype's global win
  rate); with `subscription` one line says the Standard subscription opens it.
- «Матчапы»: the heat grid of the account statistics (`MatchupHeatmap` of
  `src/features/playerStats`, passed in by the page composition).
- «Подробнее» (`CabinetBreakdown`): the win rate split one way at a time:
  «Мои классы», «Классы соперников», «Мои архетипы», «Архетипы соперников»
  (every game of the period whose opponent archetype the tracker recognised)
  and «Длина игры» (1–5, 6–7, 8–9, 10–11, 12 and more turns). A split without
  games is not offered. Rows stand by games or by win rate, fewer than five
  games after the rest; a class row opens its games in the history.
- «Последние игры»: the newest ten history rows (`CabinetGameRow`) and «Вся
  история» to `/me/games/?mode=<format>[&period]`.

Fewer than five games mutes a win rate (ⓘ with a hint), as in the account
views. On phones every row takes two lines; the deck rows' columns appear
from a 600 px wide list and the heat grid turns (opponents as rows) below
860 px (a container query: the side navigation takes part
of the row from 1024 px).

### Deck `/me/<format>/decks/<deckId>/` (P3)

Data: `GET /api/account/game-stats/<format>/decks/<deckId>?period` (the mode
answer limited to this deck plus `deck`); its games:
`GET /api/account/games?mode=<format>&deck=<deckId>&period` (page 1).
`CabinetDeckPage`; the header names the deck (name, else archetype, else
class), with «Скопировать код» and «Все колоды» back to the format page.

- «Итоги»: as the format page without the rank (it belongs to the account),
  plus «Архетип в среднем» when the comparison is available.
- «Состав колоды»: every card of the deck code by cost with its count (★ for a
  legendary); pointing at a card, focusing or pressing it shows the whole
  card. Left out when the code does not read.
- «Винрейт колоды»: the deck's win rate in the period after each of its
  latest games (at most 50, from the deck's fifth game); earlier games enter
  as their total, so each point is the real period rate, not a rate of the
  window.
- «Против классов»: every opponent class with a bar from 50%; each row opens
  `/me/games/?mode=<format>&deck=<id>&opponentClass=<class>[&period]`.
- «Против архетипов»: opponent archetypes over every game of the deck
  in the period.
- «Игры колоды»: ten rows and «Все N игр» to the history with `deck`. The
  rows name the opponent («Против: Spell Mage», its class icon, ranked or
  casual), not the deck every row would repeat.

`deck: null` shows «Колода не найдена» for the whole history and «За
выбранный период игр нет» with a reset link otherwise.

### Арена `/me/arena/` (P4)

Data: `GET /api/account/game-stats?mode=arena&period&underground` and the
first page of `GET /api/account/games?mode=arena&period&underground` for the
latest games. Filters: period and, for a player of both, «Обе Арены / Арена /
Подпольная». No global comparison.

- «Лучший забег»: the best run on the large plate with the key cards of its
  deck; left out when the app sent no deck code.

- «Итоги»: runs (with those still going), average wins of the finished runs,
  best run with its class, «Полных забегов» (5 wins in the Arena, 12 in
  Underground), game win rate (wins–losses) and time played. A player of both
  Arenas sees the averages apart under the common one. Under them
  the line «Среднее побед после каждого забега» (finished runs oldest first, each
  point the average of all runs so far, so the last point is the summary's
  average; `model/cabinetGames.ts`), shown from two runs; its keyboard hint
  and label speak of runs («забег»), not games.
- «Забеги»: every run with its class, key cards, score, games and last day;
  Underground
  runs and unfinished ones carry a tag. «Последние» / «Лучшие» order, the
  first 10 and «Показать все забеги (N)».
- «Классы»: a table (runs, average wins, games, game win rate) in a labelled
  region; below 600 px without the games column, so it fits a phone.
- «Последние игры»: up to 10 history rows and «Вся история» to
  `/me/games/?mode=arena[&period]`.
- An account without Arena games sees «В этом режиме пока нет игр» and no
  request is sent; a period without games shows the reset link.

### История игр `/me/games/` (P4)

Data: `GET /api/account/games` with every filter of the table above; 20 games
per page, «Назад/Вперёд» and page numbers (the first, the last and the
neighbours of the current one) written to `page` as links. The total and,
when the newest 5 000 games were reached, a note that older games are not
listed.

- Controls: period, mode (all, Поля сражений, Стандарт, Вольный, Арена); in
  Battlegrounds «Соло и дуо» / «Соло» / «Дуо» (no `duos`, `duos=0`, `duos=1`),
  otherwise «Мой класс» and «Класс соперника» selects; in Arena one of the
  two Arenas. «Победы» / «Поражения» (Battlegrounds counts the top half as a
  win, as its result does) and a search over the names of the hero, or of the
  deck, archetypes and classes, sent 350 ms after typing stops. A hero
  (`hero`) or a deck
  (`deck`) comes from the hero and deck pages and from a game page («Все игры
  этим героем / этой колодой») and shows as a removable chip; the history has no
  list of them of its own.
- The rows stand under their day in the viewer's time zone, with the games,
  wins–losses and average place of the whole day, also when the day goes on on
  another page. A row shows the final board or the deck's key cards, turns,
  tavern tier and length.
- A value the mode cannot filter by (a class in Battlegrounds, a hero outside
  it, a deck in Arena) is dropped before the request instead of an API 400;
  a hero, Solo or Duos without `mode` means Battlegrounds.
- Empty: «За выбранный период игр нет» with «Сбросить фильтры» to the bare
  address; a page past the end links to the first page.

### Game `/me/games/<gameId>/` (P4)

Data: `GET /api/account/games/<gameId>`. A missing game or another
account's game (the API's 404) shows «Игра не найдена»; a malformed id shows
the site's «Страница не найдена»; both with HTTP 200 (see «Routes»).

- Header: a link back to История игр, the result as the `h1` («Победа: Рыцарь
  смерти против Мага», «Гафф: 2-е место») and the mode (Duos, Underground,
  ranked or casual) under it.
  «Предыдущая игра» and «Следующая игра» lead to the games of any mode played
  right before and after it (`previousId`, `nextId`).
- «Как прошла игра» (its title is read, not shown): the hero's portrait, or
  the two sides on the art of their classes with the losing one dimmer; then
  the length with the turns and per mode the place, rating after with the one
  before under it and its change, tavern tier (Battlegrounds); the rank and who
  went first (Standard, Wild); with one half unknown the tile says «Рейтинг до
  игры» or «Ранг до игры»; the run score before the game (Arena). Links to the
  hero or deck page and to its games follow.
- Battlegrounds: the tribes and the anomaly of the game, the final board
  (`MinionBoard`), «Бои по ходам» (a column per turn: damage dealt up, taken
  down, the opponent's hero below when the app sent it), «Герои на выбор» with
  the chosen one first, and «Выбор по ходам»: every discover, trinket, quest
  or reward with the taken card bright and the others dimmed, six first and
  the rest behind a button. A tribe or an offered hero without a known name
  is left out.
- Arena: «Забег»: every game of the run by the opponent's class and result,
  each a link to its page (`run`).
- «Повтор игры» with `replayId`: the existing embed
  `/embed/replay/<id>/?theme=dark` in an iframe and «Открыть повтор» to
  `/replay/<id>/` (no new player).
- «Стартовая рука»: the offered cards (replaced ones dimmed and marked) and
  the hand after the mulligan as card images; «Карты соперника» and «Моя
  колода» as deck lists (`decks`) with «Скопировать код колоды» when
  `deckCode` exists. A card opens whole beside the pointer, on focus or on a
  tap (`useCardPreview`). Without `decks` (an older server) the lists are
  names with counts. An empty list has no section.

## Shared components and contracts

Exported from `src/modules/playerStats/public.ts`:

<!-- markdownlint-disable MD013 -->
| Export | Contract |
| --- | --- |
| `CabinetLayout` | `{ state, loginHref, onRetry, children }`: the access states above; renders `children` only in the ready state with games. Mounted once by `app/me/layout.tsx` (`PlayerCabinetLayoutClient`); pages never render it |
| `CabinetProvider`, `useCabinet()` | the ready state's data for page bodies: `{ modes, queues }`, the `/modes` event counts and the Battlegrounds games per queue (use only as «played at all», not as game counts) |
| `CabinetGameRow` | `{ game: HistoryGame, names, cardMeta?, opponentFirst?, art?, timeOnly? }`: one game row linking to `/me/games/<id>/`, «Повтор» when `replayId`; `art` adds the board or key cards and the length, `timeOnly` leaves the day to the heading above; `opponentFirst` (one deck's games) names the opponent instead of the deck. Its columns follow the width of its list (`.player-cabinet-games` is a size container), not the window: from 760 px of list one line, below that two; under 480 px the name and opponent take the whole width and wrap, the result and rank go below |
| `CabinetSkeleton` | `{ blocks? }`: the loading body |
| `CabinetOverviewPage` | the Обзор page body |
| `CabinetPageHeader` | `{ back?, title, description?, actions? }`: the page `h1` block; `back` is `{ href, label }` |
| `CabinetSection` | `{ id, title, description?, actions?, lead?, children }`: one section; the title of the `lead` one is read, not shown |
| `CabinetKpis` | `{ items, label? }`: the strip of numbers, each `{ label, value, tone?, caption?, compare? }` |
| `CabinetFilters` | `{ period, onPeriod, duos?, onDuos?, mmr?, onMmr? }` |
| `CabinetSegmented` | `{ label, value, options, onChange }`: the pressed/unpressed button row of the filters, for a page's own switch |
| `CabinetPlaceholder` | `{ title, links }`: the «coming soon» body |
| `CabinetEmpty` | `{ title, text?, resetHref? }`: the no-data body |
| `CabinetError` | `{ message, onRetry }` |
| `useCabinetFilters()` | address filters, see above |
| `useCabinetQuery(url, parse)` | one GET through the tab's cache: a kept answer at once, a quiet refresh, the previous answer while a new one loads |
| `useGameHistory`, `useGameDetail`, `useHeroStats`, `useDeckStats`, `useStatsOverview` | typed hooks over the cabinet API |
| `cabinetPath`, `cabinetHref`, `parseCabinetFilters`, `cabinetQuery` | the address model |
<!-- markdownlint-enable MD013 -->

Stories: «Profile/Player cabinet» (shell states, navigation on desktop and
phone, Обзор with fixtures); «Profile/Player cabinet/Battlegrounds» (mode and
hero pages with and without the comparison, empty filters, phone);
«Profile/Player cabinet/Arena and games» (Арена, История игр, an empty filter,
each game kind, «Игра не найдена», phone variants).

## Account page and site menu

- The account page keeps four tabs; «Моя статистика» becomes «Приложение»
  (`#app`): a link card «Моя статистика» to `/me/`, «Данные приложения»
  (`#account-tracker-data`) and «Реплеи на сайте» (`#account-replays`).
- The old anchors `#stats` and `#account-game-stats` replace the address with
  `/me/` (`location.replace`, so Back does not loop). The other old anchors
  keep opening their tab.
- The account hero gets «Моя статистика» next to «Мой профиль»; «Мои колоды»
  points to `/me/standard/` for played decks.
- The site menu of the parchment pages: for a signed-in viewer, a «Моя
  статистика» link under the profile entry in the sidebar (an icon with a
  tooltip in the compact rail) and in the phone drawer. Signed out it is not
  shown.

## Verification

- Server: `tests/player-games-cabinet-routes.test.ts` (auth, 401/400/404,
  other accounts' events, filters, pagination, rate limit, cache drop).
- Client model: `tests/player-cabinet-model.test.ts` (address round trips,
  invalid values, payload guards).
- UI: `tests/player-cabinet-ui.test.tsx` (each shell state, navigation
  current item, Обзор with and without data);
  `tests/player-cabinet-battlegrounds.test.tsx` (hero sorting, top-half share,
  Battlegrounds and hero bodies with and without the comparison, empty states).
- Стандарт, Вольный and deck: `tests/player-cabinet-constructed-model.test.ts`
  (deck sort, the deck win rate line, opponent samples) and
  `tests/player-cabinet-constructed-ui.test.tsx` (sections, links, comparison
  and subscription); stories «Profile/Player cabinet/Constructed».
- Арена and История игр: `tests/player-cabinet-arena-games.test.tsx` (Арена,
  История игр with its filters including Solo, pages and empty states, the three
  game kinds and «Игра не найдена», the average-wins line and filter
  normalization).
- What the app really sends: `tests/player-stats-app-data.test.tsx` (only the
  rank before a game, a missing rating, both Arenas with their limits, ties, a
  player of Duos only, a line wholly in Legend).
- What the app shows and the site repeats:
  `tests/player-cabinet-app-functions.test.tsx` (boards, key cards, days,
  search, splits, the best run, the deck list, answers of an older server).
- Switching: `tests/next-cabinet-switching-browser.test.mjs` (no request to
  Next inside the section; an ended or replaced session hides the numbers).
- Account: `tests/account-dashboard-ui.test.tsx` (the renamed tab, the
  `#stats` redirect, the played-decks link).
- Next: `tests/nginx-html-routing.test.mjs`, `tests/public-web-gateway.test.mjs`,
  `tests/web-vitals-dimensions.test.ts`; `tests/player-cabinet-ids.test.ts`
  (the id patterns are the same in every runtime).
- Menu: `tests/navigation-place.test.ts` (`/me/` marks no menu item).
- Server: `tests/player-games-routes.test.ts` (opponent archetypes over every
  game, empty in the public copy) and `tests/player-games-cabinet-routes.test.ts`
  (the hero named without games).
- Browser review at 390 and 1440 px with seeded data
  (`scripts/dev-seed-player-games.ts`, which also gives opponent archetypes),
  on a production build for the status codes.
