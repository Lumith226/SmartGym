import type { ServerResponse } from 'node:http';
import { MemoryRateLimiter, RedisRateLimiter, createRedisClient, type RateLimiter } from '@smartgym/common';

/**
 * Gateway rate limits (T69, second layer after Nginx `limit_req`): per client IP for every API
 * call, a stricter per-IP budget for sign-in, and per user for routed service calls. Windows live
 * in Redis so every replica shares them; while Redis is down requests pass and the edge still limits.
 */
const number = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1) throw new Error('Invalid ' + name);
  return value;
};
const MINUTE = 60000;
export const LIMITS = {
  ip: number('GATEWAY_RATE_LIMIT_IP_PER_MINUTE', 600),
  auth: number('GATEWAY_RATE_LIMIT_AUTH_PER_MINUTE', 30),
  user: number('GATEWAY_RATE_LIMIT_USER_PER_MINUTE', 300),
};

let limiter: RateLimiter | undefined;
function shared(): RateLimiter {
  if (limiter) return limiter;
  if (!process.env.SMARTGYM_REDIS_URL) return limiter = new MemoryRateLimiter();
  const client = createRedisClient({ url: process.env.SMARTGYM_REDIS_URL });
  client.connect().catch(() => undefined);
  return limiter = new RedisRateLimiter(client, 'smartgym:gateway:rl', true);
}

export class RateLimited extends Error {
  constructor(readonly retryAfterSeconds: number) { super('RATE_LIMITED'); }
}

/** Throws RateLimited when `key` has used its budget for the current minute. */
export async function throttle(kind: keyof typeof LIMITS, key: string): Promise<void> {
  const result = await shared().hit(kind + ':' + key, LIMITS[kind], MINUTE);
  if (!result.allowed) throw new RateLimited(result.retryAfterSeconds);
}

export function rateLimited(res: ServerResponse, error: RateLimited, requestId: string): void {
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(429, { 'content-type': 'application/problem+json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'retry-after': String(error.retryAfterSeconds), 'x-request-id': requestId });
  res.end(JSON.stringify({ type: 'about:blank', title: 'Quá nhiều yêu cầu', status: 429, code: 'RATE_LIMITED', requestId }));
}
