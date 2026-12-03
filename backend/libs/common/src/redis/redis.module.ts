import { Global, Inject, Injectable, Module, type DynamicModule, type OnApplicationShutdown } from '@nestjs/common';
import { createClient } from 'redis';

export const REDIS_CLIENT = Symbol('SMARTGYM_REDIS_CLIENT');

/** The part of a Redis client that locks need. node-redis clients satisfy it. */
export interface ScriptClient {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
}

export interface RedisOptions {
  url: string;
  /** Milliseconds; Redis is a cache and coordinator, so callers fail fast instead of queueing. */
  connectTimeoutMs?: number;
}

/** One shared client per process, closed on shutdown. Replaces the per-file clients (ADR 0030). */
export function createRedisClient({ url, connectTimeoutMs = 1000 }: RedisOptions) {
  const client = createClient({
    url,
    disableOfflineQueue: true,
    socket: { connectTimeout: connectTimeoutMs, reconnectStrategy: retries => Math.min(retries * 200, 5000) },
  });
  client.on('error', () => { /* reported by health checks; a cache outage must not crash the process */ });
  return client;
}

export type RedisClient = ReturnType<typeof createRedisClient>;

@Injectable()
class RedisLifecycle implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly client: RedisClient) {}
  async onApplicationShutdown(): Promise<void> {
    if (this.client.isOpen) await this.client.close();
  }
}

@Global()
@Module({})
export class RedisModule {
  static forRoot(options: RedisOptions): DynamicModule {
    return {
      module: RedisModule,
      providers: [
        {
          provide: REDIS_CLIENT,
          useFactory: async () => {
            const client = createRedisClient(options);
            // Do not block startup on Redis: services fall back to PostgreSQL when the cache is down.
            client.connect().catch(() => {});
            return client;
          },
        },
        RedisLifecycle,
        { provide: RedisLockService, useFactory: (client: ScriptClient) => new RedisLockService(client), inject: [REDIS_CLIENT] },
      ],
      exports: [REDIS_CLIENT, RedisLockService],
    };
  }
}

export const ACQUIRE_SCRIPT = "if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) then return 1 else return 0 end";
export const RELEASE_SCRIPT = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
export const EXTEND_SCRIPT = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) else return 0 end";

export interface Lock { key: string; token: string; ttlMs: number }

/**
 * Single-node Redis lock (`SET NX PX` + token-checked release). Use it to coordinate
 * instances (one cron runner, one active chat request). Do not use it to protect a
 * database write: use a PostgreSQL advisory lock or `SELECT ... FOR UPDATE` there,
 * because a Redis lease can expire while the transaction is still running.
 */
@Injectable()
export class RedisLockService {
  constructor(private readonly client: ScriptClient) {}

  async acquire(key: string, ttlMs: number): Promise<Lock | null> {
    if (!Number.isInteger(ttlMs) || ttlMs < 100) throw new RangeError('ttlMs must be an integer >= 100');
    const token = crypto.randomUUID();
    const acquired = await this.client.eval(ACQUIRE_SCRIPT, { keys: ['lock:' + key], arguments: [token, String(ttlMs)] });
    return Number(acquired) === 1 ? { key, token, ttlMs } : null;
  }

  /** Releases only if this holder still owns the lock. Returns false if it had already expired. */
  async release(lock: Lock): Promise<boolean> {
    return Number(await this.client.eval(RELEASE_SCRIPT, { keys: ['lock:' + lock.key], arguments: [lock.token] })) === 1;
  }

  async extend(lock: Lock, ttlMs = lock.ttlMs): Promise<boolean> {
    return Number(await this.client.eval(EXTEND_SCRIPT, { keys: ['lock:' + lock.key], arguments: [lock.token, String(ttlMs)] })) === 1;
  }

  /** Runs `task` only if the lock is free; returns `{ ran: false }` when another instance holds it. */
  async runExclusive<T>(key: string, ttlMs: number, task: () => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
    const lock = await this.acquire(key, ttlMs);
    if (!lock) return { ran: false };
    try {
      return { ran: true, value: await task() };
    } finally {
      await this.release(lock).catch(() => false);
    }
  }
}
