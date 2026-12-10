import { readFileSync } from 'node:fs';
import { createPublicKey } from 'node:crypto';
import { decodeJwt, JwtError, signJwt, verifyJwt, type Jwk, type Jwks, type KeyResolver } from './jwt.js';
import { INTERNAL_ISSUER, INTERNAL_TOKEN_MAX_LIFETIME_SECONDS, callerFrom, type InternalCaller } from './internal-jwt.guard.js';

/**
 * Internal JWT between services (ADR 0029, T68).
 *
 * Every calling service signs with its own RSA key whose `kid` is the service name.
 * The receiving service trusts a static JWKS of those public keys and a policy, kept
 * in code, of which scopes each caller may present. Authorization no longer depends on
 * TLS client-certificate fingerprints.
 *
 * Scopes: `user` (the call acts for a verified user, `act.sub`), `admin` (that user is
 * an ADMIN), plus operation scopes such as `refs.read` for service-to-service reads.
 */
export type CallerPolicy = Readonly<Record<string, readonly string[]>>;

export class InternalAuthError extends Error {
  constructor(readonly status: 401 | 403 | 503, readonly code: string) {
    super(code);
    this.name = 'InternalAuthError';
  }
}

const SERVICE = /^[a-z][a-z0-9-]{1,31}$/;
const SCOPE = /^[a-z][a-z0-9.:-]{0,63}$/;

/** Builds a key resolver from a static JWKS; each key's `kid` names the service that owns it. */
export function staticKeys(jwks: Jwks): KeyResolver {
  if (!jwks || !Array.isArray(jwks.keys) || !jwks.keys.length || jwks.keys.length > 32) throw new Error('Invalid internal JWKS');
  const keys = new Map<string, Jwk>();
  for (const key of jwks.keys) {
    if (!key || typeof key.kid !== 'string' || !SERVICE.test(key.kid) || key.kty !== 'RSA' || keys.has(key.kid)) throw new Error('Invalid internal JWKS key');
    const parsed = createPublicKey({ key: key as never, format: 'jwk' });
    if ((parsed.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw new Error('Internal JWKS key must be RSA >= 2048 bits');
    keys.set(key.kid, key);
  }
  return async kid => keys.get(kid);
}

export function loadInternalKeys(file = process.env.SMARTGYM_INTERNAL_JWKS_FILE): KeyResolver {
  if (!file) throw new Error('SMARTGYM_INTERNAL_JWKS_FILE is required');
  return staticKeys(JSON.parse(readFileSync(file, 'utf8')) as Jwks);
}

export class InternalVerifier {
  constructor(private readonly audience: string, private readonly policy: CallerPolicy, private readonly resolveKey: KeyResolver) {
    if (!SERVICE.test(audience)) throw new Error('Invalid internal audience');
  }

  static fromEnv(audience: string, policy: CallerPolicy): InternalVerifier {
    return new InternalVerifier(audience, policy, loadInternalKeys());
  }

  /** Verifies `Authorization: Bearer <internal JWT>` and that the caller holds every `required` scope. */
  async verify(authorization: unknown, required: readonly string[] = []): Promise<InternalCaller> {
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) throw new InternalAuthError(401, 'UNAUTHENTICATED');
    const token = authorization.slice(7);
    let caller: InternalCaller;
    try {
      const claims = await verifyJwt(token, this.resolveKey, {
        issuer: INTERNAL_ISSUER, audience: this.audience, maxLifetimeSeconds: INTERNAL_TOKEN_MAX_LIFETIME_SECONDS,
      });
      // A key only speaks for the service it was issued to.
      if (decodeJwt(token).kid !== claims.sub) throw new JwtError('CLAIMS');
      caller = callerFrom(claims);
    } catch {
      throw new InternalAuthError(401, 'UNAUTHENTICATED');
    }
    const allowed = Object.hasOwn(this.policy, caller.service) ? this.policy[caller.service] : undefined;
    if (!allowed || caller.scopes.some(scope => !allowed.includes(scope))) throw new InternalAuthError(403, 'SERVICE_FORBIDDEN');
    if (caller.scopes.includes('user') !== Boolean(caller.userId)) throw new InternalAuthError(401, 'UNAUTHENTICATED');
    if (required.some(scope => !caller.scopes.includes(scope))) throw new InternalAuthError(403, 'INSUFFICIENT_SCOPE');
    return caller;
  }
}

/** Roles of the user an internal call acts for, derived from its scopes. */
export const rolesOf = (caller: InternalCaller): string[] => caller.scopes.includes('admin') ? ['ADMIN'] : ['USER'];

export interface InternalTokenRequest { scope?: readonly string[]; actor?: string }

/** Signs internal JWTs for one service and reuses each token until 30 seconds before it expires. */
export class InternalSigner {
  private readonly cache = new Map<string, { token: string; renewAt: number }>();

  constructor(readonly service: string, private readonly privateKeyPem: string, private readonly ttlSeconds = 120, private readonly now: () => number = () => Date.now()) {
    if (!SERVICE.test(service)) throw new Error('Invalid internal service name');
    if (ttlSeconds < 31 || ttlSeconds > INTERNAL_TOKEN_MAX_LIFETIME_SECONDS) throw new Error('Invalid internal token lifetime');
  }

  static fromEnv(service: string, file = process.env.SMARTGYM_INTERNAL_KEY_FILE): InternalSigner {
    if (!file) throw new Error('SMARTGYM_INTERNAL_KEY_FILE is required');
    return new InternalSigner(service, readFileSync(file, 'utf8'));
  }

  token(audience: string, { scope = [], actor }: InternalTokenRequest = {}): string {
    if (!SERVICE.test(audience) || scope.some(value => !SCOPE.test(value))) throw new Error('Invalid internal token request');
    const scopes = [...new Set(scope)].sort();
    const key = audience + '|' + scopes.join(' ') + '|' + (actor ?? '');
    const cached = this.cache.get(key);
    if (cached && cached.renewAt > this.now()) return cached.token;
    const token = signJwt({ privateKeyPem: this.privateKeyPem, kid: this.service, issuer: INTERNAL_ISSUER, audience,
      subject: this.service, ttlSeconds: this.ttlSeconds, scope: scopes, actor, now: this.now });
    if (this.cache.size >= 1000) this.cache.clear();
    this.cache.set(key, { token, renewAt: this.now() + (this.ttlSeconds - 30) * 1000 });
    return token;
  }

  /** Token for a call made on behalf of a verified user with the given roles. */
  forUser(audience: string, userId: string, roles: readonly string[]): string {
    return this.token(audience, { actor: userId, scope: roles.includes('ADMIN') ? ['user', 'admin'] : ['user'] });
  }
}
