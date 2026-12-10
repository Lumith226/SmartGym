import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HealthModule } from '../src/index.js';

describe('HealthModule', () => {
  let app: INestApplication;
  let base: string;
  let redisUp = true;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [HealthModule.forRoot({
        timeoutMs: 100,
        checks: {
          postgres: async () => true,
          redis: async () => { if (!redisUp) throw new Error('ECONNREFUSED 10.0.0.5:6379'); },
          slow: async signal => new Promise(resolve => { const t = setTimeout(resolve, 10); signal.addEventListener('abort', () => clearTimeout(t)); }),
        },
      })],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });
  afterAll(async () => { await app?.close(); });

  it('live answers without checking dependencies', async () => {
    redisUp = false;
    const res = await fetch(base + '/health/live');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('ready is 200 when every dependency answers', async () => {
    redisUp = true;
    const res = await fetch(base + '/health/ready');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', info: { postgres: { status: 'up' }, redis: { status: 'up' } } });
  });

  it('ready is 503 with a generic reason when one is down', async () => {
    redisUp = false;
    const res = await fetch(base + '/health/ready');
    expect(res.status).toBe(503);
    const body = await res.text();
    expect(JSON.parse(body)).toMatchObject({ status: 'error', error: { redis: { status: 'down', message: 'unavailable' } } });
    expect(body).not.toContain('10.0.0.5');
  });
});
