import { SubscriptionRefreshSuperseded } from './app/goSubscriptions.js';
import { validPatreonSubject, type PatreonBridge } from './app/goPatreon.js';
import { randomBytes } from 'node:crypto';
import type { Express, Request, RequestHandler, Response } from 'express';
import { decodeSignedStateCookie, encodeSignedStateCookie, safeAuthReturnTo } from './authRedirect.js';
import {
  createPatreonAuthorizationUrl,
  exchangePatreonAuthorizationCode,
  type PatreonAuthorization,
  type PatreonClient,
} from './patreonOAuth.js';

const STATE_TTL_MS = 10 * 60 * 1_000;
const GO_COOKIE = '__Host-hp_patreon';
const COOKIE_NAME = 'manacost_patreon_link';

type LinkState = {
  state: string;
  userId: string;
  returnTo: string;
  expiresAt: number;
};

type PatreonLinkUser = { id: string; blockedAt?: string };

export type PatreonOAuthRouteDependencies<User extends PatreonLinkUser> = {
  identity?: {
    read: (request: Request) => { sub: string; token: string } | null;
    patreon: PatreonBridge;
    find: (id: string) => User | null;
  };
  appUrl: string;
  client: PatreonClient | null;
  cookieValue: (request: Request, name: string) => string;
  cookieSecure: (request: Request) => boolean;
  cookieDomain: (request: Request) => string;
  setPrivateNoStore: (response: Response) => void;
  userAuth: (request: Request) => User | null;
  setAuthCookie: (request: Request, response: Response, token: string) => void;
  provisionUser: (authorization: PatreonAuthorization) => { user: User; token: string } | null;
  saveAuthorization: (user: User, authorization: PatreonAuthorization) => void;
  refreshSubscription: (user: User, force: boolean) => Promise<unknown>;
  exchangeAuthorization?: (input: {
    client: PatreonClient;
    code: string;
    redirectUri: string;
  }) => Promise<PatreonAuthorization | null>;
};

// A concurrent refresh can take over billing after the authorization has already been saved.
async function refreshAfterAuthorization<User extends PatreonLinkUser>(
  dependencies: PatreonOAuthRouteDependencies<User>, user: User,
) {
  try {
    await dependencies.refreshSubscription(user, true);
  } catch (error) {
    if (!(error instanceof SubscriptionRefreshSuperseded)) throw error;
  }
}

function callbackUrl<User extends PatreonLinkUser>(dependencies: PatreonOAuthRouteDependencies<User>): string {
  return `${dependencies.appUrl}/api/auth/patreon/callback`;
}

function readState<User extends PatreonLinkUser>(
  dependencies: PatreonOAuthRouteDependencies<User>,
  request: Request,
): LinkState | null {
  if (!dependencies.client) return null;
  if (dependencies.identity && (request.headers.cookie ?? '').split(';')
    .filter(part => part.trim().split('=')[0] === GO_COOKIE).length !== 1) return null;
  const raw = dependencies.cookieValue(request, dependencies.identity ? GO_COOKIE : COOKIE_NAME);
  if (!raw) return null;
  const decoded = decodeSignedStateCookie(raw, dependencies.client.clientSecret);
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return null;
  const value = decoded as Partial<LinkState>;
  if (typeof value.state !== 'string' || typeof value.userId !== 'string' || !Number.isSafeInteger(value.expiresAt) || Number(value.expiresAt) <= Date.now()) return null;
  return {
    state: value.state,
    userId: value.userId,
    returnTo: safeAuthReturnTo(value.returnTo, '/?login&patreon=linked'),
    expiresAt: Number(value.expiresAt),
  };
}

function writeState<User extends PatreonLinkUser>(
  dependencies: PatreonOAuthRouteDependencies<User>,
  request: Request,
  response: Response,
  state: LinkState | null,
): void {
  const attributes = [
    dependencies.identity ? 'Path=/' : 'Path=/api/auth/patreon',
    state ? `Max-Age=${Math.ceil(STATE_TTL_MS / 1_000)}` : 'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
    dependencies.cookieSecure(request) ? 'Secure' : '',
    dependencies.identity ? '' : dependencies.cookieDomain(request),
  ].filter(Boolean).join('; ');
  const value = state && dependencies.client
    ? encodeURIComponent(encodeSignedStateCookie(state, dependencies.client.clientSecret))
    : '';
  response.append('Set-Cookie', `${dependencies.identity ? GO_COOKIE : COOKIE_NAME}=${value}; ${attributes}`);
}

// Express 4 does not forward rejected promises from route handlers.
function forwardErrors(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next) => { void handler(req, res).catch(next); };
}

