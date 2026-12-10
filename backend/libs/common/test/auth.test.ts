import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import {
  INTERNAL_ISSUER,
  InternalJwtGuard,
  JwksCache,
  JwtError,
  Scopes,
  signJwt,
  verifyJwt,
  type Jwk,
  type Jwks,
  type JwtClaims,
} from '../src/index.js';

function keyPair(kid: string, modulusLength = 2048) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength });
  return {
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    jwk: { ...(publicKey.export({ format: 'jwk' }) as object), kid, alg: 'RS256', use: 'sig' } as Jwk,
  };
}

const current = keyPair('k1');
const resolve = async (kid: string) => (kid === 'k1' ? current.jwk : undefined);
const base = { privateKeyPem: current.privateKeyPem, kid: 'k1', issuer: INTERNAL_ISSUER, audience: 'workout', subject: 'gateway', ttlSeconds: 120 };
const verifyOptions = { issuer: INTERNAL_ISSUER, audience: 'workout', maxLifetimeSeconds: 300 };

describe('signJwt / verifyJwt', () => {
  it('round-trips scope and actor', async () => {
    const claims = await verifyJwt(signJwt({ ...base, scope: ['plans:read', 'plans:write'], actor: 'user-1' }), resolve, verifyOptions);
    expect(claims).toMatchObject({ sub: 'gateway', aud: 'workout', scope: 'plans:read plans:write', act: { sub: 'user-1' } });
  });

  it.each([
    ['wrong audience', { audience: 'progress' }, 'CLAIMS'],
    ['wrong issuer', { issuer: 'someone-else' }, 'CLAIMS'],
    ['lifetime too long', { ttlSeconds: 3600 }, 'CLAIMS'],
    ['expired', { now: () => Date.now() - 600_000 }, 'CLAIMS'],
    ['unknown kid', { kid: 'k9' }, 'UNKNOWN_KEY'],
  ] as const)('rejects %s', async (_name, override, reason) => {
    await expect(verifyJwt(signJwt({ ...base, ...override }), resolve, verifyOptions)).rejects.toMatchObject({ reason });
  });

  it('rejects a forged signature and an alg other than RS256', async () => {
    const other = keyPair('k1');
    await expect(verifyJwt(signJwt({ ...base, privateKeyPem: other.privateKeyPem }), resolve, verifyOptions)).rejects.toMatchObject({ reason: 'SIGNATURE' });
    const [, payload] = signJwt(base).split('.');
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT', kid: 'k1' })).toString('base64url');
    await expect(verifyJwt(none + '.' + payload + '.x', resolve, verifyOptions)).rejects.toMatchObject({ reason: 'MALFORMED' });
  });

  it('rejects RSA keys shorter than 2048 bits', async () => {
    const weak = keyPair('weak', 1024);
    const token = signJwt({ ...base, kid: 'weak', privateKeyPem: weak.privateKeyPem });
    await expect(verifyJwt(token, async () => weak.jwk, verifyOptions)).rejects.toBeInstanceOf(JwtError);
  });
});

describe('JwksCache', () => {
  it('refreshes on an unknown kid at most once per cooldown', async () => {
    let now = 0;
    let fetches = 0;
    let keys: Jwk[] = [current.jwk];
    const cache = new JwksCache({ fetchJwks: async (): Promise<Jwks> => { fetches += 1; return { keys }; }, ttlMs: 300_000, unknownKidCooldownMs: 30_000, now: () => now });
    expect(await cache.resolve('k1')).toBeDefined();
    expect(await cache.resolve('forged')).toBeUndefined();
    expect(await cache.resolve('forged-again')).toBeUndefined();
    expect(fetches).toBe(2);
    const rotated = keyPair('k2');
    keys = [current.jwk, rotated.jwk];
    now = 31_000;
    expect(await cache.resolve('k2')).toBeDefined();
    expect(fetches).toBe(3);
  });

  it('keeps the last good keys when the issuer is down', async () => {
    let now = 0;
    let up = true;
    const cache = new JwksCache({ fetchJwks: async () => { if (!up) throw new Error('down'); return { keys: [current.jwk] }; }, ttlMs: 1000, now: () => now });
    await cache.resolve('k1');
    up = false;
    now = 5000;
    expect(await cache.resolve('k1')).toBeDefined();
    const empty = new JwksCache({ fetchJwks: async () => { throw new Error('down'); } });
    await expect(empty.resolve('k1')).rejects.toMatchObject({ reason: 'KEYS_UNAVAILABLE' });
  });

  it('shares one request between concurrent lookups', async () => {
    let fetches = 0;
    const cache = new JwksCache({ fetchJwks: async () => { fetches += 1; await new Promise(r => setTimeout(r, 10)); return { keys: [current.jwk] }; } });
    await Promise.all([cache.resolve('k1'), cache.resolve('k1'), cache.resolve('k1')]);
    expect(fetches).toBe(1);
  });
});

describe('InternalJwtGuard', () => {
  class Controller {
    @Scopes('plans:read')
    read() {}
    open() {}
  }
  const guard = new InternalJwtGuard(new Reflector(), { audience: 'workout', resolveKey: resolve });
  const context = (handler: keyof Controller, authorization?: string) => {
    const request: { headers: Record<string, string | undefined>; internalCaller?: unknown } = { headers: { authorization } };
    const ctx = {
      getHandler: () => Controller.prototype[handler],
      getClass: () => Controller,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { ctx, request };
  };

  it('accepts a token with the required scope and exposes the caller', async () => {
    const { ctx, request } = context('read', 'Bearer ' + signJwt({ ...base, scope: ['plans:read'], actor: 'user-1' }));
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(request.internalCaller).toEqual({ service: 'gateway', userId: 'user-1', scopes: ['plans:read'] });
  });

  it('returns 403 for a missing scope and 401 for a missing or user token', async () => {
    await expect(guard.canActivate(context('read', 'Bearer ' + signJwt(base)).ctx)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(guard.canActivate(context('open').ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    const userToken = signJwt({ ...base, issuer: 'https://identity.smartgym.local', audience: 'smartgym-api' });
    await expect(guard.canActivate(context('open', 'Bearer ' + userToken).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('needs no scope where none is declared', async () => {
    expect(await guard.canActivate(context('open', 'Bearer ' + signJwt(base)).ctx)).toBe(true);
  });
});

export type { JwtClaims };
