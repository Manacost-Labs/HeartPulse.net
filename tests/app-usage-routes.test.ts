import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { createPatreonSubscriptionService } from '../server/patreonSubscription.js';
import { subscriptionRefreshes, boundSubscription, usageSection, bindingOf, subscriptionOwners } from '../server/app/goSubscriptions.js';
import { writeSubscriptionCacheRow } from '../server/modules/subscription/public.js';
import type { ApplicationAuthManager, ApplicationToken } from '../server/modules/applicationAuth/public.js';
import {
  appUsageConfig,
  BG_POOL_STATS,
  createAppUsageRouter,
  createSqliteAppUsageRepository,
  initializeAppUsageRepository,
  usageDay,
  type AppUsageConfig,
} from '../server/modules/appUsage/public.js';

// ---- configuration ------------------------------------------------------------------------------------------------

assert.equal(appUsageConfig({}).enabled, false, 'off unless switched on');
assert.deepEqual(appUsageConfig({ APP_USAGE_LIMITS_ENABLED: '1' }).features, [{ key: BG_POOL_STATS, section: 'battlegrounds', freePerDay: 3 }]);
assert.equal(appUsageConfig({ APP_USAGE_LIMITS_ENABLED: '1', APP_USAGE_FREE_PER_DAY: '5' }).features[0].freePerDay, 5);
assert.equal(appUsageConfig({ APP_USAGE_FREE_PER_DAY: 'lots' }).features[0].freePerDay, 3);
assert.deepEqual(usageDay(Date.UTC(2026, 10, 2, 23, 59)), { day: '2026-11-02', resetsAt: '2026-11-03T00:00:00.000Z' });

// ---- routes -------------------------------------------------------------------------------------------------------

const database = new DatabaseSync(':memory:');
database.exec('PRAGMA foreign_keys = ON; CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users(id) VALUES (\'free\'), (\'paid\'), (\'other\');');
initializeAppUsageRepository(() => database);
const repository = createSqliteAppUsageRepository(() => database);
const token = (userId: string, scopes: ApplicationToken['scopes'] = ['subscription.read']): ApplicationToken => ({
  id: `token-${userId}`, familyId: 'family', clientId: 'manacost-tracker', userId, scopes, accessTokenHash: 'unused',
  refreshTokenHash: 'unused', accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 60_000, createdAt: Date.now(),
  revokedAt: null, replacedById: null,
});
const accessTokens = {
  authenticate: (value: unknown, scopes: string[]) => {
    if (value === 'narrow') return scopes.includes('subscription.read') ? 'FORBIDDEN' : token('free', ['tracker.write']);
    return value === 'free' || value === 'paid' || value === 'other' ? token(value) : null;
  },
} as unknown as Pick<ApplicationAuthManager, 'authenticate'>;
const owner = { id: 'paid', telegramId: '23', boostyEmail: 'new@example.test' };
database.exec(`CREATE TABLE patreon_connections (user_id TEXT PRIMARY KEY, patreon_user_id TEXT UNIQUE NOT NULL,
  access_token_ciphertext TEXT, refresh_token_ciphertext TEXT, token_expires_at INTEGER, connected_at TEXT, updated_at TEXT);
  CREATE TABLE subscriptions (user_id TEXT PRIMARY KEY, has_access INTEGER, source TEXT, message TEXT,
  checked_at TEXT, stale INTEGER, boosty_json TEXT, telegram_json TEXT, patreon_json TEXT, updated_at TEXT)`);
