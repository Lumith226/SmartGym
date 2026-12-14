import { context, propagation } from '@opentelemetry/api';
import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import type { RateLimiter } from '@smartgym/common';
import { Database, SqlClient } from '../../database.js';
import { hashPassword, verifyPassword, isLegacyPasswordHash, hashSecret, opaqueSecret, IdentityKeys } from './crypto.js';
import { correlationId } from '../../request-context.js';
import { deletionGraceMs, deletionSteps } from './deletion-saga.js';

const DAY = 86400000;
const REFRESH_TTL = 7 * DAY;
// A token rotated this recently is a concurrent refresh, not a replay: deny without revoking the family.
const ROTATION_GRACE_MS = 10000;
const REFRESH_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export interface TokenPair { profile: ReturnType<Identity['profileOf']>; accessToken: string; refreshToken: string }

/** Gmail ignores dots, "+tag" and googlemail.com, so those spellings are one mailbox: one account. */
export function canonicalEmail(raw: string): string {
  const email = raw.trim().toLowerCase(), at = email.lastIndexOf('@');
  if (at < 1) return email;
  const domain = email.slice(at + 1);
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return email;
  const local = email.slice(0, at).split('+')[0].replace(/\./g, '');
  return local ? local + '@gmail.com' : email;
}
export function denied(code: string, status: number): never { throw new HttpException({ code }, status); }
type User = Record<string, unknown> & { id: string; email: string; display_name: string; time_zone: string;
  role: string; status: string; email_normalized: string; google_subject: string | null;
  email_verified_at: Date | null; deleted_at?: Date | null; created_at: Date; version: number };
type Action = Record<string, unknown> & { id: string; user_id: string; purpose: string; encrypted_delivery_secret: string | null;
  expires_at: Date; used_at: Date | null; superseded_at: Date | null };
export interface IdentityOptions {
  keys: IdentityKeys; webOrigin: string; now?: () => Date;
  /** Shared limiter (Redis, T69); defaults to one per process. */
  limiter?: RateLimiter;
}
const LIMIT_WINDOW_MS = 15 * 60 * 1000;
class DatabaseRateLimiter implements RateLimiter {
  constructor(private readonly database: Database, private readonly now: () => number) {}
  async hit(key: string, max: number, windowMs: number) {
    const now = new Date(this.now());
    return this.database.transaction(async client => {
      const existing = (await client.query<{ window_started_at: Date; hits: number }>(
        'SELECT window_started_at,hits FROM identity_rate_limits WHERE bucket_hash=$1 FOR UPDATE', [key],
      )).rows[0];
      const expired = !existing || new Date(existing.window_started_at).getTime() + windowMs <= now.getTime();
      const hits = expired ? 1 : Number(existing.hits) + 1;
      const started = expired ? now : existing.window_started_at;
      await client.query(`INSERT INTO identity_rate_limits(bucket_hash,window_started_at,hits) VALUES($1,$2,$3)
        ON CONFLICT(bucket_hash) DO UPDATE SET window_started_at=EXCLUDED.window_started_at,hits=EXCLUDED.hits`, [key, started, hits]);
      return { allowed: hits <= max, hits, retryAfterSeconds: Math.max(1, Math.ceil((new Date(started).getTime() + windowMs - now.getTime()) / 1000)) };
    });
  }
}

