import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { AuthError, clientIp, isJson, operations, problem, readJson, requireSameOrigin, valid } from './http.js';
import {
  ACCESS, REFRESH, accessTokenOf, clearLegacySessionCookie, clearSessionCookie, cookieValue, hasLegacySessionCookie,
  identityRequest, sessionCookie, validClearCookies, validTokenCookies, type AuthConfig,
} from './identity.js';
import { invalidateCachedSession, profileForSession } from './session.js';

const allowedCookies = { session: validTokenCookies, clear: validClearCookies };
const publicErrorCodes = new Set(['EMAIL_ALREADY_REGISTERED', 'INVALID_CREDENTIALS', 'EMAIL_UNVERIFIED', 'ACTION_EXPIRED', 'VALIDATION_ERROR', 'RATE_LIMITED',
  'UNAUTHENTICATED', 'CSRF_REJECTED', 'BAD_REQUEST', 'NOT_FOUND', 'SERVICE_UNAVAILABLE', 'VERSION_MISMATCH', 'FORBIDDEN',
  'CANNOT_LOCK_SELF', 'CANNOT_DEMOTE_SELF', 'LAST_ADMIN', 'USER_NOT_ACTIVE']);
const SECURE_HEADERS = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };

/** Routes the auth controller answers itself. */
export const isAuthRoute = (path: string) => path.startsWith('/api/v1/auth/') || path === '/api/v1/me' || path === '/api/v1/me/password' || path === '/api/v1/me/deletion';

/** Self-service account deletion: on success the session is gone, so the cookies are cleared here. */
async function deleteAccount(req: IncomingMessage, res: ServerResponse, config: AuthConfig, url: URL): Promise<void> {
  if (url.search) throw new AuthError(400, 'BAD_REQUEST');
  requireSameOrigin(req, config.webOrigin);
  if (!isJson(req)) throw new AuthError(400, 'BAD_REQUEST');
  const body = await readJson(req) as { password?: unknown };
  if (!body || typeof body !== 'object' || Object.keys(body).some(key => key !== 'password') || typeof body.password !== 'string' ||
    !body.password || body.password.length > 254) throw new AuthError(422, 'VALIDATION_ERROR');
  const ip = clientIp(req);
  if (!isIP(ip)) throw new AuthError();
  const cookie = sessionCookie(req.headers.cookie ?? '');
  if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
  const upstream = await identityRequest(config, '/api/v1/me/deletion', {
    method: 'POST', body: { password: body.password }, cookie, ip, origin: req.headers.origin, csrf: String(req.headers['x-smartgym-csrf']),
  });
  if (upstream.status !== 204) {
    throw new AuthError(upstream.status, publicErrorCodes.has(upstream.body?.code) ? upstream.body.code : 'AUTH_REQUEST_FAILED');
  }
  await invalidateCachedSession(accessTokenOf(cookie));
  res.setHeader('Set-Cookie', clearSessionCookie);
  res.writeHead(204, SECURE_HEADERS);
  res.end();
}