const patreon = createPatreonSubscriptionService({
  database: () => database, client: null, cipher: { encrypt: value => value, decrypt: value => value },
  campaignId: '', fullAccessTierIds: [],
  allEntitlements: () => ({ battlegrounds: true }), emptyEntitlements: () => ({ battlegrounds: false }),
});
let unavailable = false;
const owners = subscriptionOwners({
  withTelegram: async user => ({ ...user, telegramId: owner.telegramId, telegramUsername: undefined, telegramOidcLinked: false }),
  boostyAddress: async () => owner.boostyEmail, telegramAccount: async () => owner.id,
}, () => unavailable ? null : owner, patreon.subjectFor);
const paidStatus = {
  hasAccess: true, entitlements: { battlegrounds: true }, stale: false,
  boosty: {} as Record<string, unknown>, telegram: {} as Record<string, unknown>, patreon: {},
};
let current = paidStatus;
let refreshes = 0;
let failRefresh = false;
function cache(ownerBinding: string, status: typeof paidStatus) {
  const checkedAt = new Date().toISOString();
  writeSubscriptionCacheRow(database, { ...status, userId: owner.id, telegram: { ...status.telegram, ownerBinding },
    source: status.hasAccess ? 'patreon' : 'none', message: '', checkedAt, updatedAt: checkedAt, stale: false });
}
async function refresh(user: { id: string }) {
  refreshes += 1;
  if (failRefresh) throw new Error('refresh unavailable');
  cache(bindingOf(user), current);
  return current;
}
async function subscription(id: string) {
  if (!strict) {
    const row = database.prepare('SELECT has_access FROM subscriptions WHERE user_id = ?').get(id);
    return row ? { ...paidStatus, hasAccess: Boolean(row.has_access) } : null;
  }
  return boundSubscription(id, owners.currentSubscriptionOwner, (_, user) => {
    const row = database.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(id);
    if (!row) return null;
    const telegram = JSON.parse(String(row.telegram_json));
    if (telegram.ownerBinding !== bindingOf(user)) return null;
    return { hasAccess: !!row.has_access, entitlements: { battlegrounds: !!row.has_access }, stale: !!row.stale,
      telegram, boosty: JSON.parse(String(row.boosty_json)), patreon: JSON.parse(String(row.patreon_json)) };
  }, refresh);
}
let strict = true;
async function checkLateRefresh() {
  const run = subscriptionRefreshes<typeof paidStatus>();
  const binding = await owners.currentBinding(owner.id);
  assert.ok(binding);
  for (strict of [false, true]) {
    const key = strict ? binding : owner.id;
    let release!: () => void;
    const stalled = new Promise<void>(resolve => { release = resolve; });
    const first = run(owner.id, key, true, async assertCurrent => {
      await stalled;
      assertCurrent();
      const failed = { ...paidStatus, hasAccess: false, boosty: { stale: true } };
      cache(binding, failed);
      return failed;
    });
    const paid = async (assertCurrent: () => void) => {
      assertCurrent();
      cache(binding, paidStatus);
      return paidStatus;
    };
    // A forced retry finishes after the confirmation response but before the first provider returns.
    await run(owner.id, key, true, paid);
    release();
    await assert.rejects(first, /superseded/);
    const response = await claim('paid', { feature: BG_POOL_STATS, gameId: randomUUID() });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).unlimited, true);
    assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);
    assert.equal(database.prepare('SELECT has_access FROM subscriptions').get()?.has_access, 1);
    const ordinary = run(owner.id, key, false, paid);
    assert.equal(run(owner.id, key, false, async () => assert.fail('duplicate')), ordinary);
    await ordinary;
  }
}
async function checkReauthorization() {
  const service = createPatreonSubscriptionService({
    database: () => database, client: { clientId: 'fixture', clientSecret: 'fixture' },
    cipher: { encrypt: value => value, decrypt: value => value }, campaignId: 'campaign', fullAccessTierIds: ['paid'],
    allEntitlements: () => ({ battlegrounds: true }), emptyEntitlements: () => ({ battlegrounds: false }),
  });
  const link = (token: string, expiresAt: number) => service.saveAuthorization(owner, {
    identity: { data: { id: 'same' } }, token: { accessToken: token, refreshToken: token, expiresAt },
  });
  const original = globalThis.fetch;
  try {
    for (strict of [false, true]) {
      let release!: (response: Response) => void;
      let exchanges = 0;
      let delayed = new Promise<Response>(resolve => { release = resolve; });
      globalThis.fetch = async (url, init) => {
        if (String(url).startsWith(base + '/')) return original(url, init);
        assert.equal(new URL(String(url)).origin, 'https://www.patreon.com');
        if (init?.method === 'POST') {
          exchanges++;
          return (await delayed).clone();
        }
        if (exchanges === 1 && String(new Headers(init?.headers).get('authorization')) === 'Bearer active') {
          return Response.json({ data: { id: 'same' }, included: [] });
        }
        return Response.json({ data: { id: 'same' }, included: [{
          id: 'm', type: 'member', attributes: { patron_status: 'active_patron' },
          relationships: { campaign: { data: { id: 'campaign' } }, currently_entitled_tiers: { data: [{ id: 'paid' }] } },
        }] });
      };
      link('expired', 1);
      const key = await owners.currentBinding(owner.id);
      assert.ok(key);
      const run = subscriptionRefreshes<void>();
      cache(key, { ...paidStatus, hasAccess: false });
      const forced = () => run(owner.id, key, true, async assertCurrent => {
        const resolvePatreon = await service.checkSubscription(owner);
        assertCurrent();
        const patreon = resolvePatreon();
        assert.equal(patreon.hasAccess, false);
        const boosty = { hasAccess: true };
        cache(key, { ...paidStatus, hasAccess: boosty.hasAccess, boosty, patreon });
      });
      const both = Promise.allSettled([forced(), forced()]);
      await new Promise(resolve => setImmediate(resolve));
      release(Response.json({ access_token: 'active', refresh_token: 'rotated', expires_in: 3600 }));
      const results = await both;
      assert.deepEqual(results.map(r => r.status), ['rejected', 'fulfilled']);
      assert.equal(exchanges, 1);
      const stored = database.prepare('SELECT boosty_json, has_access FROM subscriptions WHERE user_id = ?').get(owner.id);
      assert.equal(stored?.has_access, 1);
      assert.equal(JSON.parse(String(stored?.boosty_json)).hasAccess, true);
      assert.equal(database.prepare('SELECT refresh_token_ciphertext FROM patreon_connections').get()?.refresh_token_ciphertext, 'rotated');
      const game = await claim('paid', { feature: BG_POOL_STATS, gameId: randomUUID() });
      assert.equal((await game.json()).unlimited, true);
      assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);

      delayed = new Promise<Response>(resolve => { release = resolve; });
      link('expired-again', 1);
      const update = async () => {
        const detail = (await service.checkSubscription(owner))();
        cache(key, { ...paidStatus, hasAccess: detail.hasAccess === true, patreon: detail });
      };
      const older = update();
      link('new', Date.now() + 60_000);
      const beforeRelink = await service.checkSubscription(owner);
      link('newer', Date.now() + 60_000);
      await update();
      assert.throws(beforeRelink, /Patreon authorization changed/);
      assert.equal(database.prepare('SELECT has_access FROM subscriptions').get()?.has_access, 1);
      release(Response.json({ access_token: 'late', refresh_token: 'late', expires_in: 3600 }));
      await assert.rejects(older, /Patreon authorization changed/);
      const answer = await claim('paid', { feature: BG_POOL_STATS, gameId: randomUUID() });
      assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);
      assert.equal((await answer.json()).unlimited, true);
      assert.equal(database.prepare('SELECT has_access FROM subscriptions').get()?.has_access, 1);
      assert.equal(database.prepare('SELECT refresh_token_ciphertext FROM patreon_connections').get()?.refresh_token_ciphertext, 'newer');
    }
  } finally {
    globalThis.fetch = original;
    strict = true;
  }
}
let clock = Date.UTC(2026, 10, 2, 12);

