import assert from 'node:assert/strict';
import test from 'node:test';
import { createTtlCache } from '../server/modules/playerGames/service/statsCaches';

const HOUR = 60 * 60_000;
const settle = () => new Promise(resolve => setImmediate(resolve));

test('an hour-old global value still answers while one refresh runs behind it', async () => {
  let now = 0;
  let loads = 0;
  const cached = createTtlCache(() => now);
  const load = async () => { loads += 1; return loads; };
  assert.equal(await cached('key', load), 1);
  now = HOUR + 1;
  assert.deepEqual(await Promise.all([cached('key', load), cached('key', load)]), [1, 1]);
  await settle();
  assert.equal(loads, 2);
  assert.equal(await cached('key', load), 2);
});

test('a failed refresh keeps the value and the next request tries again; a failed first load is forgotten', async () => {
  let now = 0;
  const cached = createTtlCache(() => now);
  const fail = async (): Promise<string> => { throw new Error('source is down'); };
  await assert.rejects(cached('key', fail));
  assert.equal(await cached('key', async () => 'old'), 'old');
  now = HOUR + 1;
  assert.equal(await cached('key', fail), 'old');
  await settle();
  assert.equal(await cached('key', async () => 'new'), 'old');
  await settle();
  assert.equal(await cached('key', fail), 'new');
});

test('a value older than a day is not shown any more', async () => {
  let now = 0;
  const cached = createTtlCache(() => now);
  assert.equal(await cached('key', async () => 'before the patch'), 'before the patch');
  now = 25 * HOUR + 1;
  assert.equal(await cached('key', async () => 'after the patch'), 'after the patch');
});
