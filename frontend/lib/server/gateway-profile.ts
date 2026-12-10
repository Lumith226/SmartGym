import { readFile } from 'node:fs/promises';
import { request } from 'node:https';

/**
 * Server Components read the signed-in profile through the Gateway (ADR 0031, T67): Web forwards
 * only the browser's auth cookies to `GET /api/v1/me`; it never calls Identity or holds service keys.
 */
export class AuthError extends Error {
  constructor(readonly status = 503, readonly code = 'AUTH_UNAVAILABLE') { super(code); }
}

export interface GatewayProfile {
  id: string; email: string; displayName: string; emailVerified: boolean; roles: string[]; timeZone: string; createdAt: string;
}

const ACCESS = '__Host-sg_at', REFRESH = '__Host-sg_rt';
/** The auth cookies to forward, or undefined when the browser has none; duplicates count as unauthenticated. */
function authCookies(header: string): string | undefined {
  const parts = header.split(';').map(part => part.trim());
  const pick = (name: string) => {
    const values = parts.filter(part => part.startsWith(name + '='));
    if (values.length > 1) throw new AuthError(401, 'UNAUTHENTICATED');
    return values[0];
  };
  const cookies = [pick(ACCESS), pick(REFRESH)].filter(Boolean);
  return cookies.length ? cookies.join('; ') : undefined;
}

let configuration: Promise<{ origin: string; ca: string }> | undefined;
async function readConfig() {
  const origin = process.env.WEB_GATEWAY_ORIGIN, caFile = process.env.WEB_GATEWAY_CA_FILE;
  if (!origin || !caFile) throw new AuthError();
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw new AuthError();
  return { origin, ca: await readFile(/* turbopackIgnore: true */ caFile, 'utf8') };
}

const isProfile = (value: any): value is GatewayProfile => !!value && typeof value.id === 'string' && typeof value.email === 'string' &&
  typeof value.displayName === 'string' && typeof value.emailVerified === 'boolean' && Array.isArray(value.roles) &&
  value.roles.every((role: unknown) => typeof role === 'string') && typeof value.timeZone === 'string' && typeof value.createdAt === 'string';

export async function profileForSession(rawCookie: string): Promise<GatewayProfile> {
  if (process.env.BFF_AUTH_ENABLED !== 'true') throw new AuthError();
  const cookie = authCookies(rawCookie);
  if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
  const config = await (configuration ??= readConfig().catch(error => { configuration = undefined; throw error; }));
  const result = await new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    const req = request(new URL('/api/v1/me', config.origin), { ca: config.ca, servername: new URL(config.origin).hostname, method: 'GET', agent: false, signal: AbortSignal.timeout(5000),
      headers: { accept: 'application/json', cookie, host: new URL(process.env.BFF_WEB_ORIGIN ?? config.origin).host } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => { text += chunk; if (Buffer.byteLength(text) > 16384) req.destroy(new Error('Response too large')); });
      res.on('error', () => reject(new AuthError()));
      res.on('end', () => { try { resolve({ status: res.statusCode ?? 502, body: text ? JSON.parse(text) : null }); } catch { reject(new AuthError()); } });
    });
    req.on('error', () => reject(new AuthError()));
    req.end();
  });
  if (result.status === 401) throw new AuthError(401, 'UNAUTHENTICATED');
  if (result.status !== 200 || !isProfile(result.body)) throw new AuthError();
  return result.body;
}
