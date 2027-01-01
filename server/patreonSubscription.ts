import type { DatabaseSync } from 'node:sqlite';
import {
  fetchPatreonIdentity,
  parsePatreonMembership,
  patreonIdentityUserId,
  refreshPatreonAuthorization,
  type PatreonAuthorization,
  type PatreonClient,
} from './patreonOAuth.js';

type User = { id: string };
type Cipher = { encrypt(value: string): string; decrypt(value: string): string | null };
type Connection = { user_id: string; patreon_user_id: string; access_token_ciphertext: string; refresh_token_ciphertext: string; token_expires_at: number };

function sameAuthorization(a: Connection | undefined, b: Connection | undefined) {
  return a?.patreon_user_id === b?.patreon_user_id &&
    a?.access_token_ciphertext === b?.access_token_ciphertext &&
    a?.refresh_token_ciphertext === b?.refresh_token_ciphertext;
}

export function createPatreonSubscriptionService(input: {
  database: () => DatabaseSync;
  client: PatreonClient | null;
  campaignId: string;
  fullAccessTierIds: readonly string[];
  cipher: Cipher | null;
  allEntitlements: () => Record<string, boolean>;
  emptyEntitlements: () => Record<string, boolean>;
}) {
  // Overlapping checks must share the same rotating credential and the resulting snapshot.
  const rotations = new Map<string, { expected: Connection; pending: Promise<Record<string, unknown>> }>();
  const connectionFor = (userId: string) => input.database().prepare(`SELECT user_id, patreon_user_id, access_token_ciphertext, refresh_token_ciphertext, token_expires_at FROM patreon_connections WHERE user_id = ? LIMIT 1`).get(userId) as Connection | undefined;
  const subjectFor = (userId: string): string | null => {
    const row = input.database().prepare('SELECT patreon_user_id FROM patreon_connections WHERE user_id = ?').get(userId);
    if (!row) return null;
    if (typeof row.patreon_user_id !== 'string' || !row.patreon_user_id) throw new Error('Invalid Patreon connection');
    return row.patreon_user_id;
  };
  const saveTokens = (connection: Connection, token: PatreonAuthorization['token']) => {
    if (!input.cipher) return false;
    const access = input.cipher.encrypt(token.accessToken);
    const refresh = input.cipher.encrypt(token.refreshToken);
    const result = input.database().prepare(`UPDATE patreon_connections SET access_token_ciphertext = ?,
      refresh_token_ciphertext = ?, token_expires_at = ?, updated_at = ?
      WHERE user_id = ? AND patreon_user_id = ? AND refresh_token_ciphertext = ? AND access_token_ciphertext = ?`).run(
      access, refresh, token.expiresAt, new Date().toISOString(),
      connection.user_id, connection.patreon_user_id, connection.refresh_token_ciphertext, connection.access_token_ciphertext,
    );
    if (result.changes !== 1) return false;
    connection.access_token_ciphertext = access;
    connection.refresh_token_ciphertext = refresh;
    return true;
  };
  const unavailable = () => ({ configured: true, connected: true, checked: false, stale: true, providerUnavailable: true,
    hasAccess: false, entitlements: input.emptyEntitlements(), message: 'Patreon временно недоступен. Доступ будет проверен при следующем обновлении.' });
  return {
    subjectFor,
    saveAuthorization(user: User, authorization: PatreonAuthorization) {
      if (!input.cipher) throw new Error('Patreon OAuth is not configured');
      const patreonUserId = patreonIdentityUserId(authorization.identity);
      if (!patreonUserId) throw new Error('Patreon did not return a stable account identifier');
      const database = input.database();
      const existing = database.prepare('SELECT user_id FROM patreon_connections WHERE patreon_user_id = ? LIMIT 1').get(patreonUserId) as { user_id: string } | undefined;
      if (existing && existing.user_id !== user.id) throw new Error('Patreon account already linked');
      const now = new Date().toISOString();
      database.prepare(`INSERT INTO patreon_connections (user_id, patreon_user_id, access_token_ciphertext, refresh_token_ciphertext, token_expires_at, connected_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET patreon_user_id = excluded.patreon_user_id, access_token_ciphertext = excluded.access_token_ciphertext, refresh_token_ciphertext = excluded.refresh_token_ciphertext, token_expires_at = excluded.token_expires_at, updated_at = excluded.updated_at`).run(user.id, patreonUserId, input.cipher.encrypt(authorization.token.accessToken), input.cipher.encrypt(authorization.token.refreshToken), authorization.token.expiresAt, now, now);
    },
    /** Resolve at the write boundary, after other providers and ownership checks finish. */
    async checkSubscription(user: User) {
      const { expected, pending } = startCheck(user);
      const detail = await pending;
      return () => {
        if (!sameAuthorization(connectionFor(user.id), expected)) {
          throw new Error('Patreon authorization changed');
        }
        return detail;
      };
    },
  };

  function startCheck(user: User) {
    const expected = connectionFor(user.id);
    const existing = rotations.get(user.id);
    if (existing && sameAuthorization(expected, existing.expected)) return existing;
    const pending = check(user, expected);
    if (!expected || expected.token_expires_at > Date.now()) return { expected, pending };
    const rotation = { expected, pending };
    rotations.set(user.id, rotation);
    const clear = () => {
      if (rotations.get(user.id) === rotation) rotations.delete(user.id);
    };
    void pending.then(clear, clear);
    return rotation;
  }

  async function check(user: User, connection: Connection | undefined): Promise<Record<string, unknown>> {
    if (!input.client || !input.cipher) {
      const connected = Boolean(connection);
      return {
        configured: false, connected, checked: false, hasAccess: false, stale: connected,
        entitlements: input.emptyEntitlements(),
        message: connected ? 'Проверка привязанной подписки Patreon временно недоступна.' : 'Patreon пока не настроен.',
      };
    }
    if (!connection) return { configured: true, connected: false, checked: false, hasAccess: false, entitlements: input.emptyEntitlements(), message: 'Привяжите Patreon, чтобы проверить уровень подписки.' };
    try {
      let accessToken = input.cipher.decrypt(connection.access_token_ciphertext);
      const refreshToken = input.cipher.decrypt(connection.refresh_token_ciphertext);
      if (!accessToken || !refreshToken) throw new Error('saved token cannot be decrypted');
      if (connection.token_expires_at <= Date.now()) {
        const refreshed = await refreshPatreonAuthorization({ client: input.client, refreshToken });
        if (!refreshed) throw new Error('token refresh failed');
        if (!saveTokens(connection, refreshed)) return unavailable();
        accessToken = refreshed.accessToken;
      }
      const identity = await fetchPatreonIdentity(accessToken);
      if (!identity || patreonIdentityUserId(identity) !== connection.patreon_user_id) throw new Error('Patreon identity request failed');
      const membership = parsePatreonMembership(identity, { campaignId: input.campaignId, fullAccessTierIds: input.fullAccessTierIds });
      const hasAccess = Boolean(membership?.eligible);
      return { configured: true, connected: true, checked: true, hasAccess, tierTitles: membership?.tierTitles ?? [], highestTierAmountCents: membership?.highestTierAmountCents ?? 0, entitlements: hasAccess ? input.allEntitlements() : input.emptyEntitlements(), message: hasAccess ? 'Patreon-подписка уровня «Алмаз» или выше подтверждена.' : 'Активный уровень Patreon «Алмаз» или выше не найден.' };
    } catch (error: unknown) {
      console.warn(`[subscription] Patreon check failed user=${user.id}:`, error instanceof Error ? error.message : error);
      return unavailable();
    }
  }
}
