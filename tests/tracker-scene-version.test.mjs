import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '..');
const folder = join(root, 'public/main_assets/app/scenes');

// The pictures are served as immutable for a month. A picture replaced under the same address stayed old on
// the edges and in the browsers of returning readers.
test('the address of the landing pictures changes together with the pictures', () => {
  const digest = createHash('sha256');
  for (const name of readdirSync(folder).sort()) digest.update(name).update(readFileSync(join(folder, name)));
  const version = readFileSync(join(root, 'apps/public-web/ui/trackerScenes.ts'), 'utf8').match(/^const VERSION = '(\w+)';$/m)?.[1];
  assert.equal(version, digest.digest('hex').slice(0, 8), 'set VERSION in apps/public-web/ui/trackerScenes.ts to the expected value');
});
