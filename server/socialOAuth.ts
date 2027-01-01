import http from 'node:http';

export const SOCIAL_PROVIDERS = ['google', 'discord', 'yandex'] as const;
export type SocialProvider = typeof SOCIAL_PROVIDERS[number];

type SocialProviderConfig = {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
  scope: string;
  userInfoAuthorizationScheme: 'Bearer' | 'OAuth';
};

export type SocialProfile = {
  subject: string;
  name: string;
  username: string;
  email: string;
  photoUrl: string;
};

const PROVIDER_CONFIG: Record<SocialProvider, SocialProviderConfig> = {
  discord: {
    authorizationEndpoint: 'https://discord.com/oauth2/authorize',
    tokenEndpoint: 'https://discord.com/api/oauth2/token',
    userInfoEndpoint: 'https://discord.com/api/users/@me',
    scope: 'identify email',
    userInfoAuthorizationScheme: 'Bearer',
  },
  google: {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid profile email',
    userInfoAuthorizationScheme: 'Bearer',
  },
  yandex: {
    authorizationEndpoint: 'https://oauth.yandex.ru/authorize',
    tokenEndpoint: 'https://oauth.yandex.ru/token',
    userInfoEndpoint: 'https://login.yandex.ru/info?format=json',
    scope: 'login:email login:info',
    userInfoAuthorizationScheme: 'OAuth',
  },
};

export function isSocialProvider(value: string): value is SocialProvider {
  return SOCIAL_PROVIDERS.includes(value as SocialProvider);
}

export function createSocialAuthorizationUrl(input: {
  provider: SocialProvider;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const config = PROVIDER_CONFIG[input.provider];
  const url = new URL(config.authorizationEndpoint);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    scope: config.scope,
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

type SocialExchange = {
  provider: SocialProvider;
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

const USER_INFO_FIELDS: Record<SocialProvider, string[]> = {
  google: ['sub', 'name', 'email', 'picture'],
  discord: ['id', 'username', 'global_name', 'verified', 'email', 'avatar'],
  yandex: ['id', 'display_name', 'login', 'default_email'],
};

function parseGoProfile(provider: SocialProvider, value: unknown): SocialProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const identifier = provider === 'google' ? 'sub' : 'id';
  if (!Object.hasOwn(value, identifier)) return null;
  for (const [key, field] of Object.entries(value)) {
    if (!USER_INFO_FIELDS[provider].includes(key)) return null;
    if (field !== null && typeof field !== (key === 'verified' ? 'boolean' : 'string')) return null;
  }
  const profile = parseSocialProfile(provider, value);
  const subject = (value as Record<string, unknown>)[identifier];
  // A truncated or normalized identifier must never resolve to a different account.
  return profile && profile.subject === subject ? profile : null;
}

async function exchangeWithGo({ provider, code, codeVerifier, clientId, clientSecret, redirectUri }: SocialExchange): Promise<SocialProfile | null> {
  if (!isSocialProvider(provider) || redirectUri !== `https://hearthpulse.net/api/auth/${provider}/callback`) return null;
  return parseGoProfile(provider, await requestGoProfile({ provider, code, codeVerifier, clientId, clientSecret, redirectUri }));
}

type TelegramExchange = Omit<SocialExchange, 'provider'> & { nonce: string };
const telegramFields = ['sub', 'id', 'name', 'preferred_username', 'picture'] as const;
type TelegramClaims = Record<typeof telegramFields[number], string>;

type TelegramDirect = {
  discovery(): Promise<{ token_endpoint: string }>;
  post(url: string, init: RequestInit): Promise<{ id_token?: unknown }>;
  verify(token: string, nonce: string): Promise<Record<string, unknown>>;
};

export async function fetchTelegramProfile(input: TelegramExchange, direct: TelegramDirect): Promise<Record<string, unknown> | null> {
  if (process.env.HEARTHPULSE_GO_SOCIAL === '1') return fetchTelegramProfileWithGo(input);
  const { token_endpoint } = await direct.discovery();
  const basicAuth = Buffer.from(`${input.clientId}:${input.clientSecret}`).toString('base64');
  const data = await direct.post(token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basicAuth}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: input.redirectUri,
      client_id: input.clientId,
      code_verifier: input.codeVerifier,
    }),
  });
  return direct.verify(String(data.id_token || ''), input.nonce);
}

