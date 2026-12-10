// Pose internal JWT policy (ADR 0029, T68) without a database: caller, audience, scope and expiry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createInternalKeys } from '../helpers/internal-keys.mjs';
import { INTERNAL_ISSUER, signJwt } from '../../backend/libs/common/dist/index.js';
import { POSE_CALLERS, authenticatePrincipal } from '../../backend/apps/pose/dist/auth.js';

test('Pose accepts the Gateway for users and Progress only for result reads', async t => {
  const internal = await createInternalKeys(); t.after(internal.stop);
  const config = { verifier: internal.verifier('pose', POSE_CALLERS) }, owner = randomUUID();
  const as = (authorization, caller) => authenticatePrincipal({ headers: { authorization: 'Bearer ' + authorization } }, config, caller);
  const status = async (promise, expected) => assert.equal((await promise.then(() => 200, error => error.getStatus())), expected);
  const progress = internal.signer('progress').token('pose', { scope: ['user', 'results.read'], actor: owner });

  assert.deepEqual(await as(internal.user('pose', owner), 'bff'), { sub: owner, roles: ['USER'] });
  assert.deepEqual(await as(internal.user('pose', owner, 'ADMIN'), 'bff'), { sub: owner, roles: ['ADMIN'] });
  assert.equal((await as(progress, 'progress')).sub, owner);

  await status(as(progress, 'bff'), 403);
  await status(as(internal.user('pose', owner), 'progress'), 403);
  await status(as(internal.signer('progress').forUser('pose', owner, ['ADMIN']), 'bff'), 403);
  await status(as(internal.signer('intruder').forUser('pose', owner, ['USER']), 'bff'), 403);
  await status(as(internal.user('progress', owner), 'bff'), 401);
  await status(as(signJwt({ privateKeyPem: internal.pemOf('gateway'), kid: 'gateway', issuer: INTERNAL_ISSUER, audience: 'pose', subject: 'gateway',
    ttlSeconds: 60, scope: ['user'], actor: owner, now: () => Date.now() - 120000 }), 'bff'), 401);
  await status(as(signJwt({ privateKeyPem: internal.pemOf('workout'), kid: 'gateway', issuer: INTERNAL_ISSUER, audience: 'pose', subject: 'gateway',
    ttlSeconds: 60, scope: ['user'], actor: owner }), 'bff'), 401);
});
