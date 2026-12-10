import type { IncomingMessage, ServerResponse } from 'node:http';
import { InternalAuthError, type InternalVerifier } from './internal-token.js';

/**
 * Account-deletion saga participant (T72). Identity drives the saga and calls
 * `DELETE /internal/v1/users/{userId}/data` on every service that keeps user data, with an
 * internal JWT from caller `identity` holding scope `users.purge`. The purge must be idempotent:
 * a retry after a partial failure deletes what is left and answers 200 again.
 */
export const USER_PURGE_SCOPE = 'users.purge';
const PATH = /^\/internal\/v1\/users\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/data$/i;

export interface PurgeStatement { sql: string; label: string }
export interface PurgeClient { query(sql: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }

/** Runs each `DELETE ... WHERE <owner> = $1` inside one transaction and reports the rows removed per table. */
export async function purgeRows(transaction: <T>(action: (client: PurgeClient) => Promise<T>) => Promise<T>,
  statements: readonly PurgeStatement[], userId: string): Promise<Record<string, number>> {
  return transaction(async client => {
    const removed: Record<string, number> = {};
    for (const statement of statements) {
      const { rows } = await client.query(`WITH gone AS (${statement.sql} RETURNING 1) SELECT count(*)::int AS n FROM gone`, [userId]);
      removed[statement.label] = Number(rows[0]?.n ?? 0);
    }
    return removed;
  });
}

type Next = (error?: unknown) => void;
const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': status === 200 ? 'application/json' : 'application/problem+json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

/** Express-style middleware for the purge endpoint; other paths fall through to `next`. */
export function userPurgeMiddleware(service: string, verifier: InternalVerifier, purge: (userId: string) => Promise<Record<string, number>>) {
  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const match = PATH.exec((req.url ?? '').split('?')[0]);
    if (!match) { next(); return; }
    if (req.method !== 'DELETE') { send(res, 405, { status: 405, code: 'METHOD_NOT_ALLOWED' }); return; }
    void (async () => {
      try {
        const caller = await verifier.verify(req.headers.authorization, [USER_PURGE_SCOPE]);
        if (caller.service !== 'identity') throw new InternalAuthError(403, 'SERVICE_FORBIDDEN');
        const removed = await purge(match[1].toLowerCase());
        send(res, 200, { service, userId: match[1].toLowerCase(), status: 'PURGED', removed });
      } catch (error) {
        if (error instanceof InternalAuthError) send(res, error.status, { status: error.status, code: error.code });
        else send(res, 503, { status: 503, code: 'PURGE_FAILED' });
      }
    })();
  };
}
