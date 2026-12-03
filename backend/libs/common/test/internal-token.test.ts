import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { InternalAuthError, InternalSigner, InternalVerifier, rolesOf, signJwt, staticKeys, INTERNAL_ISSUER, type Jwk } from '../src/index.js';

function keyPair(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    jwk: { ...(publicKey.export({ format: 'jwk' }) as object), kid, alg: 'RS256', use: 'sig' } as Jwk };
}
const gateway = keyPair('gateway'), progress = keyPair('progress'), stranger = keyPair('stranger');
const keys = staticKeys({ keys: [gateway.jwk, progress.jwk, stranger.jwk] });
const verifier = new InternalVerifier('workout', { gateway: ['user', 'admin'], progress: ['occurrences.read'] }, keys);
const userId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const rejects = async (promise: Promise<unknown>, status: number, code: string) => {
  const error = await promise.then(() => undefined, e => e);
  expect(error).toBeInstanceOf(InternalAuthError);
  expect([error.status, error.code]).toEqual([status, code]);
};

describe('InternalSigner and InternalVerifier', () => {
  it('accepts a user call from the gateway and derives roles from scopes', async () => {
    const signer = new InternalSigner('gateway', gateway.pem);
    const caller = await verifier.verify('Bearer ' + signer.forUser('workout', userId, ['ADMIN']), ['user']);
    expect(caller).toEqual({ service: 'gateway', userId, scopes: ['admin', 'user'] });
    expect(rolesOf(caller)).toEqual(['ADMIN']);
    expect(rolesOf(await verifier.verify('Bearer ' + signer.forUser('workout', userId, ['USER'])))).toEqual(['USER']);
  });
  it('reuses tokens until shortly before expiry', () => {
    let now = Date.now();
    const signer = new InternalSigner('progress', progress.pem, 120, () => now);
    const first = signer.token('workout', { scope: ['occurrences.read'] });
    expect(signer.token('workout', { scope: ['occurrences.read'] })).toBe(first);
    now += 91_000;
    expect(signer.token('workout', { scope: ['occurrences.read'] })).not.toBe(first);
  });
  it('rejects wrong audience, expired, unsigned and missing tokens', async () => {
    const signer = new InternalSigner('gateway', gateway.pem);
    await rejects(verifier.verify(undefined), 401, 'UNAUTHENTICATED');
    await rejects(verifier.verify('Bearer ' + signer.forUser('progress', userId, ['USER'])), 401, 'UNAUTHENTICATED');
    const expired = signJwt({ privateKeyPem: gateway.pem, kid: 'gateway', issuer: INTERNAL_ISSUER, audience: 'workout', subject: 'gateway',
      ttlSeconds: 60, scope: ['user'], actor: userId, now: () => Date.now() - 120_000 });
    await rejects(verifier.verify('Bearer ' + expired), 401, 'UNAUTHENTICATED');
    const long = signJwt({ privateKeyPem: gateway.pem, kid: 'gateway', issuer: INTERNAL_ISSUER, audience: 'workout', subject: 'gateway', ttlSeconds: 600 });
    await rejects(verifier.verify('Bearer ' + long), 401, 'UNAUTHENTICATED');
    const user = 'Bearer ' + signer.forUser('workout', userId, ['USER']);
    await rejects(verifier.verify(user.slice(0, -4) + 'AAAA'), 401, 'UNAUTHENTICATED');
  });
  it('binds each key to its service and enforces the caller scope policy', async () => {
    const impostor = signJwt({ privateKeyPem: progress.pem, kid: 'progress', issuer: INTERNAL_ISSUER, audience: 'workout', subject: 'gateway',
      ttlSeconds: 60, scope: ['user'], actor: userId });
    await rejects(verifier.verify('Bearer ' + impostor), 401, 'UNAUTHENTICATED');
    await rejects(verifier.verify('Bearer ' + new InternalSigner('stranger', stranger.pem).token('workout')), 403, 'SERVICE_FORBIDDEN');
    await rejects(verifier.verify('Bearer ' + new InternalSigner('progress', progress.pem).forUser('workout', userId, ['ADMIN'])), 403, 'SERVICE_FORBIDDEN');
    const service = 'Bearer ' + new InternalSigner('progress', progress.pem).token('workout', { scope: ['occurrences.read'] });
    expect((await verifier.verify(service, ['occurrences.read'])).userId).toBeUndefined();
    await rejects(verifier.verify(service, ['user']), 403, 'INSUFFICIENT_SCOPE');
    await rejects(verifier.verify('Bearer ' + new InternalSigner('gateway', gateway.pem).token('workout', { scope: ['user'] })), 401, 'UNAUTHENTICATED');
  });
  it('rejects malformed key sets', () => {
    expect(() => staticKeys({ keys: [] })).toThrow();
    expect(() => staticKeys({ keys: [gateway.jwk, gateway.jwk] })).toThrow();
    expect(() => staticKeys({ keys: [{ ...gateway.jwk, kid: 'Bad Kid' }] })).toThrow();
  });
});
