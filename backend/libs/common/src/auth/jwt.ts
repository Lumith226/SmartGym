import { createPrivateKey, createPublicKey, randomUUID, sign, verify, type JsonWebKey, type KeyObject } from 'node:crypto';

export interface Jwk { kid: string; kty: string; alg?: string; use?: string; n: string; e: string }
export interface Jwks { keys: Jwk[] }

export interface JwtClaims {
  iss: string;
  sub: string;
  aud: string;
  iat: number;
  exp: number;
  nbf?: number;
  jti?: string;
  scope?: string;
  act?: { sub: string };
  [claim: string]: unknown;
}

export class JwtError extends Error {
  constructor(readonly reason: 'MALFORMED' | 'CLAIMS' | 'UNKNOWN_KEY' | 'SIGNATURE' | 'KEYS_UNAVAILABLE') {
    super('Token rejected: ' + reason);
    this.name = 'JwtError';
  }
}

const COMPACT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const KID = /^[A-Za-z0-9._-]{1,80}$/;
const MAX_TOKEN_LENGTH = 4096;

export interface VerifyOptions {
  issuer: string;
  audience: string;
  /** Upper bound on exp - iat in seconds. */
  maxLifetimeSeconds: number;
  clockSkewSeconds?: number;
  now?: () => number;
}

function decodePart(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
  return value as Record<string, unknown>;
}

/** Splits and checks a compact RS256 JWT without verifying the signature. */
export function decodeJwt(token: string): { kid: string; claims: JwtClaims; signingInput: string; signature: Buffer } {
  if (token.length > MAX_TOKEN_LENGTH || !COMPACT.test(token)) throw new JwtError('MALFORMED');
  const [headerPart, payloadPart, signaturePart] = token.split('.');
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = decodePart(headerPart);
    claims = decodePart(payloadPart);
  } catch {
    throw new JwtError('MALFORMED');
  }
  if (header.alg !== 'RS256' || header.typ !== 'JWT' || typeof header.kid !== 'string' || !KID.test(header.kid) ||
      Object.keys(header).some(key => !['alg', 'typ', 'kid'].includes(key))) {
    throw new JwtError('MALFORMED');
  }
  return { kid: header.kid, claims: claims as JwtClaims, signingInput: headerPart + '.' + payloadPart, signature: Buffer.from(signaturePart, 'base64url') };
}

export function checkClaims(claims: JwtClaims, { issuer, audience, maxLifetimeSeconds, clockSkewSeconds = 5, now = () => Date.now() }: VerifyOptions): void {
  const seconds = Math.floor(now() / 1000);
  const ok = claims.iss === issuer && claims.aud === audience &&
    typeof claims.sub === 'string' && claims.sub.length > 0 && claims.sub.length <= 128 &&
    Number.isSafeInteger(claims.iat) && Number.isSafeInteger(claims.exp) &&
    claims.iat <= seconds + clockSkewSeconds && claims.exp > seconds - clockSkewSeconds &&
    claims.exp > claims.iat && claims.exp - claims.iat <= maxLifetimeSeconds &&
    (claims.nbf === undefined || (Number.isSafeInteger(claims.nbf) && claims.nbf <= seconds + clockSkewSeconds));
  if (!ok) throw new JwtError('CLAIMS');
}

function publicKeyFrom(jwk: Jwk): KeyObject {
  const key = createPublicKey({ key: jwk as unknown as JsonWebKey, format: 'jwk' });
  if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw new JwtError('UNKNOWN_KEY');
  return key;
}

export type KeyResolver = (kid: string) => Promise<Jwk | undefined>;

/** Verifies an RS256 JWT: header shape, claims, then signature against the key named by `kid`. */
export async function verifyJwt(token: string, resolveKey: KeyResolver, options: VerifyOptions): Promise<JwtClaims> {
  const { kid, claims, signingInput, signature } = decodeJwt(token);
  checkClaims(claims, options);
  const jwk = await resolveKey(kid);
  if (!jwk) throw new JwtError('UNKNOWN_KEY');
  let valid = false;
  try {
    valid = verify('RSA-SHA256', Buffer.from(signingInput), publicKeyFrom(jwk), signature);
  } catch {
    valid = false;
  }
  if (!valid) throw new JwtError('SIGNATURE');
  return claims;
}

export interface SignOptions {
  privateKeyPem: string;
  kid: string;
  issuer: string;
  audience: string;
  subject: string;
  ttlSeconds: number;
  scope?: string[];
  actor?: string;
  extra?: Record<string, unknown>;
  now?: () => number;
}

/** Signs a short-lived RS256 JWT, e.g. an internal service token (ADR 0029). */
export function signJwt({ privateKeyPem, kid, issuer, audience, subject, ttlSeconds, scope, actor, extra, now = () => Date.now() }: SignOptions): string {
  const iat = Math.floor(now() / 1000);
  const claims: JwtClaims = {
    ...extra,
    iss: issuer,
    sub: subject,
    aud: audience,
    iat,
    exp: iat + ttlSeconds,
    jti: randomUUID(),
    ...(scope?.length ? { scope: scope.join(' ') } : {}),
    ...(actor ? { act: { sub: actor } } : {}),
  };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = encode({ alg: 'RS256', typ: 'JWT', kid }) + '.' + encode(claims);
  return signingInput + '.' + sign('RSA-SHA256', Buffer.from(signingInput), createPrivateKey(privateKeyPem)).toString('base64url');
}

export interface JwksCacheOptions {
  fetchJwks: () => Promise<Jwks>;
  ttlMs?: number;
  /** Minimum gap between refreshes triggered by an unknown kid, to stop key-probing floods. */
  unknownKidCooldownMs?: number;
  now?: () => number;
}

/**
 * Caches a JWKS for `ttlMs`. An unknown `kid` forces one refresh at most every
 * `unknownKidCooldownMs`, which picks up key rotation without letting forged kids
 * hammer the issuer. Concurrent refreshes share one request.
 */
export class JwksCache {
  private keys = new Map<string, Jwk>();
  private fetchedAt = -Infinity;
  private forcedAt = -Infinity;
  private inflight?: Promise<void>;
  private readonly ttlMs: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(private readonly options: JwksCacheOptions) {
    this.ttlMs = options.ttlMs ?? 300_000;
    this.cooldownMs = options.unknownKidCooldownMs ?? 30_000;
    this.now = options.now ?? (() => Date.now());
  }

  readonly resolve: KeyResolver = async kid => {
    if (this.now() - this.fetchedAt >= this.ttlMs) await this.refresh();
    let key = this.keys.get(kid);
    if (!key && this.now() - this.forcedAt >= this.cooldownMs) {
      this.forcedAt = this.now();
      await this.refresh();
      key = this.keys.get(kid);
    }
    return key;
  };

  private refresh(): Promise<void> {
    this.inflight ??= (async () => {
      try {
        const jwks = await this.options.fetchJwks();
        if (!jwks || !Array.isArray(jwks.keys) || jwks.keys.length > 20) throw new Error('bad JWKS');
        const next = new Map<string, Jwk>();
        for (const key of jwks.keys) {
          if (key && typeof key.kid === 'string' && KID.test(key.kid) && key.kty === 'RSA' && !next.has(key.kid)) next.set(key.kid, key);
        }
        this.keys = next;
        this.fetchedAt = this.now();
      } catch {
        // Keep serving the previous keys if we have any; otherwise callers see KEYS_UNAVAILABLE.
        if (!this.keys.size) throw new JwtError('KEYS_UNAVAILABLE');
      } finally {
        this.inflight = undefined;
      }
    })();
    return this.inflight;
  }
}
