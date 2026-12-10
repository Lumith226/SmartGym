// Chat history per account (ADR 0035). Owner-scoped: every query filters by the caller's user id,
// so another user's conversation answers 404 like a missing one.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { problem } from './support.mjs';

const RETENTION_DAYS = 90;
const MAX_BODY = 524288;
const MAX_TURNS = 200;
const MAX_CONTENT = 20000;
const LIST_LIMIT = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ConversationError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const fail = (status, code) => new ConversationError(status, code);

export function connectChatDatabase(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  return new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 3000, statement_timeout: 5000,
    idle_in_transaction_session_timeout: 5000 });
}

/** Applies migrations/NNN_*.sql in order under an advisory lock; refuses a changed history. */
export async function migrateChat(pool, dir = new URL('../migrations/', import.meta.url)) {
  const files = (await readdir(dir)).filter(name => /^\d{3}_[a-z_]+\.sql$/.test(name)).sort();
  const migrations = await Promise.all(files.map(async (name, i) => {
    if (Number(name.slice(0, 3)) !== i + 1) throw new Error('Chat migration sequence mismatch');
    const sql = await readFile(new URL(name, dir), 'utf8');
    return { version: i + 1, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(73032)');
    const present = (await client.query("SELECT to_regclass('public.chat_migrations') AS t")).rows[0].t;
    const rows = present ? (await client.query('SELECT version, checksum FROM chat_migrations ORDER BY version')).rows : [];
    if (rows.some((row, i) => row.version !== i + 1 || row.checksum !== migrations[i]?.checksum))
      throw new Error('Chat migration history mismatch');
    for (const { version, sql, checksum } of migrations.slice(rows.length)) {
      await client.query(sql);
      await client.query('INSERT INTO chat_migrations VALUES ($1, $2)', [version, checksum]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

const isRecord = v => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The Web's turn list: user/assistant messages; an answer object is kept as the Web sent it. */
function validTurns(turns) {
  if (!Array.isArray(turns) || turns.length < 1 || turns.length > MAX_TURNS) return false;
  return turns.every(t => isRecord(t) && (t.role === 'user' || t.role === 'assistant') &&
    typeof t.content === 'string' && t.content.length <= MAX_CONTENT &&
    (t.answer === undefined || isRecord(t.answer)) &&
    (t.timestamp === undefined || (Number.isFinite(t.timestamp) && t.timestamp > 0)) &&
    (t.durationMs === undefined || (Number.isFinite(t.durationMs) && t.durationMs >= 0)));
}

const summary = row => ({ id: row.id, title: row.title, turnCount: Number(row.turn_count),
  createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(), version: row.version });

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw fail(400, 'BAD_REQUEST');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw fail(413, 'CONVERSATION_TOO_LARGE');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, 'BAD_REQUEST'); }
}

function send(res, status, body) {
  if (body === undefined) { res.writeHead(status); res.end(); return; }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

export function createConversationHandler({ pool, authenticate, clock = () => new Date() }) {
  /** Deletes conversations idle for longer than the retention period. */
  async function purge() {
    await pool.query("DELETE FROM chat_conversations WHERE updated_at < $1::timestamptz - make_interval(days => $2)",
      [clock(), RETENTION_DAYS]);
  }

  async function route(req, res, path) {
    const principal = await authenticate(req);
    const owner = principal.userId;
    if (!UUID.test(owner)) throw fail(401, 'UNAUTHENTICATED');
    const url = new URL(req.url, 'https://chat.invalid');
    if (path === '/api/v1/chat/conversations') {
      if (req.method === 'GET') {
        if (url.search) throw fail(400, 'BAD_REQUEST');
        const { rows } = await pool.query(
          'SELECT id, title, created_at, updated_at, version, jsonb_array_length(turns) AS turn_count FROM chat_conversations ' +
          'WHERE owner_user_id = $1 ORDER BY updated_at DESC, id LIMIT $2', [owner, LIST_LIMIT]);
        return send(res, 200, { items: rows.map(summary), retentionDays: RETENTION_DAYS });
      }
      if (req.method === 'DELETE') {
        // "Xóa toàn bộ lịch sử" of this account.
        const { rowCount } = await pool.query('DELETE FROM chat_conversations WHERE owner_user_id = $1', [owner]);
        return send(res, 200, { deleted: rowCount });
      }
      throw fail(405, 'METHOD_NOT_ALLOWED');
    }
    const id = path.slice('/api/v1/chat/conversations/'.length);
    if (!UUID.test(id) || url.search) throw fail(404, 'NOT_FOUND');
    if (req.method === 'GET') {
      const { rows } = await pool.query(
        'SELECT id, title, turns, created_at, updated_at, version, jsonb_array_length(turns) AS turn_count FROM chat_conversations ' +
        'WHERE id = $1 AND owner_user_id = $2', [id, owner]);
      if (!rows[0]) throw fail(404, 'NOT_FOUND');
      return send(res, 200, { ...summary(rows[0]), turns: rows[0].turns });
    }
    if (req.method === 'PUT') {
      // Create or replace the whole conversation (the Web sends it after each answer).
      const body = await readBody(req);
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 120 || !validTurns(body.turns)) throw fail(422, 'VALIDATION_ERROR');
      const now = clock();
      const { rows } = await pool.query(
        'INSERT INTO chat_conversations (id, owner_user_id, title, turns, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $5) ' +
        'ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, turns = EXCLUDED.turns, updated_at = EXCLUDED.updated_at, ' +
        'version = chat_conversations.version + 1 WHERE chat_conversations.owner_user_id = EXCLUDED.owner_user_id ' +
        'RETURNING id, title, created_at, updated_at, version, jsonb_array_length(turns) AS turn_count',
        [id, owner, title, JSON.stringify(body.turns), now]);
      // No row back: the id belongs to another account. Answer as if it did not exist.
      if (!rows[0]) throw fail(404, 'NOT_FOUND');
      return send(res, 200, summary(rows[0]));
    }
    if (req.method === 'PATCH') {
      const body = await readBody(req);
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 120) throw fail(422, 'VALIDATION_ERROR');
      const { rows } = await pool.query(
        'UPDATE chat_conversations SET title = $3, version = version + 1 WHERE id = $1 AND owner_user_id = $2 ' +
        'RETURNING id, title, created_at, updated_at, version, jsonb_array_length(turns) AS turn_count', [id, owner, title]);
      if (!rows[0]) throw fail(404, 'NOT_FOUND');
      return send(res, 200, summary(rows[0]));
    }
    if (req.method === 'DELETE') {
      const { rowCount } = await pool.query('DELETE FROM chat_conversations WHERE id = $1 AND owner_user_id = $2', [id, owner]);
      if (!rowCount) throw fail(404, 'NOT_FOUND');
      return send(res, 204);
    }
    throw fail(405, 'METHOD_NOT_ALLOWED');
  }

  /** Account deletion: every conversation of the user; idempotent. */
  async function purgeUser(userId) {
    const { rowCount } = await pool.query('DELETE FROM chat_conversations WHERE owner_user_id = $1', [userId]);
    return { chat_conversations: rowCount };
  }

  return {
    purge,
    purgeUser,
    matches: path => path === '/api/v1/chat/conversations' || path.startsWith('/api/v1/chat/conversations/'),
    async handle(req, res, path) {
      try {
        await route(req, res, path);
      } catch (error) {
        if (res.headersSent) { res.destroy(); return; }
        const known = error instanceof ConversationError || (error && typeof error.status === 'number' && typeof error.code === 'string');
        problem(res, known ? error.status : 503, known ? error.code : 'CHAT_HISTORY_UNAVAILABLE');
      }
    },
  };
}