async function changePassword(req: IncomingMessage, res: ServerResponse, config: AuthConfig, url: URL): Promise<void> {
  if (url.search) throw new AuthError(400, 'BAD_REQUEST');
  requireSameOrigin(req, config.webOrigin);
  if (!isJson(req)) throw new AuthError(400, 'BAD_REQUEST');
  const body = await readJson(req) as { currentPassword?: unknown; newPassword?: unknown };
  if (!body || typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string' || body.newPassword.length < 8) throw new AuthError(422, 'VALIDATION_ERROR');
  const ip = clientIp(req);
  if (!isIP(ip)) throw new AuthError();
  const cookie = sessionCookie(req.headers.cookie ?? '');
  if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
  const oldToken = accessTokenOf(cookie);
  const upstream = await identityRequest(config, '/api/v1/me/password', {
    method: 'POST', body: { currentPassword: body.currentPassword, newPassword: body.newPassword },
    cookie, ip, origin: req.headers.origin, csrf: String(req.headers['x-smartgym-csrf']),
  });
  await invalidateCachedSession(oldToken);
  if (upstream.status !== 200) {
    throw new AuthError(upstream.status, publicErrorCodes.has(upstream.body?.code) ? upstream.body.code : 'AUTH_REQUEST_FAILED');
  }
  if (!allowedCookies.session(upstream.cookies)) throw new AuthError();
  res.setHeader('Set-Cookie', upstream.cookies);
  res.writeHead(200, { ...SECURE_HEADERS, 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(upstream.body));
}

/**
 * `/api/v1/auth/*` and `/api/v1/me`: checks origin, CSRF and the auth contract, calls Identity
 * with the Gateway's internal JWT and sets or clears the token cookies Identity returns.
 */
export async function handleAuth(req: IncomingMessage, res: ServerResponse, config: AuthConfig | null): Promise<void> {
  if (!config) { problem(res, 503, 'AUTH_UNAVAILABLE'); return; }
  try {
    const url = new URL(req.url ?? '/', config.webOrigin);
    if (req.method === 'POST' && url.pathname === '/api/v1/me/password') { await changePassword(req, res, config, url); return; }
    if (req.method === 'POST' && url.pathname === '/api/v1/me/deletion') { await deleteAccount(req, res, config, url); return; }
    const operation = operations[req.method + ' ' + url.pathname];
    if (!operation) throw new AuthError(404, 'NOT_FOUND');
    if (url.search) throw new AuthError(400, 'BAD_REQUEST');
    requireSameOrigin(req, config.webOrigin);
    const mutation = req.method !== 'GET';
    if (mutation && !isJson(req)) throw new AuthError(400, 'BAD_REQUEST');
    let body: unknown;
    if (mutation) {
      body = await readJson(req);
      const emptyObject = !!body && !Array.isArray(body) && typeof body === 'object' && !Object.keys(body).length;
      if (operation.request ? !valid(operation.request, body) : !emptyObject) throw new AuthError(422, 'VALIDATION_ERROR');
    }
    const ip = clientIp(req);
    if (!isIP(ip)) throw new AuthError();
    let cookie: string | undefined;
    if (url.pathname === '/api/v1/me' || ['/api/v1/auth/login', '/api/v1/auth/logout', '/api/v1/auth/refresh'].includes(url.pathname)) {
      try { cookie = sessionCookie(req.headers.cookie ?? ''); } catch (error) { throw operation.errors.includes(401) ? error : new AuthError(400, 'BAD_REQUEST'); }
    }
    const upstream = await identityRequest(config, url.pathname, {
      method: req.method, body, cookie, ip, origin: req.headers.origin,
      csrf: typeof req.headers['x-smartgym-csrf'] === 'string' ? req.headers['x-smartgym-csrf'] : undefined,
      ifMatch: typeof req.headers['if-match'] === 'string' ? req.headers['if-match'] : undefined,
    });
    if (['/api/v1/auth/logout', '/api/v1/auth/refresh'].includes(url.pathname) && cookie) await invalidateCachedSession(accessTokenOf(cookie));
    if (upstream.status !== operation.success) {
      if (upstream.status === 401 && cookie) {
        await invalidateCachedSession(accessTokenOf(cookie));
        res.setHeader('Set-Cookie', clearSessionCookie);
      }
      if (!operation.errors.includes(upstream.status) || !valid('Problem', upstream.body)) throw new AuthError();
      if (upstream.status === 429) res.setHeader('Retry-After', /^\d{1,5}$/.test(upstream.retryAfter ?? '') ? upstream.retryAfter! : '900');
      throw new AuthError(upstream.status, publicErrorCodes.has(upstream.body.code) ? upstream.body.code : 'AUTH_REQUEST_FAILED');
    }
    if (operation.response ? !valid(operation.response, upstream.body) : upstream.body !== null) throw new AuthError();
    if (operation.cookie) {
      if (!allowedCookies[operation.cookie](upstream.cookies)) throw new AuthError();
      res.setHeader('Set-Cookie', hasLegacySessionCookie(req.headers.cookie) ? [...upstream.cookies, clearLegacySessionCookie] : upstream.cookies);
    } else if (upstream.cookies.length) throw new AuthError();
    res.writeHead(upstream.status, { ...SECURE_HEADERS, ...(operation.response ? { 'content-type': 'application/json; charset=utf-8' } : {}) });
    res.end(operation.response ? JSON.stringify(upstream.body) : undefined);
  } catch (error) {
    const known = error instanceof AuthError;
    const header = req.headers.cookie;
    // A wrong current password on /me/password is a 401 about the password, not the session: keep the cookies.
    if (known && error.status === 401 && error.code !== 'INVALID_CREDENTIALS' && typeof header === 'string' && (header.includes(ACCESS + '=') || header.includes(REFRESH + '='))) {
      res.setHeader('Set-Cookie', clearSessionCookie);
    }
    problem(res, known ? error.status : 503, known ? error.code : 'AUTH_UNAVAILABLE');
  }
}

const REFRESH_BEFORE_MS = 30000, inflight = new Map<string, Promise<Awaited<ReturnType<typeof identityRequest>> | null>>();
const expiresAt = (token: string) => {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).exp * 1000; } catch { return 0; }
};
const withTokens = (header: string | undefined, tokens?: { access: string; refresh: string }) => [
  ...String(header ?? '').split(';').map(part => part.trim()).filter(part => part && !part.startsWith(ACCESS + '=') && !part.startsWith(REFRESH + '=')),
  ...(tokens ? [ACCESS + '=' + tokens.access, REFRESH + '=' + tokens.refresh] : []),
].join('; ');
const cookieToken = (cookie: string) => cookie.slice(cookie.indexOf('=') + 1, cookie.indexOf(';'));

