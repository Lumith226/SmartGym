import { createHash } from 'node:crypto';
import { createLocalJWKSet, errors, jwtVerify, type JSONWebKeySet } from 'jose';
import { createClient } from 'redis';
import { AuthError, valid } from './http.js';
import { accessTokenOf, authEnabled, identityRequest, loadAuthConfig, sessionCookie, type Assertion, type AuthConfig } from './identity.js';

/**
 * AuthGuard logic (ADR 0031 §1): the access token is checked locally with `jose` against
 * Identity's JWKS (signature, `iss`, `aud=smartgym-web`, `exp`), so a forged or expired
 * token never reaches Identity. A valid token is then checked against Identity's session
 * state (credential version, family, role, active user), cached for at most 30 seconds.
 */
const ACCESS_AUDIENCE = 'smartgym-web', JWKS_TTL_MS = 10 * 60 * 1000, SESSION_TTL_SECONDS = 30;

let keys: { set: ReturnType<typeof createLocalJWKSet>; at: number } | undefined;
let loading: Promise<ReturnType<typeof createLocalJWKSet>> | undefined;
async function identityKeys(config: AuthConfig, force = false) {
  if (keys && !force && Date.now() - keys.at < JWKS_TTL_MS) return keys.set;
  loading ??= identityRequest(config, '/internal/v1/identity/jwks').then(response => {
    if (response.status !== 200 || !Array.isArray(response.body?.keys)) throw new AuthError();
    const set = createLocalJWKSet(response.body as JSONWebKeySet);
    keys = { set, at: Date.now() };
    return set;
  }).finally(() => { loading = undefined; });
  return loading;
}

/** Verifies the access token's signature and claims; refetches the JWKS once for an unknown `kid`. */
export async function verifyAccessToken(config: AuthConfig, token: string): Promise<{ sub: string }> {
  const verify = async (force: boolean) => (await jwtVerify(token, await identityKeys(config, force), {
    issuer: config.identityOrigin, audience: ACCESS_AUDIENCE, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat'],
  })).payload as { sub: string };
  try {
    return await verify(false);
  } catch (error) {
    if (error instanceof errors.JWKSNoMatchingKey) {
      try { return await verify(true); } catch { /* fall through */ }
    }
    if (error instanceof AuthError) throw error;
    throw new AuthError(401, 'UNAUTHENTICATED');
  }
}

type Redis = ReturnType<typeof createClient>;
let connection: Promise<Redis> | undefined;
function redis(): Promise<Redis> | undefined {
  if (!process.env.SMARTGYM_REDIS_URL) return undefined;
  if (!connection) {
    const client = createClient({ url: process.env.SMARTGYM_REDIS_URL, disableOfflineQueue: true,
      socket: { connectTimeout: 1000, reconnectStrategy: (attempt: number, cause: Error) => attempt > 2 ? cause : 200 } });
    client.on('error', () => undefined);
    client.on('end', () => { connection = undefined; });
    connection = client.connect().then(() => client as Redis).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}
const quick = async <T>(task: (client: Redis) => Promise<T>): Promise<T | undefined> => {
  try {
    const pending = redis();
    if (!pending) return undefined;
    const client = await pending;
    return await Promise.race([task(client), new Promise<undefined>(resolve => { (setTimeout(resolve, 400) as unknown as { unref(): void }).unref(); })]);
  } catch { return undefined; }
};
const sessionKey = (token: string) => 'smartgym:sess:' + createHash('sha256').update(token).digest('hex');
const userSessionsKey = (userId: string) => 'smartgym:user-sess:' + userId;

async function cachedSession(token: string): Promise<Assertion | null> {
  const raw = await quick(client => client.get(sessionKey(token)));
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Assertion;
    return Date.parse(parsed.expiresAt) > Date.now() ? parsed : null;
  } catch { return null; }
}
async function cacheSession(token: string, assertion: Assertion): Promise<void> {
  const ttl = Math.min(SESSION_TTL_SECONDS, Math.floor((Date.parse(assertion.expiresAt) - Date.now()) / 1000));
  if (ttl <= 1) return;
  const key = sessionKey(token);
  await quick(async client => {
    await client.set(key, JSON.stringify(assertion), { EX: ttl });
    await client.sAdd(userSessionsKey(assertion.userId), key);
    await client.expire(userSessionsKey(assertion.userId), ttl + 60);
  });
}
export async function invalidateCachedSession(token: string | undefined): Promise<void> {
  if (token) await quick(client => client.del(sessionKey(token)));
}
export async function invalidateUserSessionCache(userId: string | undefined): Promise<void> {
  if (!userId) return;
  await quick(async client => {
    const members = await client.sMembers(userSessionsKey(userId));
    if (members.length) await client.del([...members, userSessionsKey(userId)]);
  });
}

export interface Session { config: AuthConfig; cookie: string; token: string; assertion: Assertion }
/** The verified session behind the request's cookies, or AuthError 401/503. */
export async function verifiedSession(rawCookie: string): Promise<Session> {
  if (!authEnabled()) throw new AuthError();
  const cookie = sessionCookie(rawCookie), token = accessTokenOf(cookie);
  if (!cookie || !token) throw new AuthError(401, 'UNAUTHENTICATED');
  const config = await loadAuthConfig();
  const claims = await verifyAccessToken(config, token);
  const cached = await cachedSession(token);
  if (cached && cached.userId === claims.sub) return { config, cookie, token, assertion: cached };
  const status = await identityRequest(config, '/internal/v1/identity/sessions/introspect', { method: 'POST', body: { accessToken: token } });
  if (status.status === 401) throw new AuthError(401, 'UNAUTHENTICATED');
  const assertion = status.body as Assertion;
  if (status.status !== 200 || !valid('IdentityAssertion', assertion) || !assertion.emailVerified ||
    assertion.userId !== claims.sub || Date.parse(assertion.expiresAt) <= Date.now()) throw new AuthError();
  await cacheSession(token, assertion);
  return { config, cookie, token, assertion };
}

export async function assertionForSession(rawCookie: string): Promise<Assertion> {
  return (await verifiedSession(rawCookie)).assertion;
}
export async function adminAssertionForSession(rawCookie: string): Promise<Assertion> {
  const { assertion } = await verifiedSession(rawCookie);
  if (!assertion.roles.includes('ADMIN')) throw new AuthError(403, 'ADMIN_REQUIRED');
  return assertion;
}
export async function profileForSession(rawCookie: string) {
  const { config, cookie, assertion } = await verifiedSession(rawCookie);
  const profile = await identityRequest(config, '/api/v1/me', { cookie });
  if (profile.status === 401) throw new AuthError(401, 'UNAUTHENTICATED');
  if (profile.status !== 200 || !valid('Profile', profile.body) || !profile.body.emailVerified || profile.body.id !== assertion.userId ||
    JSON.stringify(profile.body.roles) !== JSON.stringify(assertion.roles)) throw new AuthError();
  return profile.body as { id: string; roles: string[]; emailVerified: boolean };
}
