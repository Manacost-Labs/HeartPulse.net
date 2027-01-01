import assert from 'node:assert/strict';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { mock } from 'node:test';
import { createSubscriptionEmailConfirmation, createSubscriptionRouter } from '../server/subscriptionRoutes.js';

let fail = false;
const forceCalls: boolean[] = [];
const fallback = (message: string) => ({
  hasAccess: false, source: 'none', checkedAt: null, stale: true, message,
  entitlements: { contests: false }, boosty: {}, telegram: {},
});
const app = express();
app.use('/api', createSubscriptionRouter({
  userAuth: request => request.headers['x-test-user'] === '1' ? { id: 'user-1' } : null,
  refreshSubscription: async (_user, force) => {
    forceCalls.push(force);
    if (fail) throw new Error('secret upstream response and token');
    return {
      hasAccess: true, source: 'boosty', checkedAt: '2026-07-13T04:00:00.000Z', stale: false,
      message: 'Подписка активна', entitlements: { contests: true }, boosty: {}, telegram: {},
    };
  },
  unavailableStatus: fallback,
  setPrivateNoStore: response => response.set('Cache-Control', 'private, no-store'),
}));

let confirmed = 0;
let attempted = 0;
// Match the site's middleware order with a smaller, isolated test budget.
const verificationLimiter = rateLimit({ windowMs: 60_000, max: 4, standardHeaders: true, legacyHeaders: false });
app.post('/api/subscription/email/confirm', verificationLimiter, createSubscriptionEmailConfirmation({
  confirm(request, response) {
    response.set('Cache-Control', 'private, no-store');
    if (!request.headers['x-test-user']) return void response.sendStatus(401);
    if (request.query.storage === 'failed') throw new Error('test storage failure');
    confirmed++;
    return { id: 'user-1', privateField: 'private' };
  },
  serialize: user => ({ id: user.id }),
  refreshSubscription: async (user, force) => {
    attempted++;
    assert.equal(user.id, 'user-1');
    assert.equal(force, true);
    if (fail) throw new Error('Patreon authorization changed');
    return { ...fallback('ok'), stale: false, hasAccess: true };
  },
  unavailableStatus: fallback,
}));
app.use(((error, _request, response, _next) => {
  response.sendStatus(error.message === 'test storage failure' ? 503 : 500);
}) satisfies express.ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
const address = server.address();
assert.ok(address && typeof address === 'object');
const api = (path: string, method = 'GET', authenticated = true) => fetch(`http://127.0.0.1:${address.port}/api${path}`, {
  method,
  headers: authenticated ? { 'X-Test-User': '1' } : {},
});

try {
  for (const [path, method] of [['/subscription/status', 'GET'], ['/subscription/refresh', 'POST']]) {
    const denied = await api(path, method, false);
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('cache-control'), 'private, no-store');
  }

  const status = await api('/subscription/status');
  assert.equal(status.status, 200);
  assert.equal(status.headers.get('cache-control'), 'private, no-store');
  assert.equal((await status.json() as any).hasAccess, true);
  const refresh = await api('/subscription/refresh', 'POST');
  assert.equal(refresh.status, 200);
  assert.deepEqual(forceCalls, [false, true]);

  const confirm = (authenticated = true) => api('/subscription/email/confirm', 'POST', authenticated);
  assert.equal((await confirm(false)).status, 401);
  assert.equal((await api('/subscription/email/confirm?storage=failed', 'POST')).status, 503);
  assert.equal(confirmed, 0);
  assert.equal(attempted, 0);
  const updated = await confirm();
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).subscription.hasAccess, true);
  fail = true;
  const linked = await confirm();
  assert.equal(linked.status, 200);
  assert.equal(linked.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await linked.json(), {
    success: true, user: { id: 'user-1' },
    subscription: fallback('Не удалось проверить подписку. Попробуйте ещё раз.'),
  });
  // A throttled request must not consume another proof or start another subscription check.
  assert.equal((await confirm()).status, 429);
  assert.equal(confirmed, 2);
  assert.equal(attempted, 2);
  const unavailable = await api('/subscription/status');
  assert.equal(unavailable.status, 503);
  const unavailablePayload = await unavailable.json() as any;
  assert.deepEqual(unavailablePayload, fallback('Не удалось проверить подписку. Попробуйте ещё раз.'));
  assert.equal(JSON.stringify(unavailablePayload).includes('secret upstream'), false);
} finally {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

// Even a successful confirmation can outlive the browser deadline if two provider calls stall.
const responses: unknown[] = [];
let rejectRefresh!: (error: Error) => void;
const slow = new Promise<ReturnType<typeof fallback>>((_, reject) => { rejectRefresh = reject; });
const handler = createSubscriptionEmailConfirmation({
  confirm: () => ({ id: 'verified' }),
  serialize: user => user,
  refreshSubscription: () => slow,
  unavailableStatus: fallback,
});
mock.timers.enable({ apis: ['setTimeout'] });
try {
  const response = { json: (body: unknown) => responses.push(body) } as unknown as express.Response;
  handler({} as express.Request, response, assert.fail);
  mock.timers.tick(5_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(responses, [{
    success: true, user: { id: 'verified' },
    subscription: fallback('Не удалось проверить подписку. Попробуйте ещё раз.'),
  }]);
  rejectRefresh(new Error('late provider failure'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(responses.length, 1);
} finally {
  mock.timers.reset();
}
console.log('subscription router contract tests passed');
