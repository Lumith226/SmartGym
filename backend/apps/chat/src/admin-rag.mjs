// @ts-nocheck
// Admin RAG governance (T83, moved from the Gateway): knowledge base status from the RAG runtime
// and the tombstone list that hides catalog exercises from chat answers.
import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import { AuthError, addRagTombstone, getRagTombstones, problem, readJson, removeRagTombstone } from './support.mjs';

function ragRequest(path, token, tls) {
  return new Promise(resolve => {
    const req = request(new URL(path, process.env.BFF_RAG_ORIGIN), { ...tls, agent: false, signal: AbortSignal.timeout(5000),
      headers: { accept: 'application/json', authorization: 'Bearer ' + token } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; if (text.length > 262144) req.destroy(new Error('Too large')); });
      res.on('error', () => resolve({ status: 503, body: null }));
      res.on('end', () => {
        try { resolve({ status: res.statusCode ?? 503, body: text ? JSON.parse(text) : null }); }
        catch { resolve({ status: res.statusCode ?? 503, body: null }); }
      });
    });
    req.on('error', () => resolve({ status: 503, body: null }));
    req.end();
  });
}

async function ragStatus() {
  const tombstones = await getRagTombstones();
  if (process.env.BFF_RAG_ENABLED !== 'true' || !process.env.BFF_RAG_ORIGIN) return { ready: false, kbVersion: null, sources: [], tombstones };
  try {
    const [token, key, cert, ca] = await Promise.all([process.env.BFF_RAG_TOKEN_FILE, ...['KEY', 'CERT', 'CA'].map(k => process.env['BFF_RAG_TLS_' + k + '_FILE'])]
      .map(file => readFile(file, 'utf8')));
    const tls = { key, cert, ca };
    const [health, sources] = await Promise.all([ragRequest('/health', token.trim(), tls), ragRequest('/v1/kb/sources', token.trim(), tls)]);
    return {
      ready: health.status === 200 && health.body?.kb_ready === true,
      kbVersion: health.body?.kb_version ?? null,
      runtimeRevision: health.body?.runtime_revision ?? null,
      sources: sources.status === 200 && Array.isArray(sources.body) ? sources.body : [],
      tombstones,
    };
  } catch {
    return { ready: false, kbVersion: null, sources: [], tombstones };
  }
}

const sendJson = (res, body) => {
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
};

/** `GET /api/v1/admin/rag/status`, `POST /api/v1/admin/rag/tombstones`, `DELETE /api/v1/admin/rag/tombstones/{id}`; caller is an admin. */
export async function handleAdminRag(req, res) {
  try {
    const path = new URL(req.url, 'https://chat.invalid').pathname;
    if (req.method === 'GET' && path === '/api/v1/admin/rag/status') { sendJson(res, await ragStatus()); return; }
    if (req.method === 'POST' && path === '/api/v1/admin/rag/tombstones') {
      const id = String((await readJson(req))?.id ?? '').trim().toLowerCase();
      if (!id || id.length > 100) throw new AuthError(422, 'VALIDATION_ERROR');
      await addRagTombstone(id);
      sendJson(res, { tombstones: await getRagTombstones() });
      return;
    }
    const removed = req.method === 'DELETE' && /^\/api\/v1\/admin\/rag\/tombstones\/([^/]{1,300})$/.exec(path);
    if (removed) {
      await removeRagTombstone(decodeURIComponent(removed[1]));
      sendJson(res, { tombstones: await getRagTombstones() });
      return;
    }
    throw new AuthError(404, 'NOT_FOUND');
  } catch (error) {
    const known = error instanceof AuthError;
    problem(res, known ? error.status : 503, known ? error.code : 'RAG_UNAVAILABLE');
  }
}
