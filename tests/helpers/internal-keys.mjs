// Internal JWT keys for integration tests (ADR 0029, T68). Each caller gets its own RSA key
// whose kid is the service name; every service trusts the shared JWKS file.
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { InternalSigner, InternalVerifier, loadInternalKeys } from '../../backend/libs/common/dist/index.js';

export const INTERNAL_CALLERS = ['gateway', 'workout', 'progress', 'notification', 'chat', 'intruder'];

export async function createInternalKeys(services = INTERNAL_CALLERS) {
  const directory = await mkdtemp(join(tmpdir(), 'smartgym-internal-'));
  const keys = [], pems = {};
  for (const service of services) {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    pems[service] = privateKey.export({ type: 'pkcs8', format: 'pem' });
    await writeFile(join(directory, service + '.key'), pems[service], { mode: 0o600 });
    keys.push({ ...publicKey.export({ format: 'jwk' }), kid: service, alg: 'RS256', use: 'sig' });
  }
  const jwksFile = join(directory, 'internal-jwks.json');
  await writeFile(jwksFile, JSON.stringify({ keys }));
  const signers = Object.fromEntries(services.map(service => [service, new InternalSigner(service, pems[service])]));
  return {
    directory, jwksFile,
    keyFile: service => join(directory, service + '.key'),
    /** Env for a service that verifies internal tokens and, when `signer` is given, signs its own. */
    env: signer => ({ SMARTGYM_INTERNAL_JWKS_FILE: jwksFile, ...(signer ? { SMARTGYM_INTERNAL_KEY_FILE: join(directory, signer + '.key') } : {}) }),
    signer: service => signers[service],
    /** Verifier for an in-process service under test. */
    verifier: (audience, policy) => new InternalVerifier(audience, policy, loadInternalKeys(jwksFile)),
    pemOf: service => pems[service],
    /** Gateway token for a user call, as the Gateway BFF mints it. */
    user: (audience, userId, role = 'USER') => signers.gateway.forUser(audience, userId, [role]),
    stop: () => rm(directory, { recursive: true, force: true }),
  };
}

/** For in-process Gateway BFF handlers: provides the Gateway signing key through the environment. */
export async function useGatewayKey(cleanup) {
  const internal = await createInternalKeys(['gateway']);
  process.env.SMARTGYM_INTERNAL_KEY_FILE = internal.keyFile('gateway');
  cleanup(async () => { delete process.env.SMARTGYM_INTERNAL_KEY_FILE; await internal.stop(); });
  return internal;
}

/** Claims of an `Authorization: Bearer <internal JWT>` header, without verifying it. */
export const internalClaims = authorization => JSON.parse(Buffer.from(String(authorization).slice(7).split('.')[1], 'base64url').toString('utf8'));
