import { createHash, randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { AuthError } from './identity-client.mjs';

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

export function redactError(error) {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? 'Unknown error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/__Host-sg_session=[A-Za-z0-9_-]+/g, '__Host-sg_session=[REDACTED]')
    .replace(/(password|token|secret|authorization)["']?\s*[:=]\s*["']?[^\s,"'}]+/gi, '$1=[REDACTED]');
}

const sessionKey = handle => 'smartgym:sess:' + createHash('sha256').update(handle).digest('hex');
const userSessionsKey = userId => 'smartgym:user-sess:' + userId;

export async function getCachedSession(handle) {
  if (!process.env.SMARTGYM_REDIS_URL) return null;
  try {
    const client = await redis();
    const raw = await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).get(sessionKey(handle));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.parse(parsed.expiresAt) <= Date.now()) return null;
    return parsed;
  } catch { return null; }
}

export async function setCachedSession(handle, assertion, ttlSeconds = 30) {
  if (!process.env.SMARTGYM_REDIS_URL) return;
  try {
    const remainingSec = Math.floor((Date.parse(assertion.expiresAt) - Date.now()) / 1000);
    const ttl = Math.min(ttlSeconds, remainingSec);
    if (ttl <= 1) return;
    const key = sessionKey(handle);
    const client = await redis();
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).set(key, JSON.stringify(assertion), { EX: ttl });
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).sAdd(userSessionsKey(assertion.userId), key);
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).expire(userSessionsKey(assertion.userId), ttl + 60);
  } catch {}
}

export async function invalidateCachedSession(handle) {
  if (!process.env.SMARTGYM_REDIS_URL || !handle) return;
  try {
    const client = await redis();
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).del(sessionKey(handle));
  } catch {}
}

export async function invalidateUserSessionCache(userId) {
  if (!process.env.SMARTGYM_REDIS_URL || !userId) return;
  try {
    const client = await redis();
    const setKey = userSessionsKey(userId);
    const keys = await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).sMembers(setKey);
    if (keys.length) await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).del([...keys, setKey]);
  } catch {}
}

export async function getCachedJson(key) {
  if (!process.env.SMARTGYM_REDIS_URL) return null;
  try {
    const client = await redis();
    const raw = await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).get(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function setCachedJson(key, value, ttlSeconds = 30) {
  if (!process.env.SMARTGYM_REDIS_URL) return;
  try {
    const client = await redis();
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch {}
}

const RAG_TOMBSTONES_KEY = 'smartgym:rag:tombstones';
const localTombstones = new Set();

export async function addRagTombstone(id) {
  const clean = String(id ?? '').trim().toLowerCase();
  if (!clean) return;
  localTombstones.add(clean);
  if (!process.env.SMARTGYM_REDIS_URL) return;
  try {
    const client = await redis();
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).sAdd(RAG_TOMBSTONES_KEY, clean);
  } catch {}
}

export async function removeRagTombstone(id) {
  const clean = String(id ?? '').trim().toLowerCase();
  if (!clean) return;
  localTombstones.delete(clean);
  if (!process.env.SMARTGYM_REDIS_URL) return;
  try {
    const client = await redis();
    await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).sRem(RAG_TOMBSTONES_KEY, clean);
  } catch {}
}

export async function getRagTombstones() {
  if (!process.env.SMARTGYM_REDIS_URL) return [...localTombstones];
  try {
    const client = await redis();
    const members = await client.withCommandOptions({ abortSignal: AbortSignal.timeout(400) }).sMembers(RAG_TOMBSTONES_KEY);
    return [...new Set([...localTombstones, ...members])];
  } catch {
    return [...localTombstones];
  }
}

/** @param {{ threshold?: number, cooldownMs?: number, clock?: () => number }} [options] */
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
