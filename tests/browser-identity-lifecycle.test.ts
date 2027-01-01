import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import express from 'express';
import { registerBrowserIdentity } from '../server/app/registerBrowserIdentity.js';
import { startIdentityCleanup } from '../server/modules/browserIdentity/cleanupLifecycle.js';
import { initializeIdentityStorage } from '../server/modules/browserIdentity/schema.js';

test('disabled identity composition never opens the canonical database', () => {
  const result = registerBrowserIdentity({ app: express(), authCookieName: 'canonical',
    getDatabase: () => { throw new Error('Must not open database'); }, environment: {} });
  assert.equal(result, undefined);
});

test('cleanup lifecycle performs a bounded tick and stop cancels future ticks', context => {
  context.mock.timers.enable({ apis: ['setInterval'] });
  const db = new DatabaseSync(':memory:');
  initializeIdentityStorage(db);
  const insert = () => db.exec("INSERT INTO browser_identity_session_bindings VALUES ('expired', 'opaque', 1)");
  const lifecycle = startIdentityCleanup(db);
  try {
    insert();
    context.mock.timers.tick(60_000);
    assert.equal(db.prepare('SELECT count(*) AS n FROM browser_identity_session_bindings').get().n, 0);
    lifecycle.stop();
    insert();
    context.mock.timers.tick(120_000);
    assert.equal(db.prepare('SELECT count(*) AS n FROM browser_identity_session_bindings').get().n, 1);
  } finally { lifecycle.stop(); db.close(); context.mock.timers.reset(); }
});

test('Go owns issuance while Reader permissions remain local without signing credentials', async () => {
  const database = new DatabaseSync(':memory:');
  const app = express();
  const client = { id: 'manacost-reader-production', secret: 'a'.repeat(43),
    redirectUri: 'https://hs-manacost.ru/reader-auth/callback' };
  const environment = { BROWSER_IDENTITY_ENABLED: '1', HEARTHPULSE_GO_SESSIONS: '1',
    BROWSER_IDENTITY_ISSUER: 'https://hearthpulse.net/identity', BROWSER_IDENTITY_DEPLOYMENT: 'production',
    READER_PERMISSIONS_ENABLED: '1', BROWSER_IDENTITY_CLIENTS: JSON.stringify([client]) };
  const options = { app, authCookieName: 'canonical', getDatabase: () => database, environment };
  try {
    assert.throws(() => registerBrowserIdentity({ ...options, environment: { ...environment,
      BROWSER_IDENTITY_CLIENTS: JSON.stringify([{ ...client, redirectUri: client.redirectUri + '/' }]) } }));
    assert.equal(registerBrowserIdentity(options), undefined);
    assert.equal(database.prepare("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'browser_identity_%'").get()?.n, 0);
    database.exec("CREATE TABLE users(id TEXT, role TEXT, blocked_at TEXT); INSERT INTO users VALUES('u','admin',NULL)");
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/identity';
      assert.equal((await fetch(base + '/.well-known/openid-configuration')).status, 404);
      const permission = await fetch(base + '/reader-permissions', {
        method: 'POST', headers: { 'Content-Type': 'application/json',
          Authorization: 'Basic ' + Buffer.from(client.id + ':' + client.secret).toString('base64') },
        body: JSON.stringify({ subjects: ['u'] }),
      });
      assert.deepEqual(await permission.json(), { permissions: [{ subject: 'u', canModerateComments: true }] });
    } finally { server.close(); }
  } finally { database.close(); }
});
