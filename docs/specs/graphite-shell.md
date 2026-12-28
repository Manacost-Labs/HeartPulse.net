# Graphite shell

## Objective

The tracker landing (`/`) and the player's own pages look like the app: the
Graphite theme of its window. The player's pages are the account and the
sign-in (`/?login`), the statistics (`/me/…`), the public profile
(`/id/<n>/` and its year page), the device link (`/connect/`) and a shared
replay (`/replay/<id>/`). Every other page keeps the parchment of
[`design.md`](../../design.md).

## Scope and files

- The shell root carries `data-shell="graphite"`; the route class stays
  exactly `arena-app-home` or `arena-app-profile`. All rules hang on that
  attribute, so nothing leaks into the parchment pages. The navy text rules of
  `src/index.css` skip the attribute.
- `src/app/shell/graphite-shell.css` owns the tokens (`--g-*`), remaps the
  site palette (`--arena-*`, `--ui-*`, `--font-display`) for shared pieces and
  styles the footer and the support prompt. `graphite-heading.css` owns the
  heading face (Rubik subset: Latin, Cyrillic, digits, quotes, dashes).
- `GraphitePageShell.tsx` is the shell of the player's pages,
  `SharedGraphiteShell.tsx` its variant for links opened from outside.
  `AccountBar.tsx` is their only navigation; the site's sidebar, top bar and
  tab bar are hidden there.
- `apps/public-web/lib/graphiteViewport.ts` gives these routes the dark
  `theme-color` (`--g-bg`) and `color-scheme`.

## The bar

One row: the mark, the six statistics sections, search, help and «Аккаунт»
(or «Войти»). Below 1024 px the sections are a second row that scrolls inside
itself, with the current one brought into view. A guest outside `/me/` gets
«О трекере» and «Вопросы» instead of the sections. Until the session is known
the server HTML holds both variants and `html[data-hp-viewer]` picks one
before the first paint, so hydration moves nothing. Items are at least 44 px
high.

## Rules

- A section stands on the ground: a title (Rubik 600) and at most one line of
  description, a hairline between rows. A plate (`--g-surface`, 8 px corners)
  is one object: a strip of numbers, a chart, a mode, the plan.
- One gold button per view, for its main action. Links are gold text. Green
  and red mean a result, never decoration. The chart line is blue.
- No eyebrow or icon above a title, no wood, parchment, glow or shadow.
- Body text is at least 14 px and 4.5 : 1; axis labels may be 12 px.
- Portraits are cut out of the card picture with `object-view-box`; a browser
  without it shows the top of the card.
- At 320, 390, 768, 1024 and 1440 px the page never scrolls sideways; wide
  tables scroll in their own region.

## Verification

`tests/player-cabinet-ui.test.tsx` (bar and shell states),
`tests/next-account-surface-browser.test.mjs`,
`tests/next-public-profiles-browser.test.mjs`,
`tests/next-connect-browser.test.mjs` and
`tests/skeleton-geometry-browser.test.mjs` (the login card and the device
page against their loading forms). Stories: «Profile/…» and «Identity/…».
