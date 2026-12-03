import { readFile } from 'node:fs/promises';
import { clientIp } from './identity-client.mjs';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { AuthError, adminAssertionForSession, assertionForSession, identityRequest, serviceToken, invalidateUserSessionCache, loadAuthConfig, sessionCookie } from './identity-client.mjs';
import { problem, readJson, requireSameOrigin } from './identity-client.mjs';
import { addRagTombstone, getCachedJson, getRagTombstones, removeRagTombstone, setCachedJson } from './resilience.mjs';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const templateId = /^[a-z][a-z0-9_-]{1,63}$/;

async function mtlsRequest(originEnv, prefix, path, token, { method = 'GET', body } = {}) {
  const origin = process.env[originEnv];
  if (!origin) return { status: 503, body: null };
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(f => readFile(process.env[prefix + '_' + f + '_FILE'], 'utf8')));
  const payload = body === undefined ? undefined : JSON.stringify(body);
  return new Promise(resolve => {
    const req = request(new URL(path, origin), {
      key, cert, ca, method, agent: false, signal: AbortSignal.timeout(5000),
      headers: {
        accept: 'application/json',
        authorization: 'Bearer ' + token,
        ...(payload === undefined ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) }),
      },
    }, res => {
      let text = ''; res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; if (Buffer.byteLength(text) > 262144) req.destroy(new Error('Too large')); });
      res.on('error', () => resolve({ status: 503, body: null }));
      res.on('end', () => {
        try { resolve({ status: res.statusCode ?? 503, body: text ? JSON.parse(text) : null }); }
        catch { resolve({ status: res.statusCode ?? 503, body: null }); }
      });
    });
    req.on('error', () => resolve({ status: 503, body: null }));
    req.end(payload);
  });
}

async function readRagStatus() {
  if (process.env.BFF_RAG_ENABLED !== 'true' || !process.env.BFF_RAG_ORIGIN) {
    return { ready: false, kbVersion: null, sources: [], tombstones: await getRagTombstones() };
  }
  try {
    const token = (await readFile(process.env.BFF_RAG_TOKEN_FILE, 'utf8')).trim();
    const [health, sources, tombstones] = await Promise.all([
      mtlsRequest('BFF_RAG_ORIGIN', 'BFF_RAG_TLS', '/health', token),
      mtlsRequest('BFF_RAG_ORIGIN', 'BFF_RAG_TLS', '/v1/kb/sources', token),
      getRagTombstones(),
    ]);
    return {
      ready: health.status === 200 && health.body?.kb_ready === true,
      kbVersion: health.body?.kb_version ?? null,
      runtimeRevision: health.body?.runtime_revision ?? null,
      sources: sources.status === 200 && Array.isArray(sources.body) ? sources.body : [],
      tombstones,
    };
  } catch {
    return { ready: false, kbVersion: null, sources: [], tombstones: await getRagTombstones() };
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(data));
}