function errorRedirect(response: Response): void {
  response.redirect('/?login&patreon=error');
}

/**
 * A signed-in user explicitly links Patreon to the existing account. Without
 * a current session this is a normal Patreon sign-in that provisions or reuses
 * the account bound to that Patreon identity.
 */
export function registerPatreonOAuthRoutes<User extends PatreonLinkUser>(
  app: Express,
  dependencies: PatreonOAuthRouteDependencies<User>,
): void {
  const { identity } = dependencies;
  const canonical = (req: Request) => dependencies.appUrl === 'https://hearthpulse.net'
    && req.headers.host === 'hearthpulse.net' && dependencies.cookieSecure(req);
  const start = forwardErrors(async (request, response) => {
    dependencies.setPrivateNoStore(response);
    const user = dependencies.userAuth(request);
    if (!dependencies.client || user?.blockedAt) return errorRedirect(response);
    if (request.query.readerLogin === '1' && user) return response.redirect('/?login');
    let nonce: string;
    if (identity) {
      const session = identity.read(request);
      const link = request.method === 'POST';
      if (!canonical(request) || Boolean(session) !== link || Boolean(user) !== link
          || (link && (session?.sub !== user?.id || request.headers.origin !== dependencies.appUrl
            || (request.headers['sec-fetch-site'] && request.headers['sec-fetch-site'] !== 'same-origin')))) {
        return errorRedirect(response);
      }
      try {
        nonce = await identity.patreon.begin(session?.token ?? '');
      } catch {
        return errorRedirect(response);
      }
    } else {
      nonce = randomBytes(24).toString('base64url');
    }
    const state: LinkState = {
      state: nonce,
      userId: user?.id || '',
      returnTo: identity ? '/?login&patreon=linked' : safeAuthReturnTo(request.query.returnTo, '/?login&patreon=linked'),
      expiresAt: Date.now() + STATE_TTL_MS,
    };
    writeState(dependencies, request, response, state);
    response.redirect(createPatreonAuthorizationUrl({
      clientId: dependencies.client.clientId,
      redirectUri: callbackUrl(dependencies),
      state: state.state,
    }));
  });
  app.get('/api/auth/patreon/start', start);
  if (identity) app.post('/api/auth/patreon/link-start', start);

  app.get('/api/auth/patreon/callback', forwardErrors(async (request, response) => {
    dependencies.setPrivateNoStore(response);
    const state = readState(dependencies, request);
    writeState(dependencies, request, response, null);
    const sessionUser = dependencies.userAuth(request);
    if (!dependencies.client || !state || sessionUser?.blockedAt || (state.userId && (!sessionUser || sessionUser.id !== state.userId)) || state.state !== String(request.query.state || '')) {
      return errorRedirect(response);
    }
    const current = identity?.read(request);
    if (identity && (!canonical(request) || state.state !== request.query.state || request.query.error !== undefined
        || (current?.sub ?? '') !== state.userId || (sessionUser?.id ?? '') !== state.userId)) return errorRedirect(response);
    const code = typeof request.query.code === 'string' ? request.query.code : '';
    if (!code) return errorRedirect(response);
    try {
      const authorization = await (dependencies.exchangeAuthorization ?? exchangePatreonAuthorizationCode)({
        client: dependencies.client,
        code,
        redirectUri: callbackUrl(dependencies),
      });
      if (!authorization) return errorRedirect(response);
      if (identity) {
        const subject = (authorization.identity as { data?: { id?: unknown } } | null)?.data?.id;
        if (!validPatreonSubject(subject)) return errorRedirect(response);
        const result = await identity.patreon.finish(state.state, current?.token ?? '', subject);
        const owner = identity.find(result.accountId);
        if (!owner || owner.blockedAt || owner.id !== result.accountId
            || (state.userId && owner.id !== state.userId) || Boolean(result.sessionToken) === Boolean(state.userId)) {
          return errorRedirect(response);
        }
        dependencies.saveAuthorization(owner, authorization);
        await refreshAfterAuthorization(dependencies, owner);
        if (result.sessionToken) dependencies.setAuthCookie(request, response, result.sessionToken);
        return response.redirect('/?login&patreon=linked');
      }
      const login = state.userId ? null : dependencies.provisionUser(authorization);
      const user = state.userId ? sessionUser : login?.user;
      if (!user) return errorRedirect(response);
      dependencies.saveAuthorization(user, authorization);
      await refreshAfterAuthorization(dependencies, user);
      if (login) dependencies.setAuthCookie(request, response, login.token);
      return response.redirect(state.returnTo);
    } catch {
      return errorRedirect(response);
    }
  }));
}
