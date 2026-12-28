import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const styles = readFileSync(
  new URL('../src/modules/identity/ui/LoginCardSkeleton.css', import.meta.url),
  'utf8',
);

const stage = styles.match(/\.login-page,\s*\.login-card-skeleton\s*\{(?<rules>[^}]*)\}/)?.groups?.rules ?? '';

// The page and its loading state share one stage: a tall one, dark before the art arrives.
assert.match(stage, /min-height:\s*min\(820px, 100svh - 140px\)/);
assert.match(stage, /background:[^;]*var\(--g-bg\);/);
assert.doesNotMatch(styles, /parchment/);

console.log('login page background fallback contract passed');