async function fetchTelegramProfileWithGo({
  code, codeVerifier, clientId, clientSecret, redirectUri, nonce,
}: TelegramExchange): Promise<TelegramClaims | null> {
  if (redirectUri !== 'https://hearthpulse.net/api/auth/telegram/callback' || !/^[a-zA-Z0-9_-]{32}$/.test(nonce)) return null;
  const value = await requestGoProfile({ provider: 'telegram', code, codeVerifier, clientId, clientSecret, redirectUri, nonce });
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== telegramFields.length) return null;
  const claims = value as TelegramClaims;
  if (!telegramFields.every(key => Object.hasOwn(claims, key) && typeof claims[key] === 'string')) return null;
  if (!claims.sub || Buffer.byteLength(claims.sub) > 255 || claims.sub !== text(claims.sub, 255)) return null;
  if (claims.id !== '' && !/^[1-9][0-9]{0,19}$/.test(claims.id)) return null;
  return claims;
}

async function requestGoProfile(payload: SocialExchange | (TelegramExchange & { provider: 'telegram' })): Promise<unknown> {
  try {
    const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const request = http.request({
        socketPath: '/run/hp-identity-production.sock',
        path: '/v1/exchange',
        method: 'POST',
        agent: false,
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json' },
      }, resolve);
      request.on('error', reject);
      // An unsolicited HTTP 101 can close the request without a response or error event.
      request.once('close', reject);
      request.end(JSON.stringify(payload));
    });
    if (response.statusCode !== 200) {
      response.destroy();
      return null;
    }

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > 65_536) return null;
      chunks.push(chunk);
    }
    const body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    return JSON.parse(body);
  } catch {
    // Transport and JSON errors can contain private payloads. The code may already be consumed.
    return null;
  }
}

export async function fetchSocialProfile(input: SocialExchange & { fetchImpl?: typeof fetch }): Promise<SocialProfile | null> {
  if (process.env.HEARTHPULSE_GO_SOCIAL === '1') return exchangeWithGo(input);
  const config = PROVIDER_CONFIG[input.provider];
  const fetchImpl = input.fetchImpl ?? fetch;
  const tokenResponse = await fetchImpl(config.tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    }),
  });
  if (!tokenResponse.ok) return null;
  const token = await tokenResponse.json().catch(() => null) as { access_token?: unknown } | null;
  const accessToken = typeof token?.access_token === 'string' ? token.access_token : '';
  if (!accessToken) return null;
  const profileResponse = await fetchImpl(config.userInfoEndpoint, {
    headers: { Authorization: `${config.userInfoAuthorizationScheme} ${accessToken}` },
  });
  if (!profileResponse.ok) return null;
  return parseSocialProfile(input.provider, await profileResponse.json().catch(() => null));
}

function text(value: unknown, maximum = 500): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maximum) : '';
}

export function parseSocialProfile(provider: SocialProvider, value: unknown): SocialProfile | null {
  if (!value || typeof value !== 'object') return null;
  const profile = value as Record<string, unknown>;
  if (provider === 'discord') {
    const subject = text(profile.id, 64);
    const username = text(profile.username, 120);
    const avatar = text(profile.avatar, 200);
    if (!subject) return null;
    return {
      subject,
      name: text(profile.global_name, 120) || username || `Discord ${subject}`,
      username,
      email: profile.verified === true ? text(profile.email, 254).toLowerCase() : '',
      photoUrl: avatar ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(subject)}/${encodeURIComponent(avatar)}.png` : '',
    };
  }
  const subject = text(profile.sub ?? profile.id, 256);
  if (!subject) return null;
  return {
    subject,
    name: text(profile.name ?? profile.display_name, 120) || text(profile.login, 120) || `${provider} ${subject}`,
    username: text(profile.login ?? profile.preferred_username, 120),
    email: text(profile.email ?? profile.default_email, 254).toLowerCase(),
    photoUrl: text(profile.picture, 1_000),
  };
}
