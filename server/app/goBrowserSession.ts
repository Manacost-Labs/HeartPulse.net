import { adminAccountId } from '../adminAccountId.js';
import { boostyEvidence } from './goBoosty.js';
import http from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { startBlockDelivery } from './goAccountControl.js';
import { patreonBridge } from './goPatreon.js';
import type { MailingContactSyncDependencies } from '../mailingContactSync.js';
import { provisionGoProfile } from './goProfile.js';
import type { Request, RequestHandler } from 'express';

interface Match {
  token: string;
  sub: string;
  authenticatedAt: number;
  expiresAt: number;
}

type Telegram = { telegramId: string | undefined; telegramOidcLinked: boolean; telegramUsername: undefined };

function attachTelegram<T extends object>(user: T, owner: Telegram): Omit<T, keyof Telegram> & Telegram {
  return { ...user, telegramId: owner.telegramId, telegramUsername: undefined, telegramOidcLinked: owner.telegramOidcLinked };
}

async function boostyAddress(key: string, socketPath: string, accountId: string): Promise<string> {
  const value = await call(key, socketPath, '/internal/v1/account-control/boosty', { accountId });
  if (!value || value.accountId !== accountId || Object.keys(value).length !== 2 ||
      typeof value.boostyEmail !== 'string' || value.boostyEmail.length > 254 ||
      (value.boostyEmail && (!/^[!-~]+@[a-z0-9.-]+$/.test(value.boostyEmail) || value.boostyEmail.endsWith('.local')))) {
    throw new Error('Invalid subscription contact');
  }
  return value.boostyEmail;
}

// Only the numeric bot/widget binding may be used to check VIP membership.
async function telegramOwner(key: string, socketPath: string, accountId: string): Promise<Telegram> {
  const value = await call(key, socketPath, '/internal/v1/account-control/telegram', { accountId });
  if (!value || value.accountId !== accountId || Object.keys(value).length !== 3 ||
    typeof value.oidcLinked !== 'boolean' || typeof value.telegramId !== 'string' ||
    (value.telegramId !== '' && !/^[1-9][0-9]{0,19}$/.test(value.telegramId))) {
    throw new Error('Invalid Telegram ownership');
  }
  return { telegramId: value.telegramId || undefined, telegramOidcLinked: value.oidcLinked, telegramUsername: undefined };
}

// Browser cookies only. Never copy a tracker bearer token, a body parameter
// or client-supplied forwarding headers into the private application call.
function candidates(header: string, primary: string, legacy: string) {
  const values = new Map<string, string[]>();
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    const name = key.trim();
    if (name !== primary && name !== legacy) continue;
    const tokens = values.get(name) ?? [];
    tokens.push(key === name ? rest.join('=') : '');
    values.set(name, tokens);
  }
  const current = values.get(primary);
  const tokens = current ?? values.get(legacy) ?? [];
  if ((current && current.length !== 1) || tokens.length > 8) return [];
  return [...new Set(tokens.filter(token => /^[A-Za-z0-9_-]{1,512}$/.test(token)))];
}

const telegramLink = '/internal/v1/account-control/telegram-link';
const telegramLookup = '/internal/v1/account-control/telegram-owner';
const deniedStatus: Record<string, number> = { [telegramLink]: 409, [telegramLookup]: 404 };

async function call(key: string, socketPath: string, path: string, payload: object, timeout = 1500) {
  const response = await new Promise<http.IncomingMessage>((accept, reject) => {
    const req = http.request({
      socketPath, path, method: 'POST', agent: false,
      signal: AbortSignal.timeout(timeout),
      headers: {
        Host: 'hearthpulse.net', 'X-Identity-Client-IP': '127.0.0.1',
        'Content-Type': 'application/json', Authorization: 'Bearer ' + key,
      },
    }, accept);
    req.once('error', reject);
    req.once('close', reject);
    req.end(JSON.stringify(payload));
  });
  if (response.statusCode === (deniedStatus[path] ?? 401)) {
    response.destroy();
    return null;
  }
  if (response.statusCode !== 200 || response.headers['content-type'] !== 'application/json') {
    response.destroy();
    throw new Error('Identity service unavailable');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const part of response) {
    size += part.length;
    if (size > 2048) throw new Error('Unexpected session response');
    chunks.push(part);
  }
  const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid identity response');
  return result;
}

function lookup(tokens: string[], key: string, socketPath: string, profile = false) {
  return call(key, socketPath, profile ? '/internal/v1/browser-session/profile' : '/internal/v1/browser-session', { tokens });
}

async function resolve(tokens: string[], key: string, socketPath: string): Promise<Match | null> {
  return parseSession(tokens, await lookup(tokens, key, socketPath));
}

function parseSession(tokens: string[], body: Awaited<ReturnType<typeof lookup>>): Match | null {
  if (body === null) return null;
  const { sub, index, expiresAt, authenticatedAt } = body;
  if (Object.keys(body).length !== 4 || typeof sub !== 'string' || !sub || Buffer.byteLength(sub) > 255
      || /[:\x00]/.test(sub) || !Number.isInteger(index) || !tokens[index]
      || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()
      || !Number.isSafeInteger(authenticatedAt) || authenticatedAt <= 0 || authenticatedAt >= expiresAt) {
    throw new Error('Invalid session response');
  }
  return { token: tokens[index], sub, expiresAt, authenticatedAt };
}

