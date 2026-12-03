import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as oidc from 'openid-client';
import { clientIp, problem, valid } from './http.js';
import { clearLegacySessionCookie, hasLegacySessionCookie, identityRequest, sessionCookie, validTokenCookies, type AuthConfig } from './identity.js';

/**
 * Google sign-in with `openid-client` 6.9.0 (ADR 0031): authorization code with PKCE S256, state
 * and nonce. The three values live in a short-lived HMAC-signed host-only cookie. The ID token's
 * signature is also checked against Google's keys before Identity trusts the email.
 */
const ISSUER = 'https://accounts.google.com', LOGIN = '/dang-nhap', FAILED = LOGIN + '?google=failed';
const FLOW_COOKIE = '__Host-sg_oauth', FLOW_SECONDS = 600;
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 6000 });

interface GoogleSettings { secret: string; clientId: string; clientSecret: string }
let settings: Promise<GoogleSettings | null> | undefined;
const readSecret = async (direct?: string, file?: string) => direct?.trim() || (file ? (await readFile(file, 'utf8')).trim() : '');
export function loadGoogleSettings(): Promise<GoogleSettings | null> {
  return settings ??= (async () => {
    const secret = await readSecret(process.env.AUTH_SECRET, process.env.BFF_AUTHJS_SECRET_FILE);
    if (!secret || secret.length < 32) throw new Error('Configure AUTH_SECRET or BFF_AUTHJS_SECRET_FILE for the Gateway');
    const clientId = process.env.BFF_GOOGLE_CLIENT_ID;
    const clientSecret = await readSecret(process.env.BFF_GOOGLE_CLIENT_SECRET, process.env.BFF_GOOGLE_CLIENT_SECRET_FILE);
    if (!clientId || !clientSecret) return null;
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('Invalid Google OAuth configuration');
    return { secret, clientId, clientSecret };
  })();
}

let discovered: Promise<oidc.Configuration> | undefined;
const googleConfiguration = (google: GoogleSettings) => discovered ??= oidc.discovery(new URL(ISSUER), google.clientId, google.clientSecret, undefined, { timeout: 6 })
  .catch(error => { discovered = undefined; throw error; });

interface Flow { state: string; nonce: string; verifier: string; exp: number }
const sign = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('base64url');
const flowCookie = (secret: string, flow: Flow) => {
  const value = Buffer.from(JSON.stringify(flow)).toString('base64url');
  return FLOW_COOKIE + '=' + value + '.' + sign(secret, value) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + FLOW_SECONDS;
};
const clearFlow = FLOW_COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
function readFlow(secret: string, header = ''): Flow | null {
  const raw = header.split(';').map(part => part.trim()).filter(part => part.startsWith(FLOW_COOKIE + '='));
  if (raw.length !== 1) return null;
  const [value, mac] = raw[0].slice(FLOW_COOKIE.length + 1).split('.');
  if (!value || !mac) return null;
  const expected = Buffer.from(sign(secret, value)), actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const flow = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Flow;
    return flow.exp > Date.now() ? flow : null;
  } catch { return null; }
}

function redirect(res: ServerResponse, location: string, cookies: string[] = []): void {
  res.writeHead(302, { Location: location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...(cookies.length ? { 'set-cookie': cookies } : {}) });
  res.end();
}

async function verifiedIdentity(idToken: string, clientId: string, nonce: string) {
  const { payload: claims } = await jwtVerify(idToken, googleKeys, {
    issuer: ISSUER, audience: clientId, algorithms: ['RS256'], requiredClaims: ['sub', 'iat', 'exp', 'nonce'], maxTokenAge: '15m', clockTolerance: 10,
  });
  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';
  const domain = email.split('@')[1];
  if (claims.nonce !== nonce || typeof claims.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(claims.sub) ||
    (claims.azp !== undefined && claims.azp !== clientId) || claims.email_verified !== true || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) ||
    (domain !== 'gmail.com' && (typeof claims.hd !== 'string' || claims.hd.toLowerCase() !== domain))) throw new Error('Google identity rejected');
  const name = typeof claims.name === 'string' ? claims.name.trim() : '';
  const displayName = Array.from(name.replace(/\p{Cc}/gu, '')).slice(0, 120).join('').trim() || 'Người dùng SmartGym';
  return { subject: claims.sub, email, displayName };
}

/** `GET /api/auth/google` starts the flow; `GET /api/auth/callback/google` finishes it. */
export async function handleGoogleAuth(req: IncomingMessage, res: ServerResponse, url: URL, config: AuthConfig): Promise<void> {
  if (!(req.socket as TLSSocket).encrypted || req.headers.host !== url.host) { problem(res, 403, 'ORIGIN_REJECTED'); return; }
  if (req.method !== 'GET') { problem(res, 405, 'METHOD_NOT_ALLOWED'); return; }
  if (url.pathname !== '/api/auth/google' && url.pathname !== '/api/auth/callback/google') { problem(res, 404, 'NOT_FOUND'); return; }
  const google = await loadGoogleSettings().catch(() => null);
  if (!google) { redirect(res, FAILED); return; }
  const callback = config.webOrigin + '/api/auth/callback/google';
  try {
    const client = await googleConfiguration(google);
    if (url.pathname === '/api/auth/google') {
      if (url.search || ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']))) { problem(res, 403, 'CSRF_REJECTED'); return; }
      const flow: Flow = { state: oidc.randomState(), nonce: oidc.randomNonce(), verifier: oidc.randomPKCECodeVerifier(), exp: Date.now() + FLOW_SECONDS * 1000 };
      const target = oidc.buildAuthorizationUrl(client, {
        redirect_uri: callback, scope: 'openid email profile', state: flow.state, nonce: flow.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(flow.verifier), code_challenge_method: 'S256',
      });
      redirect(res, target.href, [flowCookie(google.secret, flow)]);
      return;
    }
    const flow = readFlow(google.secret, req.headers.cookie);
    const ip = clientIp(req);
    if (!flow || !isIP(ip)) { redirect(res, FAILED, [clearFlow]); return; }
    const tokens = await oidc.authorizationCodeGrant(client, new URL(callback + url.search), {
      pkceCodeVerifier: flow.verifier, expectedState: flow.state, expectedNonce: flow.nonce, idTokenExpected: true,
    });
    const body = await verifiedIdentity(tokens.id_token!, google.clientId, flow.nonce);
    let cookie: string | undefined;
    try { cookie = sessionCookie(req.headers.cookie ?? ''); } catch { cookie = undefined; }
    const result = await identityRequest(config, '/internal/v1/identity/google-login', { method: 'POST', body, ip, cookie });
    if (result.status === 409) { redirect(res, LOGIN + '?google=link-conflict', [clearFlow]); return; }
    if (result.status === 429) { redirect(res, LOGIN + '?google=rate-limited', [clearFlow]); return; }
    if (result.status === 403 && result.body?.code === 'EMAIL_UNVERIFIED') { redirect(res, LOGIN + '?google=verify-email', [clearFlow]); return; }
    if (result.status !== 200 || !valid('Profile', result.body) || !result.body.emailVerified || !validTokenCookies(result.cookies)) {
      redirect(res, FAILED, [clearFlow]); return;
    }
    redirect(res, config.webOrigin + '/app', [clearFlow, ...result.cookies,
      ...(hasLegacySessionCookie(req.headers.cookie ?? '') ? [clearLegacySessionCookie] : [])]);
  } catch {
    redirect(res, FAILED, [clearFlow]);
  }
}
