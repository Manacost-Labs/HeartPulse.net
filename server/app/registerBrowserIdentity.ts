import type { Application } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createBrowserIdentityRuntime, validateIdentityClients, isExactReaderClient, startIdentityCleanup, type BrowserIdentityOptions, type StartReaderSocial } from '../modules/browserIdentity/public.js';
import { createReaderEntitlementsRouter } from '../modules/readerEntitlements/public.js';
import { assertReaderPermissionsClient, createReaderPermissionsRouter } from '../modules/readerPermissions/public.js';

/** Opt-in composition only: unset configuration must not change the existing login or public site. */
export function registerBrowserIdentity({ currentBinding, app, getDatabase, authCookieName, legacyAuthCookieName, startReaderSocial, environment = process.env }: {
  startReaderSocial?: StartReaderSocial;
  currentBinding?: (id: string) => Promise<string | null>;
  app: Application; getDatabase: () => DatabaseSync; authCookieName: string; legacyAuthCookieName?: string; environment?: NodeJS.ProcessEnv;
}) {
  if (environment.BROWSER_IDENTITY_ENABLED !== '1') return;
  try {
    const deployment = environment.BROWSER_IDENTITY_DEPLOYMENT;
    if (deployment !== 'production' && deployment !== 'staging') throw new Error('Invalid environment');
    const clients: BrowserIdentityOptions['clients'] = JSON.parse(environment.BROWSER_IDENTITY_CLIENTS ?? '[]');
    const registry = {
      issuer: environment.BROWSER_IDENTITY_ISSUER ?? '', deployment, clients,
      allowStagingClient: environment.BROWSER_IDENTITY_ALLOW_STAGING_CLIENT === '1',
    } as const;
    validateIdentityClients(registry);
    const runtime = environment.HEARTHPULSE_GO_SESSIONS === '1' ? null : createBrowserIdentityRuntime({
      ...registry, startReaderSocial, database: getDatabase(), authCookieName, legacyAuthCookieName,
      trustedProxy: environment.BROWSER_IDENTITY_TRUST_PROXY === '1',
      encryptionKey: Buffer.from(environment.BROWSER_IDENTITY_ENCRYPTION_KEY ?? '', 'base64url'),
      cookieKeys: JSON.parse(environment.BROWSER_IDENTITY_COOKIE_KEYS ?? '[]'),
      signingKeys: JSON.parse(environment.BROWSER_IDENTITY_JWKS ?? '{}'),
    });
    if (environment.READER_ENTITLEMENTS_ENABLED === '1') {
      if (!runtime && !currentBinding) throw new Error('Current subscription ownership required');
      const configuredSources = (environment.READER_ENTITLEMENTS_PAID_SOURCES ?? 'boosty,patreon').split(',').map(value => value.trim());
      if (!configuredSources.length || configuredSources.some(value => value !== 'boosty' && value !== 'patreon')) {
        throw new Error('Invalid reader entitlement source allowlist');
      }
      app.use('/identity', createReaderEntitlementsRouter({
        database: getDatabase(),
        clients,
        currentBinding: runtime ? undefined : currentBinding,
        allowedSources: configuredSources as Array<'boosty' | 'patreon'>,
      }));
    }
    if (environment.READER_PERMISSIONS_ENABLED === '1') {
      assertReaderPermissionsClient(clients);
      app.use('/identity', createReaderPermissionsRouter({
        database: getDatabase(),
        clients,
      }));
    }
    if (!runtime) return;
    app.use('/identity', runtime.router);
    // Only the validated runtime grants email access. Production accepts a staging callback solely with its bridge enabled.
    const readerOrigins = new Set(clients.filter(isExactReaderClient).map(client => new URL(client.redirectUri).origin));
    return { ...startIdentityCleanup(getDatabase()), readerOrigins, takeReaderSocial: runtime.takeReaderSocial, beginReaderEmail: runtime.beginReaderEmail };
  } catch { throw new Error('Browser identity configuration invalid; no secret values are logged'); }
}
