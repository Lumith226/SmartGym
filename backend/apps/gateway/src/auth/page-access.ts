import type { IncomingMessage, ServerResponse } from 'node:http';
import { AuthError, problem } from './http.js';
import { assertionForSession } from './session.js';

// Account recovery must remain reachable before a session exists. No feature pages are public;
// the only public asset route is published exercise media, which the landing page shows to guests.
const PUBLIC_PAGES = new Set(['/', '/dang-nhap', '/dang-ky', '/xac-minh-email', '/quen-mat-khau', '/dat-lai-mat-khau']);
const PUBLIC_FILES = new Set(['/favicon.ico', '/robots.txt']);
const PUBLIC_MEDIA = /^\/api\/v1\/media\/[a-z][a-z0-9_]{0,79}\/[1-9][0-9]{0,9}$/;

export function isPublicEntry(path: string): boolean {
  return PUBLIC_PAGES.has(path) || PUBLIC_FILES.has(path) || path.startsWith('/_next/static/') || PUBLIC_MEDIA.test(path);
}

/** Runs after auth endpoints, before service routing and Web (including RSC requests). */
export async function guardMemberAccess(req: IncomingMessage, res: ServerResponse, path: string,
  resolveSession = assertionForSession): Promise<boolean> {
  if (isPublicEntry(path)) return false;
  try {
    if (!req.headers.cookie) throw new AuthError(401, 'UNAUTHENTICATED');
    await resolveSession(req.headers.cookie);
    // Never let a shared intermediary cache authenticated HTML/RSC or API responses.
    res.setHeader('cache-control', 'private, no-store');
    return false;
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) {
      if (path.startsWith('/api/')) problem(res, 401, 'UNAUTHENTICATED');
      else {
        res.writeHead(303, { Location: '/dang-nhap?next=' + encodeURIComponent(req.url ?? path),
          'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
        res.end();
      }
    } else problem(res, 503, 'AUTH_UNAVAILABLE');
    return true;
  }
}
