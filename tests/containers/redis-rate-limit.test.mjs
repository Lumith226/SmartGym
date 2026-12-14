import { RedisContainer } from '@testcontainers/redis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RedisRateLimiter, createRedisClient } from '../../backend/libs/common/dist/index.js';

// The shared fixed-window limiter (T69) on a real Redis.
describe('RedisRateLimiter', () => {
  let container, client;
  beforeAll(async () => {
    container = await new RedisContainer('redis:8.2-alpine').start();
    client = createRedisClient({ url: container.getConnectionUrl() });
    await client.connect();
  });
  afterAll(async () => { await client?.quit().catch(() => {}); await container?.stop(); });

  it('allows the budget, then rejects with a retry delay', async () => {
    const limiter = new RedisRateLimiter(client, 'test:rl', false);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await limiter.hit('user-1', 3, 60000));
    expect(results.map(result => result.allowed)).toEqual([true, true, true, false]);
    expect(results[3].retryAfterSeconds).toBeGreaterThan(0);
    expect((await limiter.hit('user-2', 3, 60000)).allowed).toBe(true);
  });

  it('stores hashed keys only', async () => {
    const keys = await client.keys('test:rl:*');
    expect(keys.some(key => key.includes('user-1'))).toBe(false);
  });
});
