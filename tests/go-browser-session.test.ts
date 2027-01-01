import { subscriptionOwners, bindingOf, validBoostyAccess } from '../server/app/goSubscriptions.js';
import { createBlockOutbox } from '../server/app/goAccountControl.js';
import { DatabaseSync } from 'node:sqlite';
import { provisionGoProfile, updateGoProfile } from '../server/app/goProfile.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { goBrowserSessions } from '../server/app/goBrowserSession.js';
import { createPatreonSubscriptionService } from '../server/patreonSubscription.js';

const graceUntil = '2027-01-03T00:00:00.000Z';
const deadline = Date.parse(graceUntil);
assert.equal(validBoostyAccess({ hasAccess: false, levelName: 'Алмаз' }, deadline), false);
assert.equal(validBoostyAccess({ hasAccess: true, grace: true }, deadline), false);
assert.equal(validBoostyAccess({ hasAccess: true, grace: true, graceUntil }, deadline - 1), true);
assert.equal(validBoostyAccess({ hasAccess: true, grace: true, graceUntil }, deadline), false);
assert.equal(validBoostyAccess({ hasAccess: true }, deadline), true);

const key = randomBytes(32).toString('base64url');
const folder = await mkdtemp(join(tmpdir(), 'hp-sessions-'));
const socket = join(folder, 's');
const valid = { sub: 'member', authenticatedAt: Date.now() - 300, expiresAt: Date.now() + 90_000, index: 1 };
let calls = 0;
let touches = 0;
let touchStatus = 200;
const renewal = { ...valid, index: 0, expiresAt: valid.expiresAt + 5000 };
let touched = renewal;
let code = 200;
let data = JSON.stringify(valid);
let ownership = { accountId: 'member', telegramId: '', oidcLinked: true };
const evidence = { found: true, active: true, stale: false, levelName: 'Алмаз', price: 150,
  willRenew: false, dates: { nextPaymentAt: null } };
