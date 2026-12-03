import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { AuthError, clientIp, isJson, problem, readJson, requireSameOrigin } from './http.js';
import { identityRequest, sessionCookie, type AuthConfig } from './identity.js';
import { adminAssertionForSession, invalidateUserSessionCache } from './session.js';

/**
 * Identity admin routes (T83): user management, the audit log and Identity statistics. Identity
 * authenticates the admin from the token cookie and checks CSRF itself; the Gateway checks the
 * admin role first and drops cached sessions of a user whose status or role changed.
 */
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const USER = /^\/api\/v1\/admin\/users\/([^/]+)(?:\/(status|role|restore))?$/;

export const isIdentityAdminRoute = (path: string) => path === '/api/v1/admin/identity-audit' || path === '/api/v1/admin/identity/stats' ||
  path === '/api/v1/admin/users' || path.startsWith('/api/v1/admin/users/');

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
}

export async function handleIdentityAdmin(req: IncomingMessage, res: ServerResponse, config: AuthConfig | null): Promise<void> {
  try {
    if (!config) throw new AuthError(503, 'AUTH_UNAVAILABLE');
    requireSameOrigin(req, config.webOrigin);
    const url = new URL(req.url ?? '/', config.webOrigin);
    const cookie = sessionCookie(req.headers.cookie ?? '');
    if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
    await adminAssertionForSession(req.headers.cookie ?? '');
    const read = async (path: string) => {
      const upstream = await identityRequest(config, path, { cookie });
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_UNAVAILABLE');
      sendJson(res, 200, upstream.body);
    };

    if (req.method === 'GET' && url.pathname === '/api/v1/admin/identity/stats') { await read('/api/v1/admin/stats'); return; }
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/identity-audit') { await read('/api/v1/admin/identity-audit' + url.search); return; }
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/users') { await read('/api/v1/admin/users' + url.search); return; }

    const ip = clientIp(req);
    const forwarded = { cookie, ip, origin: req.headers.origin, csrf: typeof req.headers['x-smartgym-csrf'] === 'string' ? req.headers['x-smartgym-csrf'] : undefined };
    if (req.method === 'POST' && url.pathname === '/api/v1/admin/users') {
      if (!isJson(req)) throw new AuthError(400, 'BAD_REQUEST');
      if (!isIP(ip)) throw new AuthError();
      const upstream = await identityRequest(config, '/api/v1/admin/users', { method: 'POST', body: await readJson(req), ...forwarded });
      if (upstream.status !== 201) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_REQUEST_FAILED');
      sendJson(res, 201, upstream.body);
      return;
    }
    const user = USER.exec(url.pathname);
    if (user && ['PATCH', 'DELETE', 'POST'].includes(req.method ?? '')) {
      const [, userId, action] = user;
      if (!UUID.test(userId)) throw new AuthError(400, 'BAD_REQUEST');
      if (!isIP(ip)) throw new AuthError();
      const body = req.method === 'PATCH' ? await readJson(req) : undefined;
      const upstream = await identityRequest(config, '/api/v1/admin/users/' + userId + (action ? '/' + action : ''), {
        method: req.method, body, ...forwarded, ifMatch: typeof req.headers['if-match'] === 'string' ? req.headers['if-match'] : undefined,
      });
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_REQUEST_FAILED');
      await invalidateUserSessionCache(userId);
      sendJson(res, 200, upstream.body);
      return;
    }
    throw new AuthError(404, 'NOT_FOUND');
  } catch (error) {
    const known = error instanceof AuthError;
    problem(res, known ? error.status : 503, known ? error.code : 'AUTH_UNAVAILABLE');
  }
}
