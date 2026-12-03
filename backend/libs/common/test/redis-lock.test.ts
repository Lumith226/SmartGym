import { afterAll, describe, expect, it } from 'vitest';
import { ACQUIRE_SCRIPT, EXTEND_SCRIPT, RELEASE_SCRIPT, RedisLockService, createRedisClient, type ScriptClient } from '../src/index.js';

/**
 * FAKE: an in-memory stand-in for the three Lua scripts, with a controllable clock.
 * It checks the lock logic only; the real-Redis block below checks the scripts themselves.
 */
class FakeScriptClient implements ScriptClient {
  now = 0;
  private readonly entries = new Map<string, { value: string; expiresAt: number }>();
  private live(key: string) {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= this.now) this.entries.delete(key);
    return this.entries.get(key);
  }
  async eval(script: string, { keys: [key], arguments: [token, ttl] }: { keys: string[]; arguments: string[] }) {
    const entry = this.live(key);
    if (script === ACQUIRE_SCRIPT) {
      if (entry) return 0;
      this.entries.set(key, { value: token, expiresAt: this.now + Number(ttl) });
      return 1;
    }
    if (entry?.value !== token) return 0;
    if (script === RELEASE_SCRIPT) return Number(this.entries.delete(key));
    if (script === EXTEND_SCRIPT) { entry.expiresAt = this.now + Number(ttl); return 1; }
    throw new Error('unexpected script');
  }
}

describe('RedisLockService with FakeScriptClient', () => {
  it('lets one holder in until release or expiry', async () => {
    const fake = new FakeScriptClient();
    const locks = new RedisLockService(fake);
    const first = await locks.acquire('cron:cleanup', 1000);
    expect(first).not.toBeNull();
    expect(await locks.acquire('cron:cleanup', 1000)).toBeNull();
    expect(await locks.release(first!)).toBe(true);
    const second = await locks.acquire('cron:cleanup', 1000);
    expect(second).not.toBeNull();
    fake.now = 1000;
    expect(await locks.acquire('cron:cleanup', 1000)).not.toBeNull();
  });

  it('does not release or extend a lock it lost', async () => {
    const fake = new FakeScriptClient();
    const locks = new RedisLockService(fake);
    const stale = (await locks.acquire('k', 500))!;
    fake.now = 600;
    const current = (await locks.acquire('k', 500))!;
    expect(await locks.release(stale)).toBe(false);
    expect(await locks.extend(stale)).toBe(false);
    expect(await locks.extend(current, 2000)).toBe(true);
    fake.now = 2000;
    expect(await locks.acquire('k', 500)).toBeNull();
  });

  it('runExclusive skips when busy and releases after errors', async () => {
    const locks = new RedisLockService(new FakeScriptClient());
    const held = (await locks.acquire('job', 1000))!;
    expect(await locks.runExclusive('job', 1000, async () => 1)).toEqual({ ran: false });
    await locks.release(held);
    await expect(locks.runExclusive('job', 1000, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await locks.runExclusive('job', 1000, async () => 42)).toEqual({ ran: true, value: 42 });
  });

  it('rejects unsafe TTLs', async () => {
    await expect(new RedisLockService(new FakeScriptClient()).acquire('k', 5)).rejects.toThrow(RangeError);
  });
});

const redisUrl = process.env.COMMON_TEST_REDIS_URL;
describe.skipIf(!redisUrl)('RedisLockService against real Redis (COMMON_TEST_REDIS_URL)', () => {
  const client = createRedisClient({ url: redisUrl ?? 'redis://unused' });
  afterAll(async () => { if (client.isOpen) await client.close(); });

  it('runs the scripts on a real server', async () => {
    await client.connect();
    const locks = new RedisLockService(client);
    const key = 'common-test:' + crypto.randomUUID();
    const lock = (await locks.acquire(key, 2000))!;
    expect(lock).not.toBeNull();
    expect(await locks.acquire(key, 2000)).toBeNull();
    expect(await client.pTTL('lock:' + key)).toBeGreaterThan(0);
    expect(await locks.extend(lock, 5000)).toBe(true);
    expect(await locks.release(lock)).toBe(true);
    expect(await client.exists('lock:' + key)).toBe(0);
  });
});
