import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rmdir } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock } from 'node:test';
import {
  createSocialAuthorizationUrl,
  fetchSocialProfile,
  fetchTelegramProfile,
  isSocialProvider,
  parseSocialProfile,
} from '../server/socialOAuth.js';

assert.equal(isSocialProvider('discord'), true);
assert.equal(isSocialProvider('google'), true);
assert.equal(isSocialProvider('yandex'), true);
assert.equal(isSocialProvider('telegram'), false);

const authorization = new URL(createSocialAuthorizationUrl({
  provider: 'discord',
  clientId: 'client-id',
  redirectUri: 'https://hearthpulse.net/api/auth/discord/callback',
  state: 'state-value',
  codeChallenge: 'challenge-value',
}));
assert.equal(authorization.origin, 'https://discord.com');
assert.equal(authorization.pathname, '/oauth2/authorize');
assert.equal(authorization.searchParams.get('response_type'), 'code');
assert.equal(authorization.searchParams.get('scope'), 'identify email');
assert.equal(authorization.searchParams.get('state'), 'state-value');
assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');

assert.deepEqual(parseSocialProfile('discord', {
  id: '123', username: 'arena-player', global_name: 'Arena Player', avatar: 'avatar-hash', email: 'player@example.test', verified: true,
}), {
  subject: '123', name: 'Arena Player', username: 'arena-player', email: 'player@example.test', photoUrl: 'https://cdn.discordapp.com/avatars/123/avatar-hash.png',
});

assert.equal(parseSocialProfile('google', { sub: '' }), null);
assert.deepEqual(parseSocialProfile('yandex', { id: '42', display_name: 'Яндекс Игрок', login: 'yandex-player', default_email: 'player@yandex.test' }), {
  subject: '42', name: 'Яндекс Игрок', username: 'yandex-player', email: 'player@yandex.test', photoUrl: '',
});

delete process.env.HEARTHPULSE_GO_SOCIAL;
const requests: Array<{ url: string; init?: RequestInit }> = [];
const profile = await fetchSocialProfile({
  provider: 'google', code: 'one-time-code', codeVerifier: 'proof', clientId: 'client-id', clientSecret: 'client-secret',
  redirectUri: 'https://hearthpulse.net/api/auth/google/callback',
  fetchImpl: async (url, init) => {
    requests.push({ url: String(url), init });
    if (requests.length === 1) return new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 });
    return new Response(JSON.stringify({ sub: 'google-1', name: 'Google Player', email: 'player@example.test' }), { status: 200 });
  },
});
assert.equal(requests[0].url, 'https://oauth2.googleapis.com/token');
assert.equal(new URLSearchParams(String(requests[0].init?.body)).get('code_verifier'), 'proof');
assert.equal((requests[1].init?.headers as Record<string, string>).Authorization, 'Bearer access-token');
assert.deepEqual(profile, { subject: 'google-1', name: 'Google Player', username: '', email: 'player@example.test', photoUrl: '' });

const yandexRequests: Array<{ url: string; init?: RequestInit }> = [];
await fetchSocialProfile({
  provider: 'yandex', code: 'one-time-code', codeVerifier: 'proof', clientId: 'client-id', clientSecret: 'client-secret',
  redirectUri: 'https://hearthpulse.net/api/auth/yandex/callback',
  fetchImpl: async (url, init) => {
    yandexRequests.push({ url: String(url), init });
    if (yandexRequests.length === 1) return new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 });
    return new Response(JSON.stringify({ id: 'yandex-1', login: 'player' }), { status: 200 });
  },
});
assert.equal((yandexRequests[1].init?.headers as Record<string, string>).Authorization, 'OAuth access-token');