const paid = { accountId: 'member', boostyEmail: 'sub@example.test', subscription: evidence };
let accessReply: unknown = paid;
const telegramId = '12345678901234567890';
const linkCode = 'TG-' + 'Ab_-'.repeat(6);
const botLinkReply = { telegramId, accountId: 'member' };
let linkReply: unknown = botLinkReply;
let links = 0;
const backend = http.createServer(async (req, res) => {
  const link = req.url === '/internal/v1/account-control/telegram-link';
  const reverse = req.url === '/internal/v1/account-control/telegram-owner';
  const access = req.url === '/internal/v1/boosty/check';
  const telegram = req.url === '/internal/v1/account-control/telegram';
  const boosty = req.url === '/internal/v1/account-control/boosty';
  const activity = req.url === '/internal/v1/browser-session/touch';
  if (!link && !reverse && !telegram && !boosty && !access && !activity) {
    calls++;
    assert.equal(req.url, '/internal/v1/browser-session');
  }
  assert.equal(req.method, 'POST');
  assert.equal(req.headers.host, 'hearthpulse.net');
  assert.equal(req.headers.cookie, undefined);
  assert.equal(req.headers.authorization, 'Bearer ' + key);
  assert.equal(req.headers['x-identity-client-ip'], '127.0.0.1');
  let body = '';
  for await (const chunk of req) body += chunk;
  if (link) {
    links++;
    assert.deepEqual(JSON.parse(body), { telegramId, code: linkCode });
    if (code !== 200) res.writeHead(code).end();
    else res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(linkReply));
    return;
  }
  if (activity) {
    touches++;
    assert.deepEqual(JSON.parse(body), { sub: 'member', tokens: ['here'] });
    res.writeHead(touchStatus, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(touched));
    return;
  }
  if (access) {
    assert.deepEqual(JSON.parse(body), { accountId: 'member' });
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(accessReply));
    return;
  }
  if (boosty) {
    assert.deepEqual(JSON.parse(body), { accountId: 'member' });
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ accountId: 'member', boostyEmail: 'sub@example.test' }));
    return;
  }
  if (telegram || reverse) {
    assert.deepEqual(JSON.parse(body), reverse ? { telegramId: '12345678901234567890' } : { accountId: 'member' });
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(ownership));
    return;
  }
  assert.deepEqual(JSON.parse(body), { tokens: ['expired', 'here'] });
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(data);
});
backend.listen(socket);
await once(backend, 'listening');
const config = { HEARTHPULSE_GO_SESSIONS: '1', IDENTITY_APP_KEY: key };
assert.equal(goBrowserSessions({}), null);
assert.throws(() => goBrowserSessions({ HEARTHPULSE_GO_SESSIONS: 'yes' }));
assert.throws(() => goBrowserSessions({ HEARTHPULSE_GO_SESSIONS: '1' }));
const go = goBrowserSessions(config, socket)!;
const site = express();
site.use(go.middleware('__Host-login', 'old'));
site.get('/', (req, res) => {
  const match = go.read(req);
  if (!match) return res.json({ guest: true });
  assert.equal(match.token, 'here');
  assert.equal(go.project(req, () => null, () => null), null);
  assert.equal(go.project(req, () => ({ id: 'foreign' }), () => null), null);
  assert.equal(go.project(req, id => ({ id, blockedAt: 'then' }), () => null), null);
  const projected = go.project(req, id => ({ id, role: 'member' }), (_request, token) => token === 'here' ? 'viewer' : null);
  assert.equal(projected?.user.id, 'member');
  const current = go.project(req, id => ({ id, telegramId: 'old', telegramUsername: 'stale' }), () => null);
  assert.equal(current?.user.telegramId, ownership.telegramId || undefined);
  assert.equal(current?.user.telegramUsername, undefined);
  assert.equal(current?.user.telegramOidcLinked, ownership.oidcLinked);
  assert.equal(projected?.viewerSession, 'viewer');
  assert.equal(projected?.expiresAt(), valid.expiresAt);
  res.json({ id: match.sub, expiresAt: match.expiresAt });
});
const client = site.listen(0, '127.0.0.1');
await once(client, 'listening');
const address = client.address();
assert.ok(address && typeof address !== 'string');
const run = async (want: number, cookie = 'old=expired; old=here') => {
  const response = await fetch('http://127.0.0.1:' + address.port, { headers: { cookie, 'X-Identity-Client-IP': '192.0.2.1' } });
  assert.equal(response.status, want);
  if (want === 503) assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  const text = await response.text();
  assert.ok(!text.includes(key) && !text.includes('here'));
  return JSON.parse(text);
};
try {
  assert.deepEqual(await run(200, '__Host-login=%; old=here'), { guest: true });
  assert.deepEqual(await run(200, '__Host-login=expired; __Host-login=here'), { guest: true });
  for (const path of ['/api/auth/login', '/api/Auth/Logout/', '/identity/token', '/api/account/sessions/revoke-others',
    '/api/subscription/email/request', '/api/subscription/email/confirm/']) {
    const response = await fetch('http://127.0.0.1:' + address.port + path, { method: 'POST' });
    assert.equal(response.status, 503);
  }
  for (const service of ['cover', 'mail', 'kolodahs', 'manacost']) {
    for (const action of ['start', 'authorize', 'callback']) {
      const response = await fetch('http://127.0.0.1:' + address.port + '/api/auth/' + service + '/' + action);
      assert.equal(response.status, 404, 'SSO belongs to the application router');
    }
  }
  const webhook = '/api/auth/telegram/bot/webhook';
  const delivery = await fetch('http://127.0.0.1:' + address.port + webhook, {
    method: 'POST', headers: { cookie: 'old=expired; old=here' },
  });
  assert.equal(delivery.status, 404, 'webhook passes through the session middleware to the router');
  assert.equal(calls, 0, 'the webhook never resolves browser cookies');
  const link = () => go.linkTelegram(telegramId, linkCode);
  assert.equal(await link(), 'member');
  code = 409;
  assert.equal(await link(), null);
  for (code of [401, 404, 503]) await assert.rejects(link());
  code = 200;
  for (const bad of [{ accountId: '' }, { accountId: ' member' }, { telegramId: '1' }, { role: 'admin' }]) {
    linkReply = { ...botLinkReply, ...bad };
    await assert.rejects(link());
  }
  assert.equal(links, 9, 'one request per link, no retries');
  assert.deepEqual(await run(200), { id: 'member', expiresAt: valid.expiresAt });
  assert.equal(touches, 0);
  async function activity(expected: number, block = false) {
    const req = { path: '/api/auth/me', headers: { cookie: 'old=expired; old=here' } } as express.Request;
    let continued = false;
    await go.middleware('__Host-login', 'old')(req, {} as express.Response, () => { continued = true; });
    assert.ok(continued);
    let locallyBlocked = false;
    const projected = go.project(req, id => ({ id, blockedAt: locallyBlocked }), () => null);
    assert.ok(projected);
    const result = projected.touch();
    locallyBlocked = block;
    if (expected === 200) {
      await result;
      assert.equal(projected.expiresAt(), renewal.expiresAt);
    } else {
      await assert.rejects(result);
      assert.equal(projected.expiresAt(), valid.expiresAt);
    }
  }
  await activity(200);
  assert.equal(touches, 1);
  await activity(503, true);
  for (const bad of [{ sub: 'other' }, { index: 1 }, { expiresAt: valid.expiresAt - 1 },
    { authenticatedAt: valid.authenticatedAt + 1 }, { role: 'admin' }]) {
    touched = { ...renewal, ...bad };
    await activity(503);
  }
  touched = renewal;
  for (touchStatus of [401, 503]) await activity(503);
  assert.equal(touches, 9);
  touchStatus = 200;
  code = 401;
  assert.deepEqual(await run(200), { guest: true });
  code = 503;
  await run(503);
  code = 200;
  for (const bad of [{ index: 2 }, { sub: '' }, { expiresAt: 1 }, { admin: true }, { sub: 'x'.repeat(4096) }]) {
    data = JSON.stringify({ ...valid, ...bad });
    await run(503);
  }
  for (const invalid of [{ accountId: 'other' }, { telegramId: '01' }, { telegramId: 123 },
      { telegramId: '1x' }, { oidcLinked: 'true' }, { role: 'admin' }]) {
    const saved = ownership;
    ownership = { ...saved, ...invalid } as typeof ownership;
    await assert.rejects(go.withTelegram({ id: 'member', telegramId: 'stale' }));
    ownership = saved;
  }
  ownership = { accountId: 'member', telegramId: '12345678901234567890', oidcLinked: false };
  const numeric = ownership.telegramId;
  assert.equal(await go.telegramAccount(numeric), 'member');
  for (const invalid of ['', '0', '01', ' 12', '12a']) assert.equal(await go.telegramAccount(invalid), null);
  ownership.telegramId = '777';
  await assert.rejects(go.telegramAccount(numeric));
  ownership.telegramId = numeric;
  code = 404;
  assert.equal(await go.telegramAccount(numeric), null);
  code = 503;
  await assert.rejects(go.telegramAccount(numeric));
  code = 200;
  let blockedAt: string | undefined;
  let subject: string | null = null;
  const owners = subscriptionOwners<{ id: string; blockedAt?: string; telegramId?: string }>(
    go, id => ({ id, blockedAt, telegramId: 'stale' }), () => subject,
  );
  const exact = await owners.ecosystemOwner('', '', numeric, () => null);
  assert.equal(exact?.id, 'member');
  assert.equal(exact?.telegramId, numeric);
  assert.equal(await owners.ecosystemOwner('member', '', '123', () => null), null);
  assert.equal(await owners.ecosystemOwner('', '', 'xyz', () => null), null);
  const binding = await owners.currentBinding('member');
  assert.equal(binding, bindingOf({ id: 'member', telegramId: ownership.telegramId, boostyEmail: 'sub@example.test' }));
  for (const change of [{ id: 'other' }, { telegramId: '11111111' }, { boostyEmail: 'other@example.test' }]) {
    assert.notEqual(binding, bindingOf({ id: 'member', telegramId: ownership.telegramId, boostyEmail: 'sub@example.test', ...change }));
  }
  const linking = owners.currentBinding('member');
  subject = 'private-patron-A';
  const linked = await linking;
  assert.ok(linked && linked !== binding);
  const snapshot = await owners.subscriptionOwner({ id: 'member', blockedAt });
  assert.equal(bindingOf(snapshot), linked);
  assert.ok(!JSON.stringify(snapshot).includes(subject));
  subject = 'private-patron-B';
  assert.notEqual(bindingOf(await owners.subscriptionOwner(snapshot)), bindingOf(snapshot));
  subject = null;
  assert.equal(await owners.currentBinding('member'), binding);
  const legacy = subscriptionOwners(null, () => snapshot, () => assert.fail('disabled mode queried Patreon'));
  assert.equal(await legacy.subscriptionOwner(snapshot), snapshot);
  let profile = { id: 'member', email: 'latest@example.test', telegramId: '23', blockedAt: '' };
  const local = subscriptionOwners(null, () => profile, () => assert.fail('disabled mode queried Patreon'));
  const earlier = { ...profile, email: 'previous@example.test' };
  const resolved = await local.subscriptionOwner(earlier);
  assert.equal(resolved.email, profile.email);
  const oldBinding = bindingOf(resolved);
  profile = { ...profile, email: 'updated@example.test' };
  assert.notEqual(await local.currentBinding(profile.id), oldBinding);
  profile = { ...profile, blockedAt: 'blocked' };
  await assert.rejects(local.subscriptionOwner(earlier));
  const pending = owners.currentBinding('member');
  blockedAt = '2026-01-01';
  assert.equal(await pending, null, 'blocked mid-request');
  assert.equal(await owners.currentBinding('member'), null);
  blockedAt = undefined;
  assert.equal(await go.boostyAddress('member'), 'sub@example.test');
  const lookup = () => go.checkBoosty('member', 'sub@example.test');
  assert.deepEqual(await lookup(), evidence);
  for (const bad of [{ accountId: 'different' }, { boostyEmail: 'other@example.test' },
    { subscription: null }, { subscription: { ...evidence, active: 'true' } },
    { subscription: { ...evidence, found: false } }, { subscription: { ...evidence, stale: true } },
    { subscription: { ...evidence, price: -1 } }, { subscription: { ...evidence, dates: {} } },
    { subscription: { ...evidence, willRenew: 1 } }, { subscription: { ...evidence, extra: 'unexpected' } }]) {
    accessReply = { ...paid, ...bad };
    await assert.rejects(lookup());
  }
  accessReply = paid;
  const bot = await go.withTelegram({ id: 'member' });
  assert.equal(bot.telegramId, ownership.telegramId);
  assert.equal(bot.telegramOidcLinked, false);
  code = 404;
  await assert.rejects(go.withTelegram({ id: 'member', telegramId: 'stale' }));
  code = 200;
  assert.equal(calls, 8 + touches, 'one extra lookup per activity fixture');
  data = 'null';
  await run(503);
  backend.close();
  await once(backend, 'close');
  await run(503);
} finally {
  client.close();
  if (backend.listening) backend.close();
  await rmdir(folder);
}

