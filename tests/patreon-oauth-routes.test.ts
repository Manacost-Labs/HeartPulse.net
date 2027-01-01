import assert from 'node:assert/strict';
import express from 'express';
import { encodeSignedStateCookie } from '../server/authRedirect.js';
import { registerPatreonOAuthRoutes } from '../server/patreonOAuthRoutes.js';
import { subscriptionRefreshes } from '../server/app/goSubscriptions.js';

async function overlappingRefresh() {
  const run = subscriptionRefreshes<void>();
  let finish!: () => void;
  const waiting = new Promise<void>(resolve => { finish = resolve; });
  const earlier = run('owner', 'same', true, async assertCurrent => {
    await waiting;
    assertCurrent();
  });
  await run('owner', 'same', true, async check => check());
  finish();
  return earlier;
}

const client = { clientId: 'patreon-client', clientSecret: 'test-only-patreon-secret' };
const linkedUser = { id: 'user-42' };
const app = express();
let saved = 0;
let failedStage = '';
let refreshed = 0;
let provisioned = 0;
let authCookies = 0;

registerPatreonOAuthRoutes(app, {
  appUrl: 'https://hearthpulse.net',
  client,
  cookieValue: request => String(request.headers['x-patreon-state'] || ''),
  cookieSecure: () => true,
  cookieDomain: () => 'Domain=hearthpulse.net',
  setPrivateNoStore: response => response.setHeader('Cache-Control', 'private, no-store'),
  userAuth: request => {
    if (request.headers['x-failing-store']) throw new Error('test database failure');
    return request.headers['x-user'] === 'user-42' ? linkedUser : null;
  },
  setAuthCookie: (_request, response, token) => {
    authCookies += 1;
    response.append('Set-Cookie', `manacost_auth=${token}; HttpOnly`);
  },
  provisionUser: () => {
    provisioned += 1;
    return { user: linkedUser, token: 'session-token' };
  },
  saveAuthorization: () => {
    if (failedStage === 'save') throw new Error('storage error');
    saved += 1;
  },
  refreshSubscription: async (_user, force) => {
    assert.equal(force, true);
    refreshed += 1;
    if (failedStage === 'refresh') throw new Error('subscription owner unavailable');
    if (provisioned) await overlappingRefresh();
  },
  exchangeAuthorization: async () => ({
    token: { accessToken: 'access', refreshToken: 'refresh', expiresAt: Date.now() + 3_600_000 },
    identity: { data: { id: 'patreon-user-7' } },
  }),
});