const directory = await mkdtemp(join(tmpdir(), 'hp-oauth-'));
const socketPath = join(directory, 'identity.sock');
const exchange = {
  provider: 'google', code: 'one-time-code', codeVerifier: 'proof', clientId: 'client-id', clientSecret: 'client-secret',
  redirectUri: 'https://hearthpulse.net/api/auth/google/callback',
} as const;
let directCalls = 0;
const fetchImpl = async () => { directCalls++; return new Response(null, { status: 500 }); };
let reply: (response: http.ServerResponse) => void;
const received: unknown[] = [];
const service = http.createServer(async (request, response) => {
  assert.equal(request.method, 'POST');
  assert.equal(request.url, '/v1/exchange');
  assert.equal(request.headers['content-type'], 'application/json');
  let body = '';
  for await (const chunk of request) body += chunk;
  received.push(JSON.parse(body));
  response.setHeader('content-type', 'application/json');
  reply(response);
});
const send = http.request;
const transport = mock.method(http, 'request', (options: http.RequestOptions, callback: (response: http.IncomingMessage) => void) => {
  assert.equal(options.socketPath, '/run/hp-identity-production.sock');
  return send({ ...options, socketPath }, callback);
});
try {
  service.listen(socketPath);
  await once(service, 'listening');
  process.env.HEARTHPULSE_GO_SOCIAL = '1';
  for (const [provider, userInfo, expected] of [
    ['google', { sub: 'g', name: 'G', email: 'G@example.test', picture: 'https://example.test/g' },
      { subject: 'g', name: 'G', username: '', email: 'g@example.test', photoUrl: 'https://example.test/g' }],
    ['discord', { id: '12', username: 'D', global_name: null, verified: false, email: 'd@example.test', avatar: 'a' },
      { subject: '12', name: 'D', username: 'D', email: '', photoUrl: 'https://cdn.discordapp.com/avatars/12/a.png' }],
    ['yandex', { id: '34', display_name: 'Игрок', login: 'Y', default_email: 'Y@example.test' },
      { subject: '34', name: 'Игрок', username: 'Y', email: 'y@example.test', photoUrl: '' }],
  ] as const) {
    const payload = { ...exchange, provider, redirectUri: `https://hearthpulse.net/api/auth/${provider}/callback` };
    reply = response => response.end(JSON.stringify(userInfo));
    assert.deepEqual(await fetchSocialProfile({ ...payload, fetchImpl }), expected);
    assert.deepEqual(received.pop(), payload);
  }
  for (const redirectUri of [
    'https://example.test/api/auth/google/callback', exchange.redirectUri + '?extra', 'https://hearthpulse.net/api/auth/discord/callback',
  ]) {
    assert.equal(await fetchSocialProfile({ ...exchange, redirectUri, fetchImpl }), null);
  }
  assert.equal(transport.mock.callCount(), 3);

  const telegram = { code: exchange.code, codeVerifier: exchange.codeVerifier, clientId: exchange.clientId,
    clientSecret: exchange.clientSecret, redirectUri: 'https://hearthpulse.net/api/auth/telegram/callback', nonce: 'a'.repeat(32) };
  const claims = { sub: 'oidc-user', id: '12345678901234567890', name: 'Test', preferred_username: 'player', picture: '' };
  let discoveryCalls = 0;
  const legacy = {
    async discovery() {
      discoveryCalls++;
      return { token_endpoint: 'https://telegram.test/token' };
    },
    async post(url: string, init: RequestInit) {
      assert.equal(url, 'https://telegram.test/token');
      assert.equal(init.method, 'POST');
      assert.equal((init.body as URLSearchParams).get('code_verifier'), telegram.codeVerifier);
      assert.equal((init.body as URLSearchParams).get('redirect_uri'), telegram.redirectUri);
      return { id_token: 'fixture' };
    },
    async verify(token: string, nonce: string) {
      assert.equal(token, 'fixture');
      assert.equal(nonce, telegram.nonce);
      return claims;
    },
  };
  assert.equal(await fetchTelegramProfile({ ...telegram, redirectUri: exchange.redirectUri }, legacy), null);
  assert.equal(await fetchTelegramProfile({ ...telegram, nonce: '' }, legacy), null);
  assert.equal(transport.mock.callCount(), 3);
  for (const id of [claims.id, '']) {
    reply = response => response.end(JSON.stringify({ ...claims, id }));
    assert.deepEqual(await fetchTelegramProfile(telegram, legacy), { ...claims, id });
    assert.deepEqual(received.pop(), { ...telegram, provider: 'telegram' });
  }
  for (const invalid of [{ id: 123 }, { id: '01' }, { sub: '' }, { sub: ' x' }, { sub: 'x\ny' }, { id_token: 'unexpected' }]) {
    const before = transport.mock.callCount();
    reply = response => response.end(JSON.stringify({ ...claims, ...invalid }));
    assert.equal(await fetchTelegramProfile(telegram, legacy), null);
    assert.equal(transport.mock.callCount(), before + 1);
  }

  assert.equal(discoveryCalls, 0, 'broker failures must not replay via discovery');
  process.env.HEARTHPULSE_GO_SOCIAL = '0';
  const beforeLegacy = transport.mock.callCount();
  assert.deepEqual(await fetchTelegramProfile(telegram, legacy), claims);
  assert.equal(discoveryCalls, 1);
  assert.equal(transport.mock.callCount(), beforeLegacy);
  process.env.HEARTHPULSE_GO_SOCIAL = '1';

  const valid = '{"sub":"g"}'.padEnd(65_536);
  reply = response => response.end(valid);
  assert.equal((await fetchSocialProfile({ ...exchange, fetchImpl }))?.subject, 'g');
  for (const failure of [
    response => response.writeHead(101, { connection: 'Upgrade', upgrade: 'other' }).end(),
    response => response.writeHead(307, { location: '/v1/exchange' }).end(valid),
    response => response.writeHead(201).end(valid),
    response => response.end('{'),
    response => response.end('{"id":"wrong-provider"}'),
    response => response.end('{"sub":" "}'),
    response => response.end('{"sub":123}'),
    response => response.end('{"sub":"g","name":{}}'),
    response => response.end('{"sub":"g","access_token":"unexpected"}'),
    response => response.end(JSON.stringify({ sub: 'g'.repeat(257) })),
    response => response.end(JSON.stringify({ sub: 'g\n1' })),
    response => response.end(Buffer.concat([Buffer.from('{"sub":"'), Buffer.from([255]), Buffer.from('"}')])),
    response => { response.write(valid); response.end(' '); },
    response => { response.writeHead(200, { 'content-length': 100 }); response.end('{"sub":"g"}'); },
  ] satisfies Array<typeof reply>) {
    reply = failure;
    const before = transport.mock.callCount();
    const result = await Promise.race([
      fetchSocialProfile({ ...exchange, fetchImpl }),
      new Promise(resolve => setTimeout(resolve, 2_000, 'exchange stalled').unref()),
    ]);
    assert.equal(result, null);
    assert.equal(transport.mock.callCount(), before + 1);
  }

  reply = response => response.destroy();
  assert.equal(await fetchSocialProfile({ ...exchange, fetchImpl }), null);

  const deadline = new AbortController();
  const timer = mock.method(AbortSignal, 'timeout', () => deadline.signal);
  reply = response => { response.write('{"sub":'); setImmediate(() => deadline.abort()); };
  assert.equal(await fetchSocialProfile({ ...exchange, fetchImpl }), null);
  assert.deepEqual(timer.mock.calls.map(call => call.arguments), [[15_000]]);
  assert.equal(directCalls, 0);
} finally {
  delete process.env.HEARTHPULSE_GO_SOCIAL;
  mock.restoreAll();
  service.closeAllConnections();
  await new Promise<void>(resolve => service.close(() => resolve()));
  await rmdir(directory);
}
console.log('social OAuth contracts passed');