async function serve(config: AppUsageConfig) {
  const app = express();
  app.use(express.json());
  app.use('/api', createAppUsageRouter({
    accessTokens, repository, config, setPrivateNoStore: response => response.set('Cache-Control', 'private, no-store'),
    hasSection: async (userId, section) => userId === 'paid' && await usageSection(subscription(userId), section, strict), now: () => clock,
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return { server, base: `http://127.0.0.1:${address.port}/api/v1/usage` };
}

const on = appUsageConfig({ APP_USAGE_LIMITS_ENABLED: '1' });
const { server, base } = await serve(on);
const claim = (bearer: string, body: unknown) => fetch(`${base}/claim`, {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${bearer}` }, body: JSON.stringify(body),
});
type Claim = { allowed: boolean; unlimited: boolean; used: number; limit: number; resetsAt: string };

try {
  // Public limits, before any sign-in.
  const limits = await (await fetch(`${base}/limits`)).json() as { enabled: boolean; day: string; features: Record<string, { freePerDay: number }> };
  assert.equal(limits.enabled, true);
  assert.equal(limits.day, '2026-11-02');
  assert.equal(limits.features[BG_POOL_STATS].freePerDay, 3);

  // Sign-in and body checks.
  assert.equal((await claim('nope', { feature: BG_POOL_STATS, gameId: randomUUID() })).status, 401);
  assert.equal((await claim('narrow', { feature: BG_POOL_STATS, gameId: randomUUID() })).status, 403);
  assert.equal((await claim('free', { feature: 'mulligan', gameId: randomUUID() })).status, 400, 'only known features');
  assert.equal((await claim('free', { feature: BG_POOL_STATS, gameId: '2026-11-02T12:00' })).status, 400, 'a game id is a UUID, not a time');

  // A free account: three games a day, a game counts once, the fourth is refused.
  const games = [randomUUID(), randomUUID(), randomUUID()];
  for (const [index, gameId] of games.entries()) {
    const answer = await (await claim('free', { feature: BG_POOL_STATS, gameId })).json() as Claim;
    assert.deepEqual([answer.allowed, answer.unlimited, answer.used, answer.limit], [true, false, index + 1, 3]);
  }
  const again = await (await claim('free', { feature: BG_POOL_STATS, gameId: games[0] })).json() as Claim;
  assert.deepEqual([again.allowed, again.used], [true, 3], 'the same game again does not count');
  const fourth = await (await claim('free', { feature: BG_POOL_STATS, gameId: randomUUID() })).json() as Claim;
  assert.deepEqual([fourth.allowed, fourth.used, fourth.resetsAt], [false, 3, '2026-11-03T00:00:00.000Z']);
  const today = await (await fetch(base, { headers: { authorization: 'Bearer free' } })).json() as { usage: Record<string, { used: number; unlimited: boolean }> };
  assert.deepEqual(today.usage[BG_POOL_STATS], { unlimited: false, used: 3, limit: 3 });
  // The count and the insert are one statement: at the limit nothing more is counted, whoever asks.
  assert.equal(repository.claimWithin('free', '2026-11-02', BG_POOL_STATS, randomUUID(), 3, clock), false);
  assert.equal(repository.used('free', '2026-11-02', BG_POOL_STATS), 3);
  // The account's own data export carries its claims (day, feature, random game id, time).
  const exported = [...repository.exportRows('free')].map(row => JSON.parse(row) as { day: string; feature: string; gameId: string });
  assert.deepEqual(exported.map(row => row.gameId).sort(), [...games].sort());
  assert.ok(exported.every(row => row.day === '2026-11-02' && row.feature === BG_POOL_STATS));

  // Another account has its own count; a subscriber of the section has no limit and nothing is stored.
  assert.equal(((await (await claim('other', { feature: BG_POOL_STATS, gameId: randomUUID() })).json()) as Claim).used, 1);
  for (let i = 0; i < 5; i++) {
    const paid = await (await claim('paid', { feature: BG_POOL_STATS, gameId: randomUUID() })).json() as Claim;
    assert.deepEqual([paid.allowed, paid.unlimited], [true, true]);
  }
  assert.equal(Number((database.prepare("SELECT COUNT(*) AS n FROM app_usage_claims WHERE user_id = 'paid'").get() as { n: number }).n), 0);

  unavailable = true;
  const outage = await claim('paid', { feature: BG_POOL_STATS, gameId: randomUUID() });
  assert.equal(outage.status, 503);
  assert.equal((await outage.json()).error.code, 'SUBSCRIPTION_UNAVAILABLE');
  assert.equal((await fetch(base, { headers: { authorization: 'Bearer paid' } })).status, 503);
  assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);
  unavailable = false;

  // The old email has a cached denial. A new binding must fetch fresh evidence.
  const denial = { ...paidStatus, hasAccess: false, entitlements: { battlegrounds: false } };
  cache(bindingOf({ ...owner, boostyEmail: 'old@example.test' }), denial);
  const calls = refreshes;
  const replay = { feature: BG_POOL_STATS, gameId: randomUUID() };
  assert.equal(((await (await claim('paid', replay)).json()) as Claim).unlimited, true);
  assert.equal(refreshes, calls + 1);
  const authorization = (id: string) => ({ identity: { data: { id } },
    token: { accessToken: 'fixture', refreshToken: 'fixture', expiresAt: 1 } });
  failRefresh = true;
  for (const [subject, prior] of [['patron-A', denial], ['patron-B', paidStatus]] as const) {
    const before = await owners.currentBinding(owner.id);
    assert.ok(before);
    cache(before, prior);
    patreon.saveAuthorization(owner, authorization(subject));
    await assert.rejects(refresh(await owners.subscriptionOwner(owner)), /refresh unavailable/);
    assert.equal((await claim('paid', replay)).status, 503, 'ignore evidence for the previous Patreon subject');
    assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);
    assert.notEqual(await owners.currentBinding(owner.id), before);
    assert.throws(() => patreon.saveAuthorization({ id: 'other' }, authorization(subject)), /already linked/);
  }
  failRefresh = false;
  const unlinked = (await patreon.checkSubscription({ id: 'free' }))();
  assert.equal(unlinked.connected, false);
  assert.ok(!unlinked.stale);
  const linked = (await patreon.checkSubscription({ id: 'paid' }))();
  assert.equal(linked.connected, true);
  assert.equal(linked.stale, true);
  assert.equal(linked.hasAccess, false);
  for (const detail of [
    { boosty: { stale: true, graceExpiredAt: '2026-10-25T00:00:00Z' } },
    { telegram: { checked: true, chats: [{ ok: true }, { ok: false }] } },
    { telegram: { configured: false, stale: true } },
    { patreon: linked },
  ]) {
    database.exec('DELETE FROM subscriptions');
    current = { ...paidStatus, ...detail, stale: true, hasAccess: false, entitlements: { battlegrounds: false } };
    const before = refreshes;
    assert.equal((await claim('paid', replay)).status, 503);
    assert.equal((await claim('paid', replay)).status, 503);
    assert.equal(refreshes, before + 1, 'a repeated claim observes the outage without retrying the provider');
    assert.equal(repository.used('paid', '2026-11-02', BG_POOL_STATS), 0);
  }
  current = paidStatus;
  database.exec('DELETE FROM subscriptions');
  assert.equal(((await (await claim('paid', replay)).json()) as Claim).unlimited, true);

  await checkReauthorization();
  await checkLateRefresh();

  // The next UTC day starts again; old claims are pruned after a week.
  clock += 86_400_000;
  assert.equal(((await (await claim('free', { feature: BG_POOL_STATS, gameId: randomUUID() })).json()) as Claim).used, 1);
  clock += 8 * 86_400_000;
  assert.ok(repository.prune(clock) >= 5);
  assert.equal(Number((database.prepare('SELECT COUNT(*) AS n FROM app_usage_claims').get() as { n: number }).n), 0);

  // Deleting the account deletes its claims.
  repository.claim('other', '2026-11-11', BG_POOL_STATS, randomUUID(), clock);
  database.exec("DELETE FROM users WHERE id = 'other'");
  assert.equal(Number((database.prepare("SELECT COUNT(*) AS n FROM app_usage_claims WHERE user_id = 'other'").get() as { n: number }).n), 0);
} finally {
  server.close();
}

// Switched off: every claim is allowed and nothing is stored.
const off = await serve(appUsageConfig({}));
try {
  const before = Number((database.prepare('SELECT COUNT(*) AS n FROM app_usage_claims').get() as { n: number }).n);
  for (let i = 0; i < 5; i++) {
    const answer = await (await fetch(`${off.base}/claim`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer free' },
      body: JSON.stringify({ feature: BG_POOL_STATS, gameId: randomUUID() }),
    })).json() as Claim;
    assert.deepEqual([answer.allowed, answer.unlimited], [true, true]);
  }
  assert.equal(Number((database.prepare('SELECT COUNT(*) AS n FROM app_usage_claims').get() as { n: number }).n), before);
  assert.equal(((await (await fetch(`${off.base}/limits`)).json()) as { enabled: boolean }).enabled, false);
} finally {
  off.server.close();
}
console.log('app usage routes: ok');