// Optional end-to-end fixture from the private Go socket test. Only disposable
// session data crosses this process boundary.
if (process.env.TEST_SOCKET && process.env.TEST_SESSION) {
  const service = goBrowserSessions({ HEARTHPULSE_GO_SESSIONS: '1', IDENTITY_APP_KEY: process.env.IDENTITY_APP_KEY }, process.env.TEST_SOCKET)!;
  assert.equal(await service.boostyAddress('owner'), '');
  if (process.env.TEST_BOOSTY === '1') {
    const checked = await service.checkBoosty('boosty-owner', 'paid+test@example.test');
    assert.equal(checked.active, true);
    assert.equal(checked.willRenew, false);
    assert.equal(checked.levelName, 'Алмаз');
    assert.equal(checked.dates?.nextPaymentAt, null);
  }
  if (process.env.TEST_TELEGRAM_OWNER === '1') {
    assert.equal(await service.telegramAccount('12345678901234567890'), 'boosty-owner');
    assert.equal(await service.telegramAccount('404'), null);
  }
  const fresh = await service.withTelegram({ id: 'owner', telegramId: 'stale' });
  assert.equal(fresh.telegramId, undefined);
  assert.equal(fresh.telegramOidcLinked, false);
  const state = await service.patreon.begin(process.env.TEST_SESSION);
  const linked = await service.patreon.finish(state, process.env.TEST_SESSION, 'fixture-23');
  assert.deepEqual(linked, { accountId: 'owner', sessionToken: '' });
  await assert.rejects(service.patreon.finish(state, process.env.TEST_SESSION, 'fixture-23'));
  const login = await service.patreon.finish(await service.patreon.begin(''), '', 'fixture-23');
  assert.equal(login.accountId, 'owner');
  assert.ok(login.sessionToken && login.sessionToken !== process.env.TEST_SESSION);
  const req = { path: '/api/auth/me', headers: { cookie: 'old=expired; old=' + process.env.TEST_SESSION } } as express.Request;
  let continued = false;
  await service.middleware('__Host-login', 'old')(req, {} as express.Response, () => { continued = true; });
  assert.ok(continued);
  assert.equal(service.read(req)?.sub, 'owner');
  assert.ok(service.read(req)?.token === process.env.TEST_SESSION);
  const projected = service.project(req, id => ({ id }), () => null);
  assert.ok(projected);
  const deadline = projected.expiresAt();
  await projected.touch();
  assert.equal(projected.expiresAt(), deadline, 'fixed private fixture cannot roll');
}