app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(503).end();
});
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});
const address = server.address();
assert.ok(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;

try {
  for (const action of ['start', 'callback']) {
    const unavailable = await fetch(origin + '/api/auth/patreon/' + action, {
      headers: { 'x-failing-store': '1' }, redirect: 'manual', signal: AbortSignal.timeout(2000),
    });
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('cache-control'), 'private, no-store');
  }
  const anonymous = await fetch(`${origin}/api/auth/patreon/start`, { redirect: 'manual' });
  assert.equal(anonymous.status, 302);
  assert.match(String(anonymous.headers.get('location')), /^https:\/\/www\.patreon\.com\/oauth2\/authorize/);
  assert.equal(anonymous.headers.get('cache-control'), 'private, no-store');

  const reader = await fetch(`${origin}/api/auth/patreon/start?readerLogin=1`, {
    redirect: 'manual', headers: { 'X-User': 'user-42' },
  });
  assert.equal(reader.headers.get('location'), '/?login');
  assert.equal(reader.headers.get('set-cookie'), null, 'a Reader fallback must never initiate linking');

  const start = await fetch(`${origin}/api/auth/patreon/start?returnTo=/profile`, {
    redirect: 'manual',
    headers: { 'X-User': 'user-42' },
  });
  assert.equal(start.status, 302);
  const authorizationUrl = new URL(String(start.headers.get('location')));
  assert.equal(authorizationUrl.origin, 'https://www.patreon.com');
  assert.equal(authorizationUrl.searchParams.get('redirect_uri'), 'https://hearthpulse.net/api/auth/patreon/callback');
  assert.equal(authorizationUrl.searchParams.get('scope'), 'identity identity.memberships');
  const startCookie = String(start.headers.get('set-cookie'));
  assert.match(startCookie, /HttpOnly/);
  assert.match(startCookie, /SameSite=Lax/);
  assert.match(startCookie, /Secure/);

  const state = 'expected-state';
  const signedState = encodeSignedStateCookie({
    state,
    userId: 'user-42',
    returnTo: '/profile',
    expiresAt: Date.now() + 60_000,
  }, client.clientSecret);
  const rejected = await fetch(`${origin}/api/auth/patreon/callback?state=wrong&code=code`, {
    redirect: 'manual',
    headers: { 'X-User': 'user-42', 'X-Patreon-State': signedState },
  });
  assert.equal(rejected.headers.get('location'), '/?login&patreon=error');
  assert.equal(saved, 0);

  const accepted = await fetch(`${origin}/api/auth/patreon/callback?state=${state}&code=code`, {
    redirect: 'manual',
    headers: { 'X-User': 'user-42', 'X-Patreon-State': signedState },
  });
  assert.equal(accepted.headers.get('location'), '/profile');
  assert.equal(saved, 1);
  assert.equal(refreshed, 1);
  assert.match(String(accepted.headers.get('set-cookie')), /Max-Age=0/);

  const loginState = encodeSignedStateCookie({
    state: 'login-state', userId: '', returnTo: '/?login&patreon=linked', expiresAt: Date.now() + 60_000,
  }, client.clientSecret);
  const login = await fetch(`${origin}/api/auth/patreon/callback?state=login-state&code=code`, {
    redirect: 'manual', headers: { 'X-Patreon-State': loginState },
  });
  assert.equal(login.headers.get('location'), '/?login&patreon=linked');
  assert.equal(provisioned, 1);
  assert.equal(authCookies, 1);
  assert.equal(saved, 2);
  assert.equal(refreshed, 2);
  for (failedStage of ['save', 'refresh']) {
    const failed = await fetch(`${origin}/api/auth/patreon/callback?state=login-state&code=code`, {
      redirect: 'manual', headers: { 'X-Patreon-State': loginState },
    });
    assert.equal(failed.headers.get('location'), '/?login&patreon=error');
    assert.equal(authCookies, 1, 'only a superseded check permits the completed login');
  }
} finally {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

console.log('Patreon OAuth route security tests passed');

const integrated = express();
integrated.use((req, _res, next) => { req.headers.host = req.headers["x-test-host"] === "other" ? "other.invalid" : "hearthpulse.net"; next(); });
const issuedState = 'A'.repeat(43);
let subject = 'patreon-42';
let started = 0;
let finished = 0;
let savedGo = 0;
let sessionsGo = 0;
let exchanges = 0;
registerPatreonOAuthRoutes(integrated, {
  appUrl: 'https://hearthpulse.net', client,
  cookieValue: (req, name) => req.headers.cookie?.split('; ').find(item => item.startsWith(name + '='))?.slice(name.length + 1) ?? '',
  cookieSecure: () => true, cookieDomain: () => 'Domain=hearthpulse.net',
  setPrivateNoStore: res => res.setHeader('Cache-Control', 'private, no-store'),
  userAuth: req => req.headers['x-active'] ? linkedUser : null,
  setAuthCookie: (_req, _res, token) => { assert.equal(token, 'B'.repeat(26)); sessionsGo++; },
  provisionUser: () => assert.fail('legacy provisioning called'),
  saveAuthorization: user => { assert.equal(user.id, linkedUser.id); savedGo++; },
  refreshSubscription: overlappingRefresh,
  exchangeAuthorization: async () => {
    exchanges++;
    return { token: { accessToken: 'access', refreshToken: 'refresh', expiresAt: 1 }, identity: { data: { id: subject } } };
  },
  identity: {
    read: req => req.headers['x-active'] ? { sub: linkedUser.id, token: 'active' } : null,
    find: id => id === linkedUser.id ? linkedUser : null,
    patreon: {
      begin: async () => { started++; return issuedState; },
      finish: async (state, token, id) => {
        assert.equal(state, issuedState);
        assert.equal(id, 'patreon-42');
        finished++;
        return { accountId: linkedUser.id, sessionToken: token ? '' : 'B'.repeat(26) };
      },
    },
  },
});
const privateServer = integrated.listen(0, '127.0.0.1');
await new Promise<void>(resolve => privateServer.once('listening', resolve));
try {
  const local = privateServer.address();
  assert.ok(local && typeof local !== 'string');
  const goRequest = (path: string, method: string, headers: Record<string, string>) =>
    fetch('http://127.0.0.1:' + local.port + '/api/auth/patreon/' + path,
      { method, headers: { host: 'hearthpulse.net', ...headers }, redirect: 'manual' });
  const active = { 'x-active': 'yes' };
  await goRequest('start', 'GET', { 'x-test-host': 'other' });
  const same = { ...active, origin: 'https://hearthpulse.net' };
  const callback = 'callback?state=' + issuedState + '&code=proof';
  const failure = '/?login&patreon=error';
  assert.equal((await goRequest('start', 'GET', active)).headers.get('location'), failure);
  await goRequest('link-start', 'POST', { ...active, origin: 'https://other.invalid' });
  await goRequest('link-start', 'POST', { origin: same.origin });
  assert.equal(started, 0);
  for (const link of [false, true]) {
    const res = link ? await goRequest('link-start', 'POST', same) : await goRequest('start', 'GET', {});
    const header = res.headers.get('set-cookie') || '';
    assert.match(header, /^__Host-hp_patreon=.*; Path=\/; .*HttpOnly.*Secure/);
    assert.doesNotMatch(header, /Domain=/);
    const cookie = header.split(';')[0];
    const current = link ? { ...active, cookie } : { cookie };
    const before = exchanges;
    await goRequest(callback, 'GET', link ? { cookie } : { ...active, cookie });
    await goRequest(callback + '&state=' + issuedState, 'GET', current);
    await goRequest(callback, 'GET', { ...current, cookie: cookie + '; ' + cookie });
    assert.equal(exchanges, before);
    subject = ' patreon-42';
    assert.equal((await goRequest(callback, 'GET', current)).headers.get('location'), failure);
    subject = 'patreon-42';
    assert.equal((await goRequest(callback, 'GET', current)).headers.get('location'), '/?login&patreon=linked');
  }
  assert.deepEqual([started, finished, savedGo, sessionsGo], [2, 2, 2, 1]);
} finally {
  privateServer.close();
}