export async function handleAdminUsers(req, res, webOrigin) {
  try {
    requireSameOrigin(req, webOrigin);
    const url = new URL(req.url, webOrigin);
    const cookie = sessionCookie(req.headers.cookie ?? '');
    if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
    const assertion = await adminAssertionForSession(req.headers.cookie ?? '');
    const token = serviceToken(assertion, 'catalog');
    const authConfig = await loadAuthConfig();
    let ip = clientIp(req);

    // 1. Operational Overview Stats (cached 30s in Redis)
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/overview-stats') {
      const bypass = url.searchParams.get('fresh') === '1';
      if (!bypass) {
        const cached = await getCachedJson('smartgym:admin:overview-stats');
        if (cached) { sendJson(res, 200, cached); return; }
      }
      const [identityRes, catalogRes, progressRes, poseRes, ragRes] = await Promise.allSettled([
        identityRequest(authConfig, '/api/v1/admin/stats', { cookie }).then(r => (r.status === 200 ? r.body : null)),
        mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', '/api/v1/admin/stats', token).then(r => (r.status === 200 ? r.body : null)),
        mtlsRequest('BFF_PROGRESS_ORIGIN', 'BFF_PROGRESS', '/api/v1/admin/progress/stats', serviceToken(assertion, 'progress')).then(r => (r.status === 200 ? r.body : null)),
        mtlsRequest('BFF_POSE_ORIGIN', 'BFF_POSE_TLS', '/api/v1/admin/pose/stats', serviceToken(assertion, 'pose')).then(r => (r.status === 200 ? r.body : null)),
        readRagStatus().then(r => ({ ready: r.ready, kbVersion: r.kbVersion, sourceCount: r.sources.length, tombstoneCount: r.tombstones.length })),
      ]);
      const payload = {
        identity: identityRes.status === 'fulfilled' ? identityRes.value : null,
        catalog: catalogRes.status === 'fulfilled' ? catalogRes.value : null,
        progress: progressRes.status === 'fulfilled' ? progressRes.value : null,
        pose: poseRes.status === 'fulfilled' ? poseRes.value : null,
        rag: ragRes.status === 'fulfilled' ? ragRes.value : null,
      };
      await setCachedJson('smartgym:admin:overview-stats', payload, 30);
      sendJson(res, 200, payload);
      return;
    }

    // 2. Identity Audit Log
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/identity-audit') {
      const upstream = await identityRequest(authConfig, '/api/v1/admin/identity-audit' + url.search, { cookie });
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_UNAVAILABLE');
      sendJson(res, 200, upstream.body);
      return;
    }

    // 3. RAG Knowledge Base Governance
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/rag/status') {
      sendJson(res, 200, await readRagStatus());
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/v1/admin/rag/tombstones') {
      const body = await readJson(req);
      const id = String(body?.id ?? '').trim().toLowerCase();
      if (!id || id.length > 100) throw new AuthError(422, 'VALIDATION_ERROR');
      await addRagTombstone(id);
      sendJson(res, 200, { tombstones: await getRagTombstones() });
      return;
    }
    const delTomb = req.method === 'DELETE' && /^\/api\/v1\/admin\/rag\/tombstones\/([^/]+)$/.exec(url.pathname);
    if (delTomb) {
      await removeRagTombstone(decodeURIComponent(delTomb[1]));
      sendJson(res, 200, { tombstones: await getRagTombstones() });
      return;
    }

    // 4. Media Uploads Moderation/Failure Queue
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/media-uploads') {
      const upstream = await mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', '/api/v1/admin/media-uploads' + url.search, token);
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'CATALOG_ADMIN_UNAVAILABLE');
      sendJson(res, 200, upstream.body);
      return;
    }

    // 5. Program Categories & Program Templates CRUD
    if (url.pathname === '/api/v1/admin/program-categories' && (req.method === 'GET' || req.method === 'POST')) {
      const body = req.method === 'POST' ? await readJson(req, 65536) : undefined;
      const upstream = await mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', url.pathname + url.search, token, { method: req.method, body });
      if (upstream.status >= 400) throw new AuthError(upstream.status, upstream.body?.code ?? 'CATALOG_ADMIN_UNAVAILABLE');
      sendJson(res, upstream.status, upstream.body);
      return;
    }
    const catMatch = /^\/api\/v1\/admin\/program-categories\/([^/]+)$/.exec(url.pathname);
    if (catMatch && ['PATCH', 'DELETE'].includes(req.method)) {
      if (!templateId.test(catMatch[1])) throw new AuthError(400, 'BAD_REQUEST');
      const body = req.method === 'PATCH' ? await readJson(req, 65536) : undefined;
      const upstream = await mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', url.pathname, token, { method: req.method, body });
      if (upstream.status >= 400) throw new AuthError(upstream.status, upstream.body?.code ?? 'CATALOG_ADMIN_UNAVAILABLE');
      sendJson(res, upstream.status, upstream.body);
      return;
    }

    if (url.pathname === '/api/v1/admin/program-templates' && (req.method === 'GET' || req.method === 'POST')) {
      const body = req.method === 'POST' ? await readJson(req, 65536) : undefined;
      const upstream = await mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', url.pathname + url.search, token, { method: req.method, body });
      if (upstream.status >= 400) throw new AuthError(upstream.status, upstream.body?.code ?? 'CATALOG_ADMIN_UNAVAILABLE');
      sendJson(res, upstream.status, upstream.body);
      return;
    }
    const tplMatch = /^\/api\/v1\/admin\/program-templates\/([^/]+)(?:\/(restore))?$/.exec(url.pathname);
    if (tplMatch && ['PATCH', 'DELETE', 'POST'].includes(req.method)) {
      if (!templateId.test(tplMatch[1])) throw new AuthError(400, 'BAD_REQUEST');
      const body = req.method === 'PATCH' ? await readJson(req, 65536) : undefined;
      const upstream = await mtlsRequest('BFF_CATALOG_ADMIN_ORIGIN', 'BFF_CATALOG_ADMIN', url.pathname, token, { method: req.method, body });
      if (upstream.status >= 400) throw new AuthError(upstream.status, upstream.body?.code ?? 'CATALOG_ADMIN_UNAVAILABLE');
      sendJson(res, upstream.status, upstream.body);
      return;
    }

    // 6. Full Admin User CRUD
    if (url.pathname === '/api/v1/admin/users' && req.method === 'GET') {
      const upstream = await identityRequest(authConfig, '/api/v1/admin/users' + url.search, { cookie });
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_UNAVAILABLE');
      sendJson(res, 200, upstream.body);
      return;
    }
    if (url.pathname === '/api/v1/admin/users' && req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new AuthError(400, 'BAD_REQUEST');
      if (!isIP(ip)) throw new AuthError();
      const body = await readJson(req);
      const upstream = await identityRequest(authConfig, '/api/v1/admin/users', {
        method: 'POST', body, cookie, ip, origin: req.headers.origin, csrf: req.headers['x-smartgym-csrf'],
      });
      if (upstream.status !== 201) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_REQUEST_FAILED');
      sendJson(res, 201, upstream.body);
      return;
    }

    const userMatch = /^\/api\/v1\/admin\/users\/([^/]+)(?:\/(status|role|restore))?$/.exec(url.pathname);
    if (userMatch && ['PATCH', 'DELETE', 'POST'].includes(req.method)) {
      const [, userId, sub] = userMatch;
      if (!uuid.test(userId)) throw new AuthError(400, 'BAD_REQUEST');
      if (!isIP(ip)) throw new AuthError();
      const body = req.method === 'PATCH' ? await readJson(req) : undefined;
      const upstream = await identityRequest(authConfig, `/api/v1/admin/users/${userId}${sub ? '/' + sub : ''}`, {
        method: req.method, body, cookie, ip, origin: req.headers.origin, csrf: req.headers['x-smartgym-csrf'],
        ifMatch: typeof req.headers['if-match'] === 'string' ? req.headers['if-match'] : undefined,
      });
      if (upstream.status !== 200) throw new AuthError(upstream.status, upstream.body?.code ?? 'AUTH_REQUEST_FAILED');
      await invalidateUserSessionCache(userId);
      sendJson(res, 200, upstream.body);
      return;
    }

    throw new AuthError(404, 'NOT_FOUND');
  } catch (error) {
    const known = error instanceof AuthError;
    problem(res, known ? error.status : 503, known ? error.code : 'AUTH_UNAVAILABLE');
  }
}

export async function handleProgramTemplates(req, res, webOrigin) {
  try {
    requireSameOrigin(req, webOrigin);
    if (req.method !== 'GET') { problem(res, 405, 'METHOD_NOT_ALLOWED'); return; }
    const cookie = sessionCookie(req.headers.cookie ?? '');
    if (!cookie) throw new AuthError(401, 'UNAUTHENTICATED');
    const token = serviceToken(await assertionForSession(req.headers.cookie ?? ''), 'catalog');
    const base = process.env.CATALOG_URL ?? 'http://127.0.0.1:3001';
    const path = req.url?.split('?')[0] === '/api/v1/program-categories'
      ? '/api/v1/program-categories'
      : '/api/v1/program-templates';
    const upstream = await fetch(base + path, {
      headers: { accept: 'application/json', authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    const text = await upstream.text();
    let body = { items: [] };
    try { body = text ? JSON.parse(text) : { items: [] }; } catch {}
    sendJson(res, upstream.status, body);
  } catch (error) {
    const known = error instanceof AuthError;
    problem(res, known ? error.status : 503, known ? error.code : 'CATALOG_UNAVAILABLE');
  }
}