// Reject accidental delivery to the legacy issuer during the switch. Reader
// permissions and entitlements still belong to the application.
function belongsToIdentity(path: string) {
  // Legacy Boosty confirmation rewrites the primary email and all SQLite sessions.
  if (/^\/api\/subscription\/email\/(?:request|confirm)\/?$/i.test(path)) return true;
  if (/^\/identity(?:\/|$)/i.test(path)) return !/^\/identity\/reader-(?:permissions|entitlements)\/?$/.test(path);
  if (/^\/api\/auth\/(?:cover|mail|kolodahs|manacost)\/(?:start|authorize|callback)\/?$/.test(path)) return false;
  if (/^\/api\/auth\/patreon\/(?:start|link-start|callback)$/.test(path)) return false;
  if (/^\/api\/auth(?:\/|$)/i.test(path)) return !/^\/api\/auth\/(?:me|profile)\/?$/.test(path);
  return /^\/api\/account\/(?:sessions|linked-providers)(?:\/|$)/i.test(path);
}

/** Optional server-side resolver. No application profile or permission is accepted from the socket. */
export function goBrowserSessions(env: NodeJS.ProcessEnv, socketPath = '/run/hp-identity-browser.sock') {
  const flag = env.HEARTHPULSE_GO_SESSIONS;
  if (flag === undefined || flag === '0') return null;
  const key = env.IDENTITY_APP_KEY;
  if (flag !== '1' || !key || key.length !== 43 || Buffer.from(key, 'base64url').toString('base64url') !== key
      || Buffer.from(key, 'base64url').equals(Buffer.alloc(32))) {
    throw new Error('Invalid browser session configuration');
  }
  const sessions = new WeakMap<Request, Match & Telegram>();
  return {
    async checkBoosty(accountId: string, address: string) {
      const raw = await call(key, socketPath, '/internal/v1/boosty/check', { accountId }, 13_000);
      return boostyEvidence(raw, accountId, address);
    },
    boostyAddress: (id: string) => boostyAddress(key, socketPath, id),
    async linkTelegram(telegramId: string, code: string): Promise<string | null> {
      const result = await call(key, socketPath, telegramLink, { telegramId, code });
      if (result === null) return null;
      if (Object.keys(result).length !== 2 || result.telegramId !== telegramId || !adminAccountId(result.accountId)) {
        throw new Error('Invalid Telegram link result');
      }
      return result.accountId;
    },
    async telegramAccount(telegramId: string): Promise<string | null> {
      if (!/^[1-9][0-9]{0,19}$/.test(telegramId)) return null;
      const owner = await call(key, socketPath, telegramLookup, { telegramId });
      if (!owner) return null;
      if (Object.keys(owner).length !== 3 || owner.telegramId !== telegramId ||
          !adminAccountId(owner.accountId) || typeof owner.oidcLinked !== 'boolean') {
        throw new Error('Invalid Telegram account');
      }
      return owner.accountId;
    },
    async withTelegram<T extends { id: string }>(user: T) {
      return attachTelegram(user, await telegramOwner(key, socketPath, user.id));
    },
    startBlockDelivery: (db: DatabaseSync) => startBlockDelivery(db,
      command => call(key, socketPath, '/internal/v1/account-control/block', command)),
    patreon: patreonBridge((path, payload) => call(key, socketPath, path, payload)),
    middleware(primary: string, legacy: string, projection?: { db: () => DatabaseSync; mailing: MailingContactSyncDependencies }): RequestHandler {
      if (primary === legacy || !primary.startsWith('__Host-')) throw new Error('HTTPS required');
      return async (req, res, next) => {
        sessions.delete(req);
        // The bot authenticates before JSON parsing. Never attach a browser session to this update.
        if (req.method === 'POST' && req.path === '/api/auth/telegram/bot/webhook' && req.originalUrl === req.path) {
          return next();
        }
        if (belongsToIdentity(req.path)) {
          res.set('Cache-Control', 'private, no-store').status(503).json({ error: 'Сервис входа недоступен' });
          return;
        }
        const tokens = candidates(req.headers.cookie ?? '', primary, legacy);
        if (tokens.length) {
          try {
            const match = await resolve(tokens, key, socketPath);
            if (match) {
              if (projection) {
                await provisionGoProfile(projection.db(), match.sub,
                  () => lookup([match.token], key, socketPath, true), projection.mailing);
              }
              const owner = await telegramOwner(key, socketPath, match.sub);
              sessions.set(req, { ...match, ...owner });
            }
          } catch {
            res.set('Cache-Control', 'private, no-store').status(503).json({ error: 'Не удалось проверить сессию' });
            return;
          }
        }
        next();
      };
    },
    project<T extends { id: string; blockedAt?: unknown }>(
      req: Request, lookup: (id: string) => T | null, viewer: (req: Request, token: string) => string | null,
    ) {
      const session = sessions.get(req);
      if (!session || session.expiresAt <= Date.now()) return null;
      const user = lookup(session.sub);
      if (!user || user.id !== session.sub || user.blockedAt) return null;
      const projected = {
        user: attachTelegram(user, session),
        viewerSession: viewer(req, session.token),
        expiresAt: () => session.expiresAt,
        async touch() {
          const tokens = [session.token];
          const response = await call(key, socketPath, '/internal/v1/browser-session/touch', { tokens, sub: session.sub });
          const next = parseSession(tokens, response);
          const current = lookup(session.sub);
          if (!next || next.sub !== session.sub || next.authenticatedAt !== session.authenticatedAt
              || next.expiresAt < session.expiresAt || sessions.get(req) !== session
              || !current || current.id !== session.sub || current.blockedAt) {
            throw new Error('Session no longer available');
          }
          projected.user = attachTelegram(current, session);
          session.expiresAt = next.expiresAt;
        },
      };
      return projected;
    },
    read(req: Request) {
      const match = sessions.get(req);
      return match && match.expiresAt > Date.now() ? match : null;
    },
  };
}
