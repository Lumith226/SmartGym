import { createHash } from 'node:crypto';
import type { ScriptClient } from '../redis/redis.module.js';

/**
 * Fixed-window rate limiter shared by every replica through Redis (T69, second layer behind
 * Nginx `limit_req`). Keys are hashed, so Redis never stores a raw email or IP address.
 */
export interface RateLimitResult { allowed: boolean; hits: number; retryAfterSeconds: number }

export interface RateLimiter {
  hit(key: string, max: number, windowMs: number): Promise<RateLimitResult>;
}

// INCR and the expiry run atomically; the first hit of a window starts it.
const WINDOW = `
  local hits = redis.call('INCR', KEYS[1])
  if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
  local ttl = redis.call('PTTL', KEYS[1])
  if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
  return {hits, ttl}
`;

export class RedisRateLimiter implements RateLimiter {
  /**
   * @param failOpen true lets requests through while Redis is down (the edge layer still limits);
   * false rejects them, for limits that protect accounts (Identity).
   */
  constructor(private readonly client: ScriptClient & { isReady?: boolean }, private readonly prefix: string,
    private readonly failOpen = true) {}

  async hit(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const hashed = this.prefix + ':' + createHash('sha256').update(key).digest('base64url');
    try {
      if (this.client.isReady === false) throw new Error('Redis not ready');
      const [hits, ttl] = await this.client.eval(WINDOW, { keys: [hashed], arguments: [String(windowMs)] }) as [number, number];
      return { allowed: hits <= max, hits, retryAfterSeconds: Math.max(1, Math.ceil(ttl / 1000)) };
    } catch (error) {
      if (this.failOpen) return { allowed: true, hits: 0, retryAfterSeconds: 0 };
      throw error;
    }
  }
}

/** In-process limiter for tests and single-process runs without Redis. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { hits: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  async hit(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const now = this.now();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) { window = { hits: 0, resetAt: now + windowMs }; this.windows.set(key, window); }
    window.hits++;
    if (this.windows.size > 10000) for (const [name, value] of this.windows) if (value.resetAt <= now) this.windows.delete(name);
    return { allowed: window.hits <= max, hits: window.hits, retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)) };
  }
}