export class Identity {
  private readonly dummy: Promise<string>;
  private readonly limiter: RateLimiter;
  readonly now: () => Date;
  constructor(readonly database: Database, readonly options: IdentityOptions) {
    this.now = options.now ?? (() => new Date());
    this.limiter = options.limiter ?? new DatabaseRateLimiter(database, () => this.now().getTime());
    this.dummy = hashPassword(opaqueSecret());
  }
  async initialize() { await this.dummy; }
  profileOf(user: User) { return this.profile(user); }
  private profile(user: User) {
    return { id: user.id, email: user.email, displayName: user.display_name, timeZone: user.time_zone,
      roles: [user.role], emailVerified: !!user.email_verified_at, createdAt: new Date(user.created_at).toISOString() };
  }
  private adminUserView(user: User) {
    return {
      id: user.id, email: user.email, displayName: user.display_name, timeZone: user.time_zone,
      role: user.role as 'USER' | 'ADMIN', status: user.status as 'PENDING' | 'ACTIVE' | 'DISABLED',
      emailVerified: !!user.email_verified_at, version: Number(user.version),
      deletedAt: user.deleted_at ? new Date(user.deleted_at).toISOString() : null,
      createdAt: new Date(user.created_at).toISOString(), updatedAt: new Date(user.updated_at as string | Date).toISOString(),
      // Latest sign-in or session refresh; only the list query selects it.
      lastActiveAt: (user as { last_active_at?: string | Date | null }).last_active_at
        ? new Date((user as { last_active_at?: string | Date }).last_active_at!).toISOString() : null,
    };
  }
  async limit(scope: string, identifier: string, max: number) {
    // 15-minute window per bucket in Redis, shared by all replicas (T69). The bucket name is an HMAC,
    // so no raw email or address is stored. Without Redis the limiter fails closed: these limits protect accounts.
    const bucket = this.options.keys.bucket(scope + ':' + identifier);
    let result;
    try { result = await this.limiter.hit(bucket, max, LIMIT_WINDOW_MS); } catch { denied('SERVICE_UNAVAILABLE', 503); }
    if (!result.allowed) denied('RATE_LIMITED', 429);
  }
  private async audit(client: SqlClient, user: User, action: string, at: Date, actor: string | null = user.id) {
    await client.query('INSERT INTO identity_audit(id,actor_id,target_user_id,action,outcome,version,at,correlation_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [randomUUID(), actor, user.id, action, 'SUCCESS', user.version, at, correlationId()]);
  }
  private async createAction(client: SqlClient, userId: string, purpose: string, now: Date) {
    await client.query(`UPDATE email_actions SET superseded_at=$3,encrypted_delivery_secret=NULL
      WHERE user_id=$1 AND purpose=$2 AND used_at IS NULL AND superseded_at IS NULL`, [userId, purpose, now]);
    const id = randomUUID(), token = opaqueSecret(), expires = new Date(now.getTime() + (purpose === 'VERIFY_EMAIL' ? DAY : 30 * 60000));
    const encrypted = this.options.keys.encrypt(token, id + ':' + purpose);
    await client.query(`INSERT INTO email_actions(id,user_id,purpose,token_hash,encrypted_delivery_secret,expires_at,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7)`, [id, userId, purpose, hashSecret(token), encrypted, expires, now]);
    const eventId = randomUUID(), requestId = correlationId();
    const envelope = { id: eventId, type: 'identity.email-action.requested.v1', producer: 'identity', schemaVersion: 1,
      aggregateId: id, aggregateVersion: 1, occurredAt: now.toISOString(), correlationId: requestId,
      data: { deliveryRef: id, purpose, expiresAt: expires.toISOString() } };
    const traceHeaders: Record<string, string> = {};
    propagation.inject(context.active(), traceHeaders);
    await client.query(`INSERT INTO outbox_events(event_id,type,schema_version,aggregate_id,aggregate_version,occurred_at,correlation_id,payload,available_at,traceparent)
      VALUES($1,$2,1,$3,1,$4,$5,$6::jsonb,$4,$7)`, [eventId, envelope.type, id, now, requestId, JSON.stringify(envelope), traceHeaders.traceparent ?? null]);
  }
  async register(body: Record<string, string>) {
    const email = body.email.toLowerCase(), key = canonicalEmail(email), encoded = await hashPassword(body.password), now = this.now();
    await this.database.transaction(async client => {
      // A new account starts PENDING (email_verified_at = NULL) and cannot log in until the email is verified.
      const inserted = await client.query<User>(`INSERT INTO users(id,email,email_normalized,display_name,created_at,updated_at)
        VALUES($1,$2,$5,$3,$4,$4) ON CONFLICT(email_normalized) DO NOTHING RETURNING *`, [randomUUID(), email, body.displayName.trim(), now, key]);
      const user = inserted.rows[0];
      if (!user) {
        const existing = (await client.query<User>('SELECT * FROM users WHERE email_normalized=$1 FOR UPDATE', [key])).rows[0];
        if (existing && !existing.deleted_at && existing.status !== 'DISABLED')
          await this.createAction(client, existing.id, !existing.email_verified_at ? 'VERIFY_EMAIL' : 'RESET_PASSWORD', now);
        return;
      }
      await client.query('INSERT INTO credentials(user_id,password_hash,password_changed_at) VALUES($1,$2,$3)', [user.id, encoded, now]);
      await this.createAction(client, user.id, 'VERIFY_EMAIL', now);
      await this.audit(client, user, 'REGISTER', now);
    });
  }
  async requestEmail(email: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD') {
    await this.database.transaction(async client => {
      const { rows } = await client.query<User>('SELECT * FROM users WHERE email_normalized=$1 FOR UPDATE', [canonicalEmail(email)]);
      const user = rows[0];
      if (!user || user.status === 'DISABLED' || (purpose === 'VERIFY_EMAIL' && !!user.email_verified_at)) return;
      await this.createAction(client, user.id, purpose, this.now());
    });
  }
  async consume(token: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD', password?: string) {
    const tokenHash = hashSecret(token);
    const candidate = (await this.database.query<Action>('SELECT * FROM email_actions WHERE token_hash=$1 AND purpose=$2', [tokenHash, purpose])).rows[0];
    if (!candidate) denied('ACTION_EXPIRED', 410);
    const encoded = password === undefined ? undefined : await hashPassword(password);
    await this.database.transaction(async client => {
      // All operations lock user before action/session, including reset, login and role changes.
      const user = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [candidate.user_id])).rows[0];
      const action = (await client.query<Action>('SELECT * FROM email_actions WHERE id=$1 FOR UPDATE', [candidate.id])).rows[0];
      const now = this.now();
      if (!user || user.status === 'DISABLED' || !action || action.used_at || action.superseded_at ||
        new Date(action.expires_at) <= now || (purpose === 'VERIFY_EMAIL' && !!user.email_verified_at)) denied('ACTION_EXPIRED', 410);
      await client.query('UPDATE email_actions SET used_at=$2,encrypted_delivery_secret=NULL WHERE id=$1', [action.id, now]);
      if (purpose === 'VERIFY_EMAIL') {
        await client.query("UPDATE users SET status='ACTIVE',email_verified_at=$2,updated_at=$2,version=version+1 WHERE id=$1", [user.id, now]);
      } else {
        await client.query('UPDATE credentials SET password_hash=$2,password_changed_at=$3,credential_version=credential_version+1 WHERE user_id=$1', [user.id, encoded, now]);
        await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [user.id, now]);
        await client.query('UPDATE users SET updated_at=$2,version=version+1 WHERE id=$1', [user.id, now]);
      }
      user.version++;
      await this.audit(client, user, purpose, now);
    });
  }
  async login(body: Record<string, string>, previous?: string) {
    const row = (await this.database.query<User & { password_hash: string | null; credential_version: number }>(
      'SELECT u.*,c.password_hash,c.credential_version FROM users u JOIN credentials c ON c.user_id=u.id WHERE email_normalized=$1', [canonicalEmail(body.email)])).rows[0];
    const valid = await verifyPassword(body.password, row?.password_hash ?? await this.dummy);
    if (!row?.password_hash || !valid) denied('INVALID_CREDENTIALS', 401);
    const upgradedHash = isLegacyPasswordHash(row.password_hash) ? await hashPassword(body.password) : undefined;
    return this.database.transaction(async client => {
      const user = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [row.id])).rows[0];
      const current = (await client.query<{ credential_version: number }>('SELECT credential_version FROM credentials WHERE user_id=$1', [row.id])).rows[0];
      if (current.credential_version !== row.credential_version || user.status === 'DISABLED') denied('INVALID_CREDENTIALS', 401);
      // Only after the password is proven, so the answer does not reveal which emails exist.
      if (!user.email_verified_at) denied('EMAIL_UNVERIFIED', 403);
      if (upgradedHash) await client.query('UPDATE credentials SET password_hash=$2 WHERE user_id=$1 AND password_hash=$3', [row.id, upgradedHash, row.password_hash]);
      return this.openSession(client, user, current.credential_version, 'LOGIN', previous);
    });
  }
  async loginWithGoogle(body: Record<string, string>, previous?: string) {
    const email = body.email.toLowerCase(), key = canonicalEmail(email), now = this.now();
    return this.database.transaction(async client => {
      const inserted = await client.query<User>(`INSERT INTO users(id,email,email_normalized,display_name,google_subject,status,email_verified_at,created_at,updated_at)
        VALUES($1,$2,$6,$3,$4,'ACTIVE',$5,$5,$5) ON CONFLICT DO NOTHING RETURNING *`,
      [randomUUID(), email, body.displayName.trim(), body.subject, now, key]);
      const created = inserted.rows[0];
      if (created) {
        await client.query('INSERT INTO credentials(user_id,password_changed_at) VALUES($1,$2)', [created.id, now]);
        await this.audit(client, created, 'REGISTER_GOOGLE', now);
        return this.openSession(client, created, 1, 'LOGIN_GOOGLE', previous);
      }
      // The Google subject never changes, so it finds the account even after the user changed their Google email.
      let user = (await client.query<User>('SELECT * FROM users WHERE google_subject=$1 FOR UPDATE', [body.subject])).rows[0];
      if (!user) {
        // The mTLS-only endpoint receives an authoritative Google email verified by the BFF.
        user = (await client.query<User>('SELECT * FROM users WHERE email_normalized=$1 FOR UPDATE', [key])).rows[0];
      }
      if (!user || user.status === 'DISABLED') denied('INVALID_CREDENTIALS', 401);
      if (user.google_subject && user.google_subject !== body.subject) denied('GOOGLE_EMAIL_EXISTS', 409);
      if (!user.google_subject || !user.email_verified_at || user.status !== 'ACTIVE') {
        // Whoever registered this address with a password never proved they own it: the real owner arriving
        // through Google takes the account over, so that password and every session it opened are dropped.
        if (!user.email_verified_at) {
          await client.query('UPDATE credentials SET password_hash=NULL,credential_version=credential_version+1,password_changed_at=$2 WHERE user_id=$1', [user.id, now]);
          await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [user.id, now]);
          await client.query("UPDATE email_actions SET superseded_at=$2,encrypted_delivery_secret=NULL WHERE user_id=$1 AND used_at IS NULL AND superseded_at IS NULL", [user.id, now]);
        }
        user = (await client.query<User>(`UPDATE users SET google_subject=coalesce(google_subject,$2), status='ACTIVE', email_verified_at=coalesce(email_verified_at,$3), updated_at=$3, version=version+1
          WHERE id=$1 RETURNING *`, [user.id, body.subject, now])).rows[0];
        await this.audit(client, user, 'LINK_GOOGLE', now);
      }
      const current = (await client.query<{ credential_version: number }>('SELECT credential_version FROM credentials WHERE user_id=$1', [user.id])).rows[0];
      return this.openSession(client, user, current.credential_version, 'LOGIN_GOOGLE', previous);
    }).catch((error: unknown) => {
      // Two callbacks can race for the same subject while locking different emails.
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505' &&
          'constraint' in error && error.constraint === 'users_google_subject_key') denied('GOOGLE_EMAIL_EXISTS', 409);
      throw error;
    });
  }
  private async openSession(client: SqlClient, user: User, version: number, action: string, previous?: string): Promise<TokenPair> {
    const now = this.now();
    // Signing in again from the same browser retires the family that browser held.
    if (previous && REFRESH_TOKEN.test(previous)) {
      await client.query(`UPDATE refresh_tokens SET revoked_at=$3 WHERE user_id=$1 AND revoked_at IS NULL
        AND family_id=(SELECT family_id FROM refresh_tokens WHERE token_hash=$2 AND user_id=$1)`, [user.id, hashSecret(previous), now]);
    }
    const pair = await this.issueTokens(client, user, version, randomUUID(), now);
    await this.audit(client, user, action, now);
    return pair;
  }
  private async issueTokens(client: SqlClient, user: User, version: number, familyId: string, now: Date) {
    const refreshToken = opaqueSecret(), id = randomUUID();
    await client.query(`INSERT INTO refresh_tokens(id,user_id,family_id,token_hash,credential_version,expires_at,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7)`, [id, user.id, familyId, hashSecret(refreshToken), version, new Date(now.getTime() + REFRESH_TTL), now]);
    const access = this.options.keys.accessToken(user.id, user.role, version, familyId, now);
    return { id, profile: this.profile(user), accessToken: access.token, refreshToken };
  }
  /** Rotates a refresh token. A replayed, already-rotated token revokes its whole family (ADR 0029). */
  async refresh(raw: string | undefined): Promise<TokenPair> {
    if (!raw || !REFRESH_TOKEN.test(raw)) denied('UNAUTHENTICATED', 401);
    const hash = hashSecret(raw);
    const candidate = (await this.database.query<{ user_id: string }>('SELECT user_id FROM refresh_tokens WHERE token_hash=$1', [hash])).rows[0];
    if (!candidate) denied('UNAUTHENTICATED', 401);
    let reused = false;
    const result = await this.database.transaction(async client => {
      const user = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [candidate.user_id])).rows[0];
      const token = (await client.query<{ id: string; family_id: string; credential_version: number; expires_at: Date; revoked_at: Date | null; replaced_by: string | null }>(
        'SELECT * FROM refresh_tokens WHERE token_hash=$1 AND user_id=$2 FOR UPDATE', [hash, candidate.user_id])).rows[0];
      const now = this.now();
      if (!user || !token) return null;
      if (token.revoked_at) {
        // Only a rotated token proves theft on replay; a token revoked by logout/family revoke just fails.
        const concurrent = now.getTime() - new Date(token.revoked_at).getTime() < ROTATION_GRACE_MS;
        if (token.replaced_by && !concurrent) {
          await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE family_id=$1 AND revoked_at IS NULL', [token.family_id, now]);
          await this.audit(client, user, 'REFRESH_REUSED', now, null);
          reused = true;
        }
        return null;
      }
      const current = (await client.query<{ credential_version: number }>('SELECT credential_version FROM credentials WHERE user_id=$1', [user.id])).rows[0];
      if (new Date(token.expires_at) <= now || user.status === 'DISABLED' ||
        !current || current.credential_version !== token.credential_version) return null;
      const next = await this.issueTokens(client, user, token.credential_version, token.family_id, now);
      await client.query('UPDATE refresh_tokens SET revoked_at=$2,replaced_by=$3 WHERE id=$1', [token.id, now, next.id]);
      return next;
    });
    if (!result) denied(reused ? 'REFRESH_REUSED' : 'UNAUTHENTICATED', 401);
    return result;
  }
  private async session<T>(token: string | undefined, action: (client: SqlClient, user: User, expires: Date) => Promise<T>): Promise<T> {
    const claims = token ? this.options.keys.verifyAccess(token, this.now()) : undefined;
    if (!claims) denied('UNAUTHENTICATED', 401);
    return this.database.transaction(async client => {
      const user = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [claims.sub])).rows[0];
      const current = (await client.query<{ credential_version: number }>('SELECT credential_version FROM credentials WHERE user_id=$1', [claims.sub])).rows[0];
      // The family must still hold an unrevoked token, so logout, password change and role change take effect at once.
      const alive = (await client.query('SELECT 1 FROM refresh_tokens WHERE family_id=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>$3 LIMIT 1',
        [claims.sid, claims.sub, this.now()])).rows.length > 0;
      if (!user || user.status === 'DISABLED' || !current || current.credential_version !== claims.cv ||
        user.role !== claims.roles[0] || !alive) denied('UNAUTHENTICATED', 401);
      return action(client, user, new Date(claims.exp * 1000));
    });
  }
  getMe(handle?: string) { return this.session(handle, async (_client, user) => this.profile(user)); }
  introspect(handle: string) { return this.session(handle, async (_client, user, expires) => this.options.keys.assertion(user.id, user.role, this.now(), expires)); }
  updateMe(handle: string | undefined, body: Record<string, string>, expectedVersion?: number) {
    return this.session(handle, async (client, user) => {
      if (expectedVersion !== undefined && Number(user.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      const now = this.now();
      const updated = (await client.query<User>(`UPDATE users SET display_name=coalesce($2,display_name),time_zone=coalesce($3,time_zone),updated_at=$4,version=version+1 WHERE id=$1 RETURNING *`,
        [user.id, body.displayName?.trim() ?? null, body.timeZone ?? null, now])).rows[0];
      await this.audit(client, updated, 'PROFILE_UPDATED', now);
      return this.profile(updated);
    });
  }
  async changePassword(handle: string | undefined, currentPassword: string, newPassword: string) {
    const owner = await this.session(handle, async (client, user) => {
      const cred = (await client.query<{ password_hash: string | null; credential_version: number }>(
        'SELECT password_hash, credential_version FROM credentials WHERE user_id=$1', [user.id])).rows[0];
      return { userId: user.id, passwordHash: cred?.password_hash ?? null, credentialVersion: cred?.credential_version ?? 1 };
    });
    const valid = await verifyPassword(currentPassword, owner.passwordHash ?? await this.dummy);
    if (!owner.passwordHash || !valid) denied('INVALID_CREDENTIALS', 401);
    const encoded = await hashPassword(newPassword);
    return this.session(handle, async (client, user) => {
      const current = (await client.query<{ credential_version: number }>(
        'SELECT credential_version FROM credentials WHERE user_id=$1 FOR UPDATE', [user.id])).rows[0];
      if (!current || current.credential_version !== owner.credentialVersion) denied('INVALID_CREDENTIALS', 401);
      const now = this.now();
      const nextCredVersion = current.credential_version + 1;
      await client.query('UPDATE credentials SET password_hash=$2,password_changed_at=$3,credential_version=$4 WHERE user_id=$1',
        [user.id, encoded, now, nextCredVersion]);
      await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [user.id, now]);
      const updated = (await client.query<User>('UPDATE users SET updated_at=$2,version=version+1 WHERE id=$1 RETURNING *', [user.id, now])).rows[0];
      return this.openSession(client, updated, nextCredVersion, 'PASSWORD_CHANGED');
    });
  }
  /**
   * The signed-in user deletes their own account: same effect as an admin delete (locked at once, every session
   * revoked, data purged by the T72 saga after the grace period). Confirmed with the password, or with the
   * account email when it only signs in with Google.
   */
  async deleteSelf(handle: string | undefined, confirmation: string) {
    const owner = await this.session(handle, async (client, user) => {
      const cred = (await client.query<{ password_hash: string | null }>('SELECT password_hash FROM credentials WHERE user_id=$1', [user.id])).rows[0];
      return { email: user.email, passwordHash: cred?.password_hash ?? null };
    });
    const valid = owner.passwordHash
      ? await verifyPassword(confirmation, owner.passwordHash)
      : (await verifyPassword(confirmation, await this.dummy), confirmation.trim().toLowerCase() === owner.email.toLowerCase());
    if (!valid) denied('INVALID_CREDENTIALS', 401);
    await this.session(handle, async (client, user) => {
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [user.id])).rows[0];
      if (!target || target.deleted_at) return;
      if (target.role === 'ADMIN') {
        const admins = await client.query("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL");
        if (admins.rows.length <= 1) denied('LAST_ADMIN', 409);
      }
      const now = this.now();
      const updated = (await client.query<User>(
        "UPDATE users SET deleted_at=$2,status='DISABLED',version=version+1,updated_at=$2 WHERE id=$1 RETURNING *", [user.id, now])).rows[0];
      await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [user.id, now]);
      await this.audit(client, updated, 'ACCOUNT_DELETED', now);
      await client.query(`INSERT INTO account_deletions(user_id,requested_by,status,steps,next_attempt_at)
        VALUES($1,$1,'SCHEDULED',$2,$3) ON CONFLICT(user_id) DO UPDATE SET requested_by=EXCLUDED.requested_by,status='SCHEDULED',
        steps=EXCLUDED.steps,attempts=0,next_attempt_at=EXCLUDED.next_attempt_at,lease_until=NULL,last_error=NULL,completed_at=NULL,updated_at=now()`,
        [user.id, JSON.stringify(deletionSteps()), new Date(now.getTime() + deletionGraceMs())]);
    });
  }
  async listUsers(handle: string | undefined, query: { q?: string; role?: string; status?: string; includeDeleted?: boolean; sort?: string; limit?: number; offset?: number }) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const where: string[] = [];
      const params: unknown[] = [];
      if (!query.includeDeleted) where.push('deleted_at IS NULL');
      if (query.q && query.q.trim()) {
        params.push(`%${query.q.trim().toLowerCase()}%`);
        where.push(`(email_normalized LIKE $${params.length} OR lower(display_name) LIKE $${params.length})`);
      }
      if (query.role && ['USER', 'ADMIN'].includes(query.role)) {
        params.push(query.role);
        where.push(`role = $${params.length}`);
      }
      if (query.status && ['PENDING', 'ACTIVE', 'DISABLED'].includes(query.status)) {
        params.push(query.status);
        where.push(`status = $${params.length}`);
      }
      const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
      const orderBy = query.sort === 'created_asc' ? 'created_at ASC, id ASC'
        : query.sort === 'email_asc' ? 'email_normalized ASC, id ASC'
        : 'created_at DESC, id DESC';
      const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
      const offset = Math.max(Number(query.offset) || 0, 0);
      const totalRow = (await client.query<{ total: string }>(`SELECT count(*)::text AS total FROM users ${clause}`, params)).rows[0];
      const rows = (await client.query<User>(
        `SELECT *,(SELECT max(t.created_at) FROM refresh_tokens t WHERE t.user_id=users.id) AS last_active_at FROM users ${clause} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset])).rows;
      return { items: rows.map(row => this.adminUserView(row)), total: Number(totalRow?.total ?? 0), limit, offset };
    });
  }
  async createUserByAdmin(handle: string | undefined, body: Record<string, string>) {
    const email = body.email.toLowerCase(), key = canonicalEmail(email);
    const encoded = await hashPassword(body.password);
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const now = this.now();
      const role = body.role === 'ADMIN' ? 'ADMIN' : 'USER';
      const timeZone = body.timeZone ?? 'Asia/Ho_Chi_Minh';
      const inserted = await client.query<User>(
        `INSERT INTO users(id,email,email_normalized,display_name,time_zone,role,status,email_verified_at,created_at,updated_at)
         VALUES($1,$2,$7,$3,$4,$5,'ACTIVE',$6,$6,$6) ON CONFLICT(email_normalized) DO NOTHING RETURNING *`,
        [randomUUID(), email, body.displayName.trim(), timeZone, role, now, key]);
      const created = inserted.rows[0];
      if (!created) denied('EMAIL_EXISTS', 409);
      await client.query('INSERT INTO credentials(user_id,password_hash,password_changed_at) VALUES($1,$2,$3)', [created.id, encoded, now]);
      await this.audit(client, created, 'ADMIN_USER_CREATED', now, actor.id);
      return this.adminUserView(created);
    });
  }
  async updateUserByAdmin(handle: string | undefined, targetUserId: string, body: Record<string, string>, expectedVersion?: number) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (!target || target.deleted_at) denied('NOT_FOUND', 404);
      if (expectedVersion !== undefined && Number(target.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      const now = this.now();
      const updated = (await client.query<User>(
        `UPDATE users SET display_name=coalesce($2,display_name),time_zone=coalesce($3,time_zone),updated_at=$4,version=version+1 WHERE id=$1 RETURNING *`,
        [targetUserId, body.displayName?.trim() ?? null, body.timeZone ?? null, now])).rows[0];
      await this.audit(client, updated, 'ADMIN_USER_UPDATED', now, actor.id);
      return this.adminUserView(updated);
    });
  }
  async deleteUserByAdmin(handle: string | undefined, targetUserId: string, expectedVersion?: number) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      if (actor.id === targetUserId) denied('CANNOT_DELETE_SELF', 409);
      await client.query('SELECT pg_advisory_xact_lock(74002)');
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (!target) denied('NOT_FOUND', 404);
      if (expectedVersion !== undefined && Number(target.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      if (target.deleted_at) return this.adminUserView(target);
      if (target.role === 'ADMIN' && target.status === 'ACTIVE') {
        const admins = await client.query("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL");
        if (admins.rows.length <= 1) denied('LAST_ADMIN', 409);
      }
      const now = this.now();
      const updated = (await client.query<User>(
        "UPDATE users SET deleted_at=$2,status='DISABLED',version=version+1,updated_at=$2 WHERE id=$1 RETURNING *",
        [targetUserId, now])).rows[0];
      await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [targetUserId, now]);
      await this.audit(client, updated, 'ADMIN_USER_DELETED', now, actor.id);
      // T72: data in other services is purged by the deletion saga once the grace period ends.
      await client.query(`INSERT INTO account_deletions(user_id,requested_by,status,steps,next_attempt_at)
        VALUES($1,$2,'SCHEDULED',$3,$4) ON CONFLICT(user_id) DO UPDATE SET requested_by=EXCLUDED.requested_by,status='SCHEDULED',
        steps=EXCLUDED.steps,attempts=0,next_attempt_at=EXCLUDED.next_attempt_at,lease_until=NULL,last_error=NULL,completed_at=NULL,updated_at=now()`,
        [targetUserId, actor.id, JSON.stringify(deletionSteps()), new Date(now.getTime() + deletionGraceMs())]);
      return this.adminUserView(updated);
    });
  }
  async restoreUserByAdmin(handle: string | undefined, targetUserId: string, expectedVersion?: number) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (!target) denied('NOT_FOUND', 404);
      if (expectedVersion !== undefined && Number(target.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      if (!target.deleted_at) return this.adminUserView(target);
      // T72: restoring is allowed until the first participant has purged data.
      const saga = (await client.query<{ status: string; steps: Record<string, string> }>(
        'SELECT status,steps FROM account_deletions WHERE user_id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (saga && (saga.status !== 'SCHEDULED' || Object.values(saga.steps).some(step => step !== 'PENDING'))) denied('DELETION_IN_PROGRESS', 409);
      if (saga) await client.query('DELETE FROM account_deletions WHERE user_id=$1', [targetUserId]);
      const now = this.now();
      const nextStatus = target.email_verified_at ? 'ACTIVE' : 'PENDING';
      const updated = (await client.query<User>(
        'UPDATE users SET deleted_at=NULL,status=$2,version=version+1,updated_at=$3 WHERE id=$1 RETURNING *',
        [targetUserId, nextStatus, now])).rows[0];
      await this.audit(client, updated, 'ADMIN_USER_RESTORED', now, actor.id);
      return this.adminUserView(updated);
    });
  }
  async listIdentityAudit(handle: string | undefined, query: { action?: string; actorId?: string; targetUserId?: string; limit?: number; offset?: number }) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const where: string[] = [];
      const params: unknown[] = [];
      if (query.action && query.action.trim()) {
        params.push(query.action.trim().toUpperCase());
        where.push(`a.action = $${params.length}`);
      }
      if (query.actorId && /^[a-f0-9-]{36}$/i.test(query.actorId)) {
        params.push(query.actorId);
        where.push(`a.actor_id = $${params.length}`);
      }
      if (query.targetUserId && /^[a-f0-9-]{36}$/i.test(query.targetUserId)) {
        params.push(query.targetUserId);
        where.push(`a.target_user_id = $${params.length}`);
      }
      const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
      const limit = Math.min(Math.max(Number(query.limit) || 30, 1), 100);
      const offset = Math.max(Number(query.offset) || 0, 0);
      const totalRow = (await client.query<{ total: string }>(`SELECT count(*)::text AS total FROM identity_audit a ${clause}`, params)).rows[0];
      const rows = (await client.query<Record<string, unknown>>(
        `SELECT a.id, a.actor_id, act.email AS actor_email, a.target_user_id, tgt.email AS target_email,
                a.action, a.outcome, a.version, a.at, a.correlation_id
         FROM identity_audit a
         LEFT JOIN users act ON act.id = a.actor_id
         LEFT JOIN users tgt ON tgt.id = a.target_user_id
         ${clause}
         ORDER BY a.at DESC, a.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset])).rows;
      return {
        items: rows.map(r => ({
          id: r.id,
          actorId: r.actor_id ?? null,
          actorEmail: r.actor_email ?? null,
          targetUserId: r.target_user_id,
          targetEmail: r.target_email ?? null,
          action: r.action,
          outcome: r.outcome,
          version: Number(r.version),
          at: new Date(r.at as string | Date).toISOString(),
          correlationId: r.correlation_id,
        })),
        total: Number(totalRow?.total ?? 0),
        limit,
        offset,
      };
    });
  }
  async setUserStatus(handle: string | undefined, targetUserId: string, status: 'ACTIVE' | 'DISABLED', expectedVersion?: number) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      if (actor.id === targetUserId && status === 'DISABLED') denied('CANNOT_LOCK_SELF', 409);
      await client.query('SELECT pg_advisory_xact_lock(74002)');
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (!target) denied('NOT_FOUND', 404);
      if (expectedVersion !== undefined && Number(target.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      if (status === 'ACTIVE' && !target.email_verified_at) denied('EMAIL_UNVERIFIED', 409);
      if (target.status === status) return this.adminUserView(target);
      if (target.role === 'ADMIN' && target.status === 'ACTIVE' && status === 'DISABLED') {
        const admins = await client.query("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE'");
        if (admins.rows.length <= 1) denied('LAST_ADMIN', 409);
      }
      const now = this.now();
      const updated = (await client.query<User>(
        'UPDATE users SET status=$2,version=version+1,updated_at=$3 WHERE id=$1 RETURNING *', [targetUserId, status, now])).rows[0];
      if (status === 'DISABLED') {
        await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [targetUserId, now]);
      }
      await this.audit(client, updated, status === 'DISABLED' ? 'USER_LOCKED' : 'USER_UNLOCKED', now, actor.id);
      return this.adminUserView(updated);
    });
  }
  async setUserRoleByAdmin(handle: string | undefined, targetUserId: string, role: 'USER' | 'ADMIN', expectedVersion?: number) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      if (actor.id === targetUserId && role === 'USER') denied('CANNOT_DEMOTE_SELF', 409);
      await client.query('SELECT pg_advisory_xact_lock(74002)');
      const target = (await client.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [targetUserId])).rows[0];
      if (!target) denied('NOT_FOUND', 404);
      if (expectedVersion !== undefined && Number(target.version) !== expectedVersion) denied('VERSION_MISMATCH', 412);
      if (target.status !== 'ACTIVE') denied('USER_NOT_ACTIVE', 409);
      if (target.role === role) return this.adminUserView(target);
      if (target.role === 'ADMIN' && role === 'USER') {
        const admins = await client.query("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE'");
        if (admins.rows.length <= 1) denied('LAST_ADMIN', 409);
      }
      const now = this.now();
      const updated = (await client.query<User>(
        'UPDATE users SET role=$2,version=version+1,updated_at=$3 WHERE id=$1 RETURNING *', [targetUserId, role, now])).rows[0];
      await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [targetUserId, now]);
      await this.audit(client, updated, 'ROLE_' + role, now, actor.id);
      return this.adminUserView(updated);
    });
  }
  async adminStats(handle: string | undefined) {
    return this.session(handle, async (client, actor) => {
      if (actor.role !== 'ADMIN') denied('FORBIDDEN', 403);
      const now = this.now();
      const row = (await client.query<Record<string, string>>(
        `SELECT
           count(*)::text AS total_users,
           count(*) FILTER (WHERE status='ACTIVE')::text AS active_users,
           count(*) FILTER (WHERE status='PENDING')::text AS pending_users,
           count(*) FILTER (WHERE status='DISABLED')::text AS disabled_users,
           count(*) FILTER (WHERE role='ADMIN')::text AS admin_users,
           count(*) FILTER (WHERE email_verified_at IS NOT NULL)::text AS verified_users,
           count(*) FILTER (WHERE created_at >= $1::timestamptz - interval '7 days')::text AS new_7d,
           count(*) FILTER (WHERE created_at >= $1::timestamptz - interval '30 days')::text AS new_30d
         FROM users`, [now])).rows[0];
      const daily = (await client.query<{ date: string; count: number }>(
        `SELECT to_char((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS date, count(*)::int AS count
        FROM users WHERE created_at >= now() - interval '366 days' GROUP BY 1 ORDER BY 1`)).rows;
      return {
        totalUsers: Number(row?.total_users ?? 0),
        activeUsers: Number(row?.active_users ?? 0),
        pendingUsers: Number(row?.pending_users ?? 0),
        disabledUsers: Number(row?.disabled_users ?? 0),
        adminUsers: Number(row?.admin_users ?? 0),
        verifiedUsers: Number(row?.verified_users ?? 0),
        newUsersLast7Days: Number(row?.new_7d ?? 0),
        newUsersLast30Days: Number(row?.new_30d ?? 0),
        daily,
      };
    });
  }
  /** Logout revokes every refresh-token family of the user (ADR 0029). */
  async logout(refreshToken?: string) {
    if (!refreshToken || !REFRESH_TOKEN.test(refreshToken)) return;
    await this.database.query(`UPDATE refresh_tokens SET revoked_at=$2 WHERE revoked_at IS NULL
      AND user_id=(SELECT user_id FROM refresh_tokens WHERE token_hash=$1)`, [hashSecret(refreshToken), this.now()]);
  }
  async resolveDelivery(id: string) {
    return this.database.transaction(async client => {
      const action = (await client.query<Action>('SELECT * FROM email_actions WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!action) denied('NOT_FOUND', 404);
      if (action.used_at || action.superseded_at || new Date(action.expires_at) <= this.now() || !action.encrypted_delivery_secret) denied('ACTION_EXPIRED', 410);
      const user = (await client.query<User>('SELECT * FROM users WHERE id=$1', [action.user_id])).rows[0];
      if (!user || user.status === 'DISABLED') denied('ACTION_EXPIRED', 410);
      const token = this.options.keys.decrypt(action.encrypted_delivery_secret!, action.id + ':' + action.purpose);
      const route = action.purpose === 'VERIFY_EMAIL' ? '/xac-minh-email' : '/dat-lai-mat-khau';
      return { deliveryRef: id, purpose: action.purpose, recipient: user.email,
        actionUrl: this.options.webOrigin + route + '#token=' + token, expiresAt: new Date(action.expires_at).toISOString() };
    });
  }
  async contact(id: string) {
    const user = (await this.database.query<User>("SELECT * FROM users WHERE id=$1 AND status='ACTIVE'", [id])).rows[0];
    if (!user || !user.email_verified_at) denied('NOT_FOUND', 404);
    return { userId: user.id, email: user.email, emailVerified: true, timeZone: user.time_zone };
  }
  async cleanup() {
    const now = this.now();
    await this.database.query('UPDATE email_actions SET encrypted_delivery_secret=NULL WHERE expires_at<=$1 AND encrypted_delivery_secret IS NOT NULL', [now]);
    await this.database.query("DELETE FROM email_actions WHERE expires_at<=$1::timestamptz-interval '7 days'", [now]);
    // Revoked tokens stay until they expire so a late replay is still recognised.
    await this.database.query("DELETE FROM refresh_tokens WHERE expires_at<=$1::timestamptz-interval '1 day'", [now]);
  }
  async setRole(id: string, role: 'USER' | 'ADMIN', actorId: string | null) {
    await this.database.transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(74002)');
      const user = (await client.query<User>("SELECT * FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE", [id])).rows[0];
      if (!user) denied('NOT_FOUND', 404);
      if (user.role === role) return;
      if (user.role === 'ADMIN' && role === 'USER') {
        const admins = await client.query("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE'");
        if (admins.rows.length <= 1) denied('LAST_ADMIN', 409);
      }
      const now = this.now();
      await client.query('UPDATE users SET role=$2,version=version+1,updated_at=$3 WHERE id=$1', [id, role, now]);
      await client.query('UPDATE refresh_tokens SET revoked_at=$2 WHERE user_id=$1 AND revoked_at IS NULL', [id, now]);
      user.version++;
      await this.audit(client, user, 'ROLE_' + role, now, actorId);
    });
  }
}
