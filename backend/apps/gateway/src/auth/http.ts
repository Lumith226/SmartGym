import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';

/** A failure the Gateway turns into a Problem response with this status and public code. */
export class AuthError extends Error {
  constructor(readonly status = 503, readonly code = 'AUTH_UNAVAILABLE') { super(code); }
}

export function problem(res: ServerResponse, status: number, code: string, detail?: string): void {
  if (res.headersSent) { res.destroy(); return; }
  const requestId = res.getHeader('x-request-id');
  res.writeHead(status, {
    'content-type': 'application/problem+json; charset=utf-8', 'cache-control': 'no-store',
    'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', connection: 'close',
  });
  res.end(JSON.stringify({ type: 'about:blank', title: 'Không thể thực hiện yêu cầu', status, code,
    requestId: typeof requestId === 'string' ? requestId : randomUUID(), ...(detail ? { detail } : {}) }));
}

export function readBody(req: IncomingMessage, limit = 16384): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = '', size = 0, settled = false;
    const fail = () => { if (settled) return; settled = true; clearTimeout(timer); reject(new AuthError(400, 'BAD_REQUEST')); };
    const timer = setTimeout(fail, 5000);
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      if (settled) return;
      size += Buffer.byteLength(chunk);
      if (size > limit) fail(); else text += chunk;
    });
    req.on('error', fail);
    req.on('aborted', fail);
    req.on('end', () => { if (settled) return; settled = true; clearTimeout(timer); resolve(text); });
  });
}

export async function readJson(req: IncomingMessage, limit?: number): Promise<unknown> {
  const text = await readBody(req, limit);
  try { return text ? JSON.parse(text) : {}; } catch { throw new AuthError(400, 'BAD_REQUEST'); }
}

/** Same-origin HTTPS request; mutations also need Origin and the `x-smartgym-csrf` header. */
export function requireSameOrigin(req: IncomingMessage, webOrigin: string): void {
  if (!(req.socket as TLSSocket).encrypted || req.headers.host !== new URL(webOrigin).host) throw new AuthError(403, 'ORIGIN_REJECTED');
  if (req.method !== 'GET' && req.method !== 'HEAD' && (req.headers.origin !== webOrigin || req.headers['x-smartgym-csrf'] !== '1' ||
    ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site'])))) throw new AuthError(403, 'CSRF_REJECTED');
}

export const isJson = (req: IncomingMessage) => req.headers['content-type']?.split(';')[0].trim() === 'application/json';

// The Gateway is the edge (behind Nginx at most): it trusts the forwarded address only from a
// proxy whose client certificate fingerprint is allowlisted, else the socket address.
const FINGERPRINT = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;
export const CLIENT_IP_HEADER = 'x-smartgym-client-ip';
export function parseTrustedFingerprints(value: string | undefined): string[] {
  if (!value) return [];
  let list: unknown;
  try { list = JSON.parse(value); } catch { throw new Error('Invalid trusted proxy fingerprint allowlist'); }
  if (!Array.isArray(list) || !list.every(item => typeof item === 'string' && FINGERPRINT.test(item))) throw new Error('Invalid trusted proxy fingerprint allowlist');
  return list;
}
const trusted = parseTrustedFingerprints(process.env.BFF_TRUSTED_PROXY_FINGERPRINTS);
export const socketAddress = (req: IncomingMessage) => (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
export function clientIp(req: IncomingMessage, allowed = trusted): string {
  const socket = req.socket as TLSSocket;
  if (allowed.length && socket.authorized === true) {
    const fingerprint = socket.getPeerCertificate?.()?.fingerprint256;
    const forwarded = req.headers[CLIENT_IP_HEADER];
    if (fingerprint && allowed.includes(fingerprint) && typeof forwarded === 'string' && isIP(forwarded)) return forwarded;
  }
  return socketAddress(req);
}

interface Operation { request?: string; response?: string; success: number; errors: number[]; cookie?: 'session' | 'clear' }
const contracts = JSON.parse(readFileSync(new URL('../../data/auth-contracts.json', import.meta.url), 'utf8')) as {
  schemas: Record<string, object>; operations: Record<string, Operation>;
};
const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => void;
const ajv = new Ajv2020({ strict: true });
addFormats(ajv);
ajv.addFormat('password', true);
for (const [name, schema] of Object.entries(contracts.schemas)) ajv.addSchema(schema, name);
/** Auth operations the Gateway serves itself (`METHOD /path` → contract). */
export const operations = contracts.operations;
export const valid = (name: string, value: unknown) => !!ajv.getSchema(name)?.(value);