const connections = new DatabaseSync(':memory:');
const originalFetch = globalThis.fetch;
try {
  connections.exec(`CREATE TABLE patreon_connections (user_id TEXT PRIMARY KEY, patreon_user_id TEXT UNIQUE NOT NULL,
    access_token_ciphertext TEXT, refresh_token_ciphertext TEXT, token_expires_at INTEGER, connected_at TEXT, updated_at TEXT)`);
  const service = createPatreonSubscriptionService({
    database: () => connections, client: { clientId: 'fixture', clientSecret: 'fixture' },
    cipher: { encrypt: value => value, decrypt: value => value }, campaignId: '', fullAccessTierIds: [],
    allEntitlements: () => ({}), emptyEntitlements: () => ({}),
  });
  const account = { id: 'member' };
  const link = (id: string, expiresAt = 1) => service.saveAuthorization(account, {
    identity: { data: { id } }, token: { accessToken: 'fixture', refreshToken: 'fixture', expiresAt },
  });
  globalThis.fetch = async (_url, init) => init?.method === 'POST'
    ? Response.json({ access_token: 'late', refresh_token: 'late', expires_in: 3600 })
    : Response.json({ data: { id: 'first' } });
  for (const expiry of [1, Date.now() + 60_000]) {
    link('first', expiry);
    const checking = service.checkSubscription(account);
    link('second');
    const result = await checking;
    assert.equal(connections.prepare('SELECT token_expires_at FROM patreon_connections').get()?.token_expires_at, 1);
    assert.throws(result, /Patreon authorization changed/);
  }
  link('first');
  assert.equal((await service.checkSubscription(account))().checked, true);
  assert.ok(Number(connections.prepare('SELECT token_expires_at FROM patreon_connections').get()?.token_expires_at) > Date.now());
} finally {
  globalThis.fetch = originalFetch;
  connections.close();
}

