// @ts-nocheck
// Helpers for the chat handler: errors, Problem responses, the shared per-user lease in Redis
// and the RAG circuit breaker (moved from the Gateway, T82).
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createClient } from 'redis';

export class AuthError extends Error {
  constructor(status = 503, code = 'RAG_UNAVAILABLE') { super(code); this.status = status; this.code = code; }
}

export function problem(res, status, code) {
  if (res.headersSent) { res.destroy(); return; }
  const requestId = res.getHeader('x-request-id');
  res.writeHead(status, { 'content-type': 'application/problem+json; charset=utf-8', 'cache-control': 'no-store',
    'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify({ type: 'about:blank', title: 'Không thể thực hiện yêu cầu', status, code,
    requestId: typeof requestId === 'string' ? requestId : randomUUID() }));
}

export function readJson(req, limit = 16384) {
  return new Promise((resolve, reject) => {
    let text = '', size = 0, settled = false;
    const fail = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new AuthError(400, 'BAD_REQUEST')); } };
    const timer = setTimeout(fail, 5000);
    req.setEncoding('utf8');
    req.on('data', chunk => { if (settled) return; size += Buffer.byteLength(chunk); if (size > limit) fail(); else text += chunk; });
    req.on('error', fail);
    req.on('aborted', fail);
    req.on('end', () => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      try { resolve(text ? JSON.parse(text) : {}); } catch { reject(new AuthError(400, 'BAD_REQUEST')); }
    });
  });
}

/** Pose private listener for raw results (`CHAT_POSE_ORIGIN`, falls back to the former `BFF_POSE_*` names). */
export async function loadPoseConfig() {
  const env = name => process.env['CHAT_POSE_' + name] ?? process.env['BFF_POSE_' + name];
  const origin = env('ORIGIN');
  if (!origin) return null;
  if (new URL(origin).origin !== origin || new URL(origin).protocol !== 'https:') throw new Error('Private Pose HTTPS origin required');
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(k => readFile(env('TLS_' + k + '_FILE'), 'utf8')));
  return { origin, tls: { key, cert, ca } };
}

let connection;
async function redis() {
  if (!connection) {
    const client = createClient({ url: process.env.SMARTGYM_REDIS_URL, disableOfflineQueue: true,
      socket: { connectTimeout: 1000, reconnectStrategy: (attempt, cause) => attempt > 2 ? cause : 200 } });
    client.on('error', () => {});
    connection = client.connect().catch(error => { connection = undefined; throw error; });
    client.on('end', () => { connection = undefined; });
  }
  return connection;
}

const claim = `
  if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
  if tonumber(redis.call('GET', KEYS[1]) or '0') >= 5 then return 0 end
  redis.call('SET', KEYS[2], ARGV[1], 'PX', ARGV[2])
  if redis.call('INCR', KEYS[1]) == 1 then redis.call('PEXPIRE', KEYS[1], 60000) end
  return 1
`;
const release = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
  return 0
`;
const renew = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
  return 0
`;
const chatLeaseMs = 45000;

export async function claimSharedChat(key) {
  const id = createHash('sha256').update(key).digest('hex');
  const prefix = 'smartgym:chat:{' + id + '}:';
  const token = randomUUID();
  let client, allowed;
  try {
    client = await redis();
    allowed = await client.withCommandOptions({ abortSignal: AbortSignal.timeout(800) }).eval(claim, {
      keys: [prefix + 'count', prefix + 'lease'], arguments: [token, String(chatLeaseMs)],
    });
  } catch {
    throw new AuthError(503, 'RAG_UNAVAILABLE');
  }
  if (!allowed) throw new AuthError(429, 'RATE_LIMITED');
  const keys = [prefix + 'lease'];
  const heartbeat = setInterval(() => {
    void client.withCommandOptions({ abortSignal: AbortSignal.timeout(800) }).eval(renew, {
      keys, arguments: [token, String(chatLeaseMs)],
    }).catch(() => {});
  }, 10000);
  heartbeat.unref();
  return () => {
    clearInterval(heartbeat);
    void client.eval(release, { keys, arguments: [token] }).catch(() => {});
  };
}


export function createCircuitBreaker({ threshold = 3, cooldownMs = 15000, clock = Date.now } = {}) {
  let failures = 0;
  let openedUntil = 0;
  let probing = false;
  let generation = 0;

  /** @template T @param {() => Promise<T>} work @param {(result: T) => boolean} unhealthy @param {(error: unknown) => boolean} [ignoreError] */
  return async function run(work, unhealthy, ignoreError = () => false) {
    if (openedUntil && (clock() < openedUntil || probing)) throw new AuthError(503, 'RAG_UNAVAILABLE');
    const probe = Boolean(openedUntil);
    if (probe) probing = true;
    const started = generation;
    const complete = failed => {
      if (started !== generation) return;
      if (!failed) {
        failures = 0;
        openedUntil = 0;
      } else if (probe || ++failures >= threshold) {
        openedUntil = clock() + cooldownMs;
        generation++;
      }
    };
    try {
      const result = await work();
      complete(unhealthy(result));
      return result;
    } catch (error) {
      if (!ignoreError(error)) complete(true);
      throw error;
    } finally {
      if (probe) probing = false;
    }
  };
}

// RAG tombstones (T83): catalog exercise ids hidden from answers; shared in Redis, local without it.
const RAG_TOMBSTONES_KEY = 'smartgym:rag:tombstones';
const localTombstones = new Set();
const quick = async task => {
  if (!process.env.SMARTGYM_REDIS_URL) return undefined;
  try { return await task((await redis()).withCommandOptions({ abortSignal: AbortSignal.timeout(400) })); } catch { return undefined; }
};
export async function addRagTombstone(id) {
  const clean = String(id ?? '').trim().toLowerCase();
  if (!clean) return;
  localTombstones.add(clean);
  await quick(client => client.sAdd(RAG_TOMBSTONES_KEY, clean));
}
export async function removeRagTombstone(id) {
  const clean = String(id ?? '').trim().toLowerCase();
  if (!clean) return;
  localTombstones.delete(clean);
  await quick(client => client.sRem(RAG_TOMBSTONES_KEY, clean));
}
export async function getRagTombstones() {
  const members = await quick(client => client.sMembers(RAG_TOMBSTONES_KEY));
  return [...new Set([...localTombstones, ...(Array.isArray(members) ? members : [])])];
}
