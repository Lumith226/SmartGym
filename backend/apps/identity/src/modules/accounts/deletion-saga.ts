import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import { USER_PURGE_SCOPE, type InternalSigner } from '@smartgym/common';
import type { Database } from '../../database.js';

/**
 * Account-deletion saga (T72), orchestrated by Identity.
 *
 * An admin delete disables the account at once and schedules the saga after a grace period, during
 * which the account can still be restored. When due, the worker calls each participant's
 * `DELETE /internal/v1/users/{id}/data`; every service purges its own rows and answers with what it
 * removed. A step that fails stays PENDING and the whole saga retries with exponential backoff, so
 * a crash midway resumes with the remaining services. Purges are idempotent, so repeating one is safe.
 * When every participant reports PURGED, Identity scrubs its own personal data and marks the saga
 * COMPLETED. After `maxAttempts` the saga is FAILED and needs an operator.
 */
export type StepStatus = 'PENDING' | 'PURGED';
export type Participant = 'workout' | 'progress' | 'notification' | 'pose' | 'chat';
const PARTICIPANTS: readonly Participant[] = ['workout', 'progress', 'notification', 'pose', 'chat'];

export function deletionParticipants(env = process.env): Participant[] {
  const list = (env.IDENTITY_DELETION_PARTICIPANTS ?? PARTICIPANTS.join(',')).split(',').map(name => name.trim()).filter(Boolean);
  if (list.some(name => !PARTICIPANTS.includes(name as Participant))) throw new Error('Invalid IDENTITY_DELETION_PARTICIPANTS');
  return list as Participant[];
}
export const deletionSteps = (env = process.env): Record<string, StepStatus> =>
  Object.fromEntries(deletionParticipants(env).map(name => [name, 'PENDING' as const]));
export function deletionGraceMs(env = process.env): number {
  const seconds = Number(env.IDENTITY_DELETION_GRACE_SECONDS ?? 7 * 86400);
  if (!Number.isInteger(seconds) || seconds < 0) throw new Error('Invalid IDENTITY_DELETION_GRACE_SECONDS');
  return seconds * 1000;
}

/** Calls one participant; resolves when it reported the purge, rejects otherwise. */
export type PurgeCall = (service: Participant, userId: string) => Promise<void>;

export async function httpPurgeCall(signer: InternalSigner, env = process.env): Promise<PurgeCall> {
  const read = (name: string) => { const file = env[name]; if (!file) throw new Error('Missing ' + name); return readFile(file, 'utf8'); };
  const [key, cert, ca] = await Promise.all([read('IDENTITY_CLIENT_TLS_KEY_FILE'), read('IDENTITY_CLIENT_TLS_CERT_FILE'), read('IDENTITY_TLS_CA_FILE')]);
  const origins = new Map<Participant, string>();
  for (const service of deletionParticipants(env)) {
    const origin = env['IDENTITY_PURGE_' + service.toUpperCase() + '_ORIGIN'];
    if (!origin || new URL(origin).origin !== origin || new URL(origin).protocol !== 'https:') throw new Error('HTTPS origin required for ' + service);
    origins.set(service, origin);
  }
  return (service, userId) => new Promise<void>((resolve, reject) => {
    const req = request(new URL('/internal/v1/users/' + userId + '/data', origins.get(service)), {
      key, cert, ca, method: 'DELETE', agent: false, signal: AbortSignal.timeout(10000),
      headers: { accept: 'application/json', authorization: 'Bearer ' + signer.token(service, { scope: [USER_PURGE_SCOPE] }) },
    }, res => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => { if (chunks.length < 64) chunks.push(chunk); });
      res.on('error', reject);
      res.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString()) as { status?: string; userId?: string };
          if (res.statusCode === 200 && body.status === 'PURGED' && body.userId === userId) resolve();
          else reject(new Error(service + ' answered ' + res.statusCode));
        } catch { reject(new Error(service + ' answered an invalid body')); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

interface SagaRow { user_id: string; steps: Record<string, StepStatus>; attempts: number }

export class DeletionSaga {
  constructor(private readonly db: Database, private readonly call: PurgeCall, private readonly now = () => new Date(),
    private readonly maxAttempts = 12) {}

  /** Advances one due saga; returns false when nothing is due. */
  async tick(): Promise<boolean> {
    const now = this.now();
    const row = (await this.db.query<SagaRow & Record<string, unknown>>(
      `WITH due AS (SELECT user_id FROM account_deletions WHERE status IN('SCHEDULED','RUNNING') AND next_attempt_at<=$1
         AND (lease_until IS NULL OR lease_until<=$1) ORDER BY next_attempt_at FOR UPDATE SKIP LOCKED LIMIT 1)
       UPDATE account_deletions a SET status='RUNNING',attempts=a.attempts+1,lease_until=$1::timestamptz+interval '2 minutes',updated_at=$1
       FROM due WHERE a.user_id=due.user_id RETURNING a.user_id,a.steps,a.attempts`, [now])).rows[0];
    if (!row) return false;
    const steps = { ...row.steps };
    const failures: string[] = [];
    for (const [service, status] of Object.entries(steps)) {
      if (status === 'PURGED') continue;
      try {
        await this.call(service as Participant, row.user_id);
        steps[service] = 'PURGED';
        // Record each success at once, so a crash before the end does not repeat finished steps.
        await this.db.query('UPDATE account_deletions SET steps=steps||$2::jsonb,updated_at=$3 WHERE user_id=$1',
          [row.user_id, JSON.stringify({ [service]: 'PURGED' }), this.now()]);
      } catch {
        failures.push(service);
      }
    }
    if (!failures.length) {
      await this.db.transaction(async client => {
        await this.scrubIdentity(client, row.user_id);
        await client.query(`UPDATE account_deletions SET status='COMPLETED',completed_at=$2,updated_at=$2,lease_until=NULL,last_error=NULL
          WHERE user_id=$1`, [row.user_id, this.now()]);
      });
      return true;
    }
    const failed = row.attempts >= this.maxAttempts;
    const retryAt = new Date(this.now().getTime() + Math.min(6 * 3600000, 30000 * 2 ** Math.min(row.attempts - 1, 10)));
    await this.db.query(`UPDATE account_deletions SET status=$2,next_attempt_at=$3,lease_until=NULL,last_error=$4,updated_at=$5 WHERE user_id=$1`,
      [row.user_id, failed ? 'FAILED' : 'RUNNING', retryAt, ('pending: ' + failures.join(',')).slice(0, 200), this.now()]);
    return true;
  }

  /** Identity's own step: personal data goes, the row stays so audit references and the user id remain valid. */
  private async scrubIdentity(client: Pick<Database, 'query'>, userId: string): Promise<void> {
    const placeholder = 'deleted-' + userId + '@deleted.invalid';
    await client.query('DELETE FROM credentials WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM sessions WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM email_actions WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM refresh_tokens WHERE user_id=$1', [userId]);
    await client.query(`UPDATE users SET email=$2,email_normalized=$2,display_name='Tài khoản đã xóa',google_subject=NULL,
      status='DISABLED',version=version+1,updated_at=now() WHERE id=$1`, [userId, placeholder]);
  }

  /** Operator action: retry a FAILED saga from its remaining steps. */
  async retry(userId: string): Promise<boolean> {
    const result = await this.db.query(`UPDATE account_deletions SET status='RUNNING',attempts=0,next_attempt_at=now(),lease_until=NULL,updated_at=now()
      WHERE user_id=$1 AND status='FAILED' RETURNING user_id`, [userId]);
    return result.rows.length === 1;
  }
}
