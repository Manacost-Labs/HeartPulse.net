# OAuth callbacks on the HearthPulse edge

The HTTPS vhost for `hearthpulse.net` sends the exact paths
`/api/auth/google/callback`, `/api/auth/discord/callback`,
`/api/auth/yandex/callback` and `/api/auth/telegram/callback` to
`hearthpulse_identity_origin` with the original
query. Each request uses a fresh connection with certificate verification
for `arena.hs-manacost.ru`.
The query can contain a single-use code and state. The callback location
disables access logging, discards errors and never retries another peer.
Redirects and errors carry `Cache-Control: private, no-store` and
`Referrer-Policy: no-referrer`. Origin logging is a separate concern.

Run `node tests/hearthpulse-shadow-nginx.test.mjs` with Nginx installed.
The local fixture checks a redirect and a dropped upstream connection for
each provider, counts requests and inspects temporary logs. Without Nginx
only the static checks run. Never replay a real callback to diagnose a failure.

An application deploy alone leaves the edge vhost unchanged. Follow the
[per-edge installation procedure](hearthpulse-edge-caching.md#3-each-edge)
for each active edge. Inspect the diff from `--check` before installing.
If unrelated settings differ, preserve them. Back up the active vhost,
confirm the dedicated upstream and CA are present, then extend the existing
HTTPS callback location from `(?:google|discord|yandex)` to
`(?:google|discord|yandex|telegram)`. Verify the diff changes just that line.
Keep a single callback block. If the existing block differs from the release
in other ways, reconcile those differences before applying the change.
Run `nginx -t` before reload. On failure, restore the saved file before
rechecking syntax. Test each callback without a code or state and confirm
a login error, no-store and no-referrer.