const db = new DatabaseSync(':memory:');
try {
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, public_numeric_id INTEGER UNIQUE, email TEXT UNIQUE, name TEXT,
    country TEXT, newsletter_opt_in INTEGER, avatar_initials TEXT, role TEXT, password_hash TEXT, created_at TEXT, updated_at TEXT)`);
  db.exec(`CREATE TABLE mailing_contacts (
    id TEXT PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE, user_id TEXT, name TEXT, consent_status TEXT,
    consent_source TEXT, consented_at TEXT, verified_at TEXT, unsubscribed_at TEXT, suppressed_reason TEXT,
    account_state TEXT, former_at TEXT, first_seen_at TEXT, last_seen_at TEXT, updated_at TEXT)`);
  const mailing = {
    contactId: (email: string) => 'm-' + email, normalizeEmail: (email: unknown) => String(email).toLowerCase(),
    normalizeOptionalText: (input: unknown) => String(input), isRealEmail: (email: string) => !email.endsWith('.local'),
  };
  const sub = 'hp_' + 'X'.repeat(26);
  const second = 'hp_' + 'Q'.repeat(26);
  const profile = { sub, email: 'new@example.test', name: 'Читатель', country: 'RU', newsletterOptIn: true };
  for (const other of [{ sub: second }, { role: 'admin' }, { email: 'not-an-address' }]) {
    await assert.rejects(provisionGoProfile(db, sub, async () => ({ ...profile, ...other }), mailing));
  }
  await Promise.all([1, 2].map(() => provisionGoProfile(db, sub, async () => profile, mailing)));
  const subscribed = db.prepare('SELECT * FROM mailing_contacts WHERE user_id = ?').get(sub);
  assert.equal(subscribed?.consent_status, 'subscribed');
  assert.ok(subscribed?.verified_at && subscribed.consented_at);
  const former = 'hp_' + 'B'.repeat(26);
  db.exec(`INSERT INTO mailing_contacts (id,email,consent_status,verified_at,consented_at,first_seen_at,suppressed_reason)
    VALUES ('former','existing@example.test','subscribed','then','then','2000','')`);
  await provisionGoProfile(db, former, async () => ({ ...profile, sub: former, email: 'existing@example.test',
    newsletterOptIn: false }), mailing);
  assert.equal(db.prepare('SELECT newsletter_opt_in FROM users WHERE id=?').get(former)?.newsletter_opt_in, 1);
  assert.equal(db.prepare('SELECT consented_at FROM mailing_contacts WHERE user_id=?').get(former)?.consented_at, 'then');
  const declined = 'hp_' + 'Y'.repeat(26);
  db.exec(`INSERT INTO mailing_contacts (id,email,consent_status,unsubscribed_at,suppressed_reason,first_seen_at)
    VALUES ('late','late@example.test','unsubscribed','then','user-unsubscribed','2000')`);
  await provisionGoProfile(db, declined, async () => ({ ...profile, sub: declined, email: 'late@example.test' }), mailing);
  assert.equal(db.prepare('SELECT newsletter_opt_in FROM users WHERE id=?').get(declined)?.newsletter_opt_in, 0);
  const late = db.prepare('SELECT * FROM mailing_contacts WHERE user_id=?').get(declined);
  assert.equal(late?.consent_status, 'unsubscribed');
  assert.equal(late?.unsubscribed_at, 'then');
  assert.equal(late?.suppressed_reason, 'user-unsubscribed');
  assert.equal(late?.verified_at, null);
  db.exec(`ALTER TABLE users ADD COLUMN contact_vk_url TEXT;
    ALTER TABLE users ADD COLUMN contact_telegram TEXT;
    ALTER TABLE users ADD COLUMN contact_email TEXT;
    ALTER TABLE users ADD COLUMN blocked_at TEXT`);
  const reload = (id: string) => db.prepare('SELECT id FROM users WHERE id=?').get(id) ?? null;
  const consent = (user: Record<string, unknown>, enabled: boolean) => {
    db.prepare('UPDATE mailing_contacts SET consent_status=? WHERE user_id=?')
      .run(enabled ? 'subscribed' : 'unsubscribed', String(user.id));
  };
  assert.throws(() => updateGoProfile(db, sub, { country: 'KZ', newsletterOptIn: false }, reload, (user, enabled) => {
    consent(user, enabled);
    throw new Error('test mailing failure');
  }), /test mailing failure/);
  assert.equal(db.prepare('SELECT country FROM users WHERE id=?').get(sub)?.country, 'RU');
  assert.equal(db.prepare('SELECT consent_status FROM mailing_contacts WHERE user_id=?').get(sub)?.consent_status, 'subscribed');
  assert.equal(db.isTransaction, false);
  assert.equal(updateGoProfile(db, declined, { newsletterOptIn: true }, reload, consent)?.id, declined);
  assert.equal(db.prepare('SELECT consent_status FROM mailing_contacts WHERE user_id=?').get(declined)?.consent_status, 'subscribed');
  assert.equal(db.prepare('SELECT newsletter_opt_in FROM users WHERE id=?').get(declined)?.newsletter_opt_in, 1);
  const rollback = 'hp_' + 'W'.repeat(26);
  await assert.rejects(provisionGoProfile(db, rollback, async () => ({ ...profile, sub: rollback,
    email: 'rollback@example.test' }), { ...mailing, contactId: () => { throw new Error('test'); } }));
  assert.equal(db.prepare('SELECT id FROM users WHERE id=?').get(rollback), undefined);
  const row = db.prepare('SELECT * FROM users WHERE id=?').get(sub);
  assert.equal(row?.role, 'user');
  assert.equal(row?.password_hash, 'external-only');
  assert.equal(row?.public_numeric_id, 1);
  assert.equal(row?.newsletter_opt_in, 1);
  db.prepare("UPDATE users SET role='admin' WHERE id=?").run(sub);
  await provisionGoProfile(db, sub, async () => { throw new Error('must not fetch twice'); }, mailing);
  assert.equal(db.prepare('SELECT role FROM users WHERE id=?').get(sub)?.role, 'admin');
  await assert.rejects(provisionGoProfile(db, second, async () => ({ ...profile, sub: second }), mailing));
  await provisionGoProfile(db, second, async () => ({ ...profile, sub: second, email: '', newsletterOptIn: false }), mailing);
  assert.equal(db.prepare('SELECT id FROM mailing_contacts WHERE user_id=?').get(second), undefined);
  assert.equal(db.prepare('SELECT email FROM users WHERE id=?').get(second)?.email, second.toLowerCase() + '@social.local');
  db.prepare('DELETE FROM users WHERE id=?').run(sub);
  await assert.rejects(provisionGoProfile(db, sub, async () => profile, mailing));
  if (process.env.TEST_SOCKET && process.env.TEST_NATIVE_SESSION) {
    const service = goBrowserSessions({ HEARTHPULSE_GO_SESSIONS: '1', IDENTITY_APP_KEY: process.env.IDENTITY_APP_KEY }, process.env.TEST_SOCKET)!;
    const req = { path: '/api/auth/me', headers: { cookie: '__Host-login=' + process.env.TEST_NATIVE_SESSION } } as express.Request;
    for (let i = 0; i < 2; i++) {
      let continued = false;
      await service.middleware('__Host-login', 'old', { db: () => db, mailing })(req, {} as express.Response, () => { continued = true; });
      assert.ok(continued);
      assert.equal(service.read(req)?.sub, process.env.TEST_NATIVE_ID);
      assert.equal(db.prepare('SELECT role FROM users WHERE id=?').get(process.env.TEST_NATIVE_ID!)?.role, 'user');
    }
    const account = process.env.TEST_NATIVE_ID!;
    if (process.env.TEST_TELEGRAM_LINK_CODE) {
      const link = () => service.linkTelegram('876543210', process.env.TEST_TELEGRAM_LINK_CODE!);
      assert.equal(await link(), account);
      assert.equal(await link(), null);
      assert.equal(await service.telegramAccount('876543210'), account);
    }
    const queue = service.startBlockDelivery(db);
    try {
      for (const blocked of [true, false]) {
        db.exec('BEGIN IMMEDIATE');
        const marker = queue.stage(account, blocked, blocked ? 'blocked' : '');
        db.prepare('UPDATE users SET blocked_at=? WHERE id=?').run(marker, account);
        db.exec('COMMIT');
        await queue.deliver(account);
        queue.ensureReady(account);
        assert.equal(Boolean(db.prepare('SELECT blocked_at FROM users WHERE id=?').get(account)?.blocked_at), blocked);
        let continued = false;
        await service.middleware('__Host-login', 'old', { db: () => db, mailing })(req, {} as express.Response, () => { continued = true; });
        assert.ok(continued);
        assert.equal(service.read(req), null, 'revoked Go session never revives');
      }
    } finally { queue.stop(); }
  }
} finally {
  db.close();
}

const controls = new DatabaseSync(':memory:');
try {
  controls.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, blocked_at TEXT);
    INSERT INTO users VALUES ('u',NULL),('v','already')`);
  let respond = false;
  const sent: unknown[] = [];
  const deliver = async (command: { accountId: string; revision: number; blocked: boolean }) => {
    sent.push(command);
    if (!respond) throw new Error('unavailable');
    return { blocked: command.blocked, revision: command.revision };
  };
  const outbox = createBlockOutbox(controls, deliver);
  const blocked = () => controls.prepare("SELECT blocked_at FROM users WHERE id='u'").get()?.blocked_at;
  const change = (value: boolean) => {
    controls.exec('BEGIN IMMEDIATE');
    try {
      outbox.ensureReady('u');
      const marker = outbox.stage('u', value, value ? 'now' : '');
      controls.prepare("UPDATE users SET blocked_at=? WHERE id='u'").run(marker || null);
      controls.exec('COMMIT');
    } catch (error) {
      controls.exec('ROLLBACK');
      throw error;
    }
  };
  controls.exec('BEGIN IMMEDIATE');
  outbox.stage('u', true, 'now');
  controls.exec('ROLLBACK');
  await outbox.flush();
  assert.equal(sent.length, 0);
  change(true);
  await assert.rejects(outbox.deliver('u'));
  assert.equal(blocked(), 'now');
  assert.throws(() => change(false));
  respond = true;
  await createBlockOutbox(controls, deliver).flush();
  assert.deepEqual(sent, Array(2).fill({ accountId: 'u', revision: 1, blocked: true }));
  change(false);
  assert.equal(blocked(), 'now');
  const stale = createBlockOutbox(controls, async () => ({ blocked: false, revision: 1 }));
  await assert.rejects(stale.deliver('u'));
  assert.equal(blocked(), 'now');
  await outbox.deliver('u');
  assert.equal(blocked(), null);
  assert.deepEqual(sent.at(-1), { accountId: 'u', revision: 2, blocked: false });
  assert.equal(controls.prepare("SELECT blocked_at FROM users WHERE id='v'").get()?.blocked_at, 'already');
} finally {
  controls.close();
}
