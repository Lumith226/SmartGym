import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import { InternalSigner } from '@smartgym/common';
import { AuthError } from './http.js';

// ADR 0029 / T66: short-lived access token plus rotating refresh token, both host-only cookies.
export const ACCESS = '__Host-sg_at', REFRESH = '__Host-sg_rt';
const ACCESS_VALUE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, REFRESH_VALUE = /^[A-Za-z0-9_-]{43}$/;
const attributes = '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=';
export const clearSessionCookie = [ACCESS + '=' + attributes + '0', REFRESH + '=' + attributes + '0'];
const accessCookie = /^__Host-sg_at=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=900$/;
const refreshCookie = /^__Host-sg_rt=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800$/;
/** True when Identity answered with exactly the access cookie followed by the refresh cookie. */
export const validTokenCookies = (cookies: string[]) => cookies.length === 2 && accessCookie.test(cookies[0]) &&
  refreshCookie.test(cookies[1]) && cookies[0].length <= 4200;
export const validClearCookies = (cookies: string[]) => cookies.length === 2 && cookies[0] === clearSessionCookie[0] && cookies[1] === clearSessionCookie[1];
export const hasLegacySessionCookie = (header = '') => header.split(';').some(part => part.trim().startsWith('sg_session='));
export const clearLegacySessionCookie = 'sg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';

/** Reads one auth cookie; duplicates or malformed values are treated as unauthenticated. */
export function cookieValue(header: string | undefined, name: string): string | undefined {
  const matches = String(header ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(name + '='));
  if (matches.length > 1) throw new AuthError(401, 'UNAUTHENTICATED');
  const value = matches[0]?.slice(name.length + 1);
  if (!value) return undefined;
  if (!(name === ACCESS ? ACCESS_VALUE.test(value) && value.length <= 4096 : REFRESH_VALUE.test(value))) throw new AuthError(401, 'UNAUTHENTICATED');
  return value;
}
/** The auth cookies to forward to Identity, or undefined when the browser has none. */
export function sessionCookie(header = ''): string | undefined {
  const access = cookieValue(header, ACCESS), refresh = cookieValue(header, REFRESH);
  const parts = [access && ACCESS + '=' + access, refresh && REFRESH + '=' + refresh].filter(Boolean);
  return parts.length ? parts.join('; ') : undefined;
}
export const accessTokenOf = (cookie: string | undefined) => cookie ? cookieValue(cookie, ACCESS) : undefined;

export interface AuthConfig { webOrigin: string; identityOrigin: string; tls: { key: string; cert: string; ca: string } }
let configuration: Promise<AuthConfig> | undefined;
export const authEnabled = () => process.env.BFF_AUTH_ENABLED === 'true';
export function loadAuthConfig(): Promise<AuthConfig> {
  if (!authEnabled()) return Promise.reject(new AuthError());
  return configuration ??= (async () => {
    const required = (name: string) => { const value = process.env[name]; if (!value) throw new AuthError(); return value; };
    const webOrigin = required('BFF_WEB_ORIGIN'), identityOrigin = required('BFF_IDENTITY_ORIGIN');
    for (const value of [webOrigin, identityOrigin]) { const url = new URL(value); if (url.protocol !== 'https:' || url.origin !== value) throw new AuthError(); }
    const [key, cert, ca] = await Promise.all(['BFF_IDENTITY_KEY_FILE', 'BFF_IDENTITY_CERT_FILE', 'BFF_IDENTITY_CA_FILE'].map(name => readFile(required(name), 'utf8')));
    return { webOrigin, identityOrigin, tls: { key, cert, ca } };
  })().catch(error => { configuration = undefined; throw error; });
}

let signer: InternalSigner | undefined;
/** Signs the Gateway's internal JWTs (ADR 0029, T68) with SMARTGYM_INTERNAL_KEY_FILE. */
export const gatewaySigner = () => signer ??= InternalSigner.fromEnv('gateway');
export interface Assertion { userId: string; roles: string[]; emailVerified: boolean; expiresAt: string }
/** Internal JWT for a call to `audience` made on behalf of the user in `assertion`. */
export const serviceToken = (assertion: Pick<Assertion, 'userId' | 'roles'>, audience: string) =>
  gatewaySigner().forUser(audience, assertion.userId, assertion.roles);

export interface IdentityResponse { status: number; body: any; cookies: string[]; retryAfter?: string }
export interface IdentityRequestOptions {
  method?: string; body?: unknown; cookie?: string; ip?: string; origin?: string; csrf?: string; ifMatch?: string;
}
const ALLOWED = new Set(['/api/v1/me', '/api/v1/me/password', '/api/v1/me/deletion', '/api/v1/admin/users', '/api/v1/admin/stats', '/api/v1/admin/identity-audit',
  '/internal/v1/identity/sessions/introspect', '/internal/v1/identity/google-login', '/internal/v1/identity/jwks']);

/** Calls Identity over TLS with the Gateway's `auth` internal JWT. */
export function identityRequest(config: AuthConfig, path: string, { method = 'GET', body, cookie, ip, origin, csrf, ifMatch }: IdentityRequestOptions = {}): Promise<IdentityResponse> {
  const pathname = path.split('?')[0];
  if (!ALLOWED.has(pathname) && !/^\/api\/v1\/auth\/[a-z-]+$/.test(pathname) &&
    !/^\/api\/v1\/admin\/users\/[^/]+(?:\/(status|role|restore))?$/.test(pathname)) return Promise.reject(new AuthError());
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const headers: Record<string, string> = {
    accept: 'application/json', authorization: 'Bearer ' + gatewaySigner().token('identity', { scope: ['auth'] }),
    ...(payload === undefined ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) }),
    ...(cookie ? { cookie } : {}), ...(ip ? { 'x-smartgym-client-ip': ip } : {}), ...(origin ? { origin } : {}),
    ...(csrf ? { 'x-smartgym-csrf': csrf } : {}), ...(ifMatch ? { 'if-match': ifMatch } : {}),
  };
  return new Promise((resolve, reject) => {
    const req = request(new URL(path, config.identityOrigin), { ...config.tls, method, headers, agent: false, signal: AbortSignal.timeout(5000) }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => { text += chunk; if (Buffer.byteLength(text) > 131072) req.destroy(new Error('Response too large')); });
      res.on('error', () => reject(new AuthError()));
      res.on('end', () => {
        try {
          const type = res.headers['content-type'] ?? '';
          if (pathname !== '/internal/v1/identity/jwks' && res.headers['cache-control'] !== 'no-store') throw new AuthError();
          if (text && !type.startsWith('application/json') && !type.startsWith('application/problem+json')) throw new AuthError();
          const retry = res.headers['retry-after'];
          resolve({ status: res.statusCode ?? 502, body: text ? JSON.parse(text) : null, cookies: res.headers['set-cookie'] ?? [],
            retryAfter: typeof retry === 'string' ? retry : undefined });
        } catch { reject(new AuthError()); }
      });
    });
    req.on('error', () => reject(new AuthError()));
    req.end(payload);
  });
}
