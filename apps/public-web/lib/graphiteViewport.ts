import type { Viewport } from 'next';

/**
 * The browser's own bars on the dark pages (docs/specs/graphite-shell.md): `--g-bg` of
 * src/app/shell/graphite-shell.css. A `<meta>` cannot read tokens. Every other page keeps
 * the red of the root layout.
 */
export const GRAPHITE_VIEWPORT: Viewport = { themeColor: '#0d0f12', colorScheme: 'dark' };