/**
 * Refresh middleware (T66, ADR 0029): when the access token is missing or about to expire but a
 * refresh token is present, rotate it before routing. Concurrent requests with the same refresh
 * token share one rotation; a rejected refresh token clears both cookies.
 */
export async function refreshBeforeRouting(req: IncomingMessage, res: ServerResponse, config: AuthConfig, path: string): Promise<void> {
  if (path.startsWith('/api/v1/auth/') || path.startsWith('/api/auth/') || path.startsWith('/_next/')) return;
  let access: string | undefined, refresh: string | undefined;
  try { access = cookieValue(req.headers.cookie, ACCESS); refresh = cookieValue(req.headers.cookie, REFRESH); } catch { return; }
  if (!refresh || (access && expiresAt(access) - Date.now() > REFRESH_BEFORE_MS)) return;
  const key = createHash('sha256').update(refresh).digest('hex');
  let pending = inflight.get(key);
  if (!pending) {
    pending = identityRequest(config, '/api/v1/auth/refresh', { method: 'POST', body: {}, cookie: REFRESH + '=' + refresh,
      ip: clientIp(req), origin: config.webOrigin, csrf: '1' }).catch(() => null);
    inflight.set(key, pending);
    // Keep the result briefly so requests racing the first one reuse the same pair.
    void pending.finally(() => setTimeout(() => inflight.delete(key), 5000).unref());
  }
  const upstream = await pending;
  if (upstream?.status === 204 && validTokenCookies(upstream.cookies)) {
    if (access) await invalidateCachedSession(access);
    req.headers.cookie = withTokens(req.headers.cookie, { access: cookieToken(upstream.cookies[0]), refresh: cookieToken(upstream.cookies[1]) });
    res.setHeader('Set-Cookie', upstream.cookies);
  } else if (upstream?.status === 401) {
    req.headers.cookie = withTokens(req.headers.cookie);
    res.setHeader('Set-Cookie', clearSessionCookie);
  }
}

const ADMIN_FORBIDDEN = '<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width"><title>Không có quyền quản trị — SmartGym</title><main><h1>Không có quyền quản trị</h1><p>Tài khoản của bạn không có quyền truy cập trang này.</p><a href="/app">Về tài khoản</a> · <a href="/">Thư viện bài tập</a></main></html>';

/** Admin pages are rendered by Web; the Gateway lets only admins through. Returns true when it answered. */
export async function guardAdminPage(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  if (path !== '/admin' && !path.startsWith('/admin/')) return false;
  try {
    const profile = await profileForSession(req.headers.cookie ?? '');
    if (profile.roles.includes('ADMIN')) return false;
    res.writeHead(403, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' });
    res.end(ADMIN_FORBIDDEN);
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) {
      res.writeHead(303, { Location: '/dang-nhap?next=%2Fadmin', 'cache-control': 'no-store' });
      res.end();
    } else problem(res, 503, 'AUTH_UNAVAILABLE');
  }
  return true;
}
