import { readFileSync } from 'node:fs';

/**
 * Routing table (ADR 0031 §1–2, T81): path prefix → upstream service. The Gateway checks the
 * session and CSRF, signs an Internal JWT for the target service and streams the request; the
 * service validates the request against its own contract.
 */
export type Access = 'public' | 'session' | 'user' | 'admin';

export interface UpstreamConfig {
  /** Code returned as `<CODE>` in the 503 Problem when the upstream fails. */
  code: string;
  origin: string;
  tls?: { key?: string; cert?: string; ca?: string };
}

export interface Route {
  name: string;
  match: (path: string, method: string) => boolean;
  upstream: string;
  /** public: no session; session: any signed-in user, no service token; user/admin: Internal JWT with that scope. */
  access: Access;
  /** Internal JWT audience for `user`/`admin` routes. */
  audience?: string;
  /** Rewrites the upstream path (query string is kept). */
  rewrite?: (path: string) => string;
  /** Requests are same-origin from Web: Origin + `x-smartgym-csrf` on mutations. */
  sameOrigin: boolean;
  /** Keep the browser's Host header (presigned object storage URLs are signed for it). */
  preserveHost?: boolean;
  timeoutMs: number;
  /** Largest request body; uploads stream with a length limit, everything else is small JSON. */
  maxBodyBytes: number;
}

const prefix = (value: string) => (path: string) => path === value || path.startsWith(value + '/');
const KB = 1024, MB = 1024 * KB;

export const ROUTES: Route[] = [
  { name: 'workout', upstream: 'workout', access: 'user', audience: 'workout', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 64 * KB,
    match: path => /^\/api\/v1\/workout-(plans|programs|schedules|occurrences|sessions)(\/|$)/.test(path) },
  { name: 'progress', upstream: 'progress', access: 'user', audience: 'progress', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 64 * KB,
    match: prefix('/api/v1/progress') },
  { name: 'notifications', upstream: 'notification', access: 'user', audience: 'notification', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 64 * KB,
    match: path => /^\/api\/v1\/(notifications|notification-preferences)(\/|$)/.test(path) },
  // Chat service (T82): JSON answers within 45 s; the Ollama runtime warm-up may take up to 70 s.
  { name: 'chat', upstream: 'chat', access: 'user', audience: 'chat', sameOrigin: true, timeoutMs: 75000, maxBodyBytes: 512 * KB,
    match: prefix('/api/v1/chat') },
  { name: 'exercise-summaries', upstream: 'catalog-public', access: 'public', sameOrigin: false, timeoutMs: 3000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && path === '/api/v1/exercises' },
  // Published exercise detail: the guided session reads its steps and demo media.
  { name: 'exercise-detail', upstream: 'catalog-public', access: 'public', sameOrigin: false, timeoutMs: 3000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && /^\/api\/v1\/exercises\/[a-z0-9-]{1,100}$/.test(path) },
  { name: 'catalog-media', upstream: 'catalog-public', access: 'session', sameOrigin: true, timeoutMs: 120000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && /^\/api\/v1\/media\/[a-z][a-z0-9_]{0,79}\/[1-9][0-9]{0,9}$/.test(path) },
  { name: 'catalog-objects', upstream: 'catalog-objects', access: 'public', sameOrigin: false, preserveHost: true, timeoutMs: 120000, maxBodyBytes: 200 * MB,
    match: (path, method) => (method === 'GET' || method === 'PUT') && /^\/smartgym-catalog-private\/catalog\/media\/upload_[a-f0-9]{32}$/.test(path) },
  { name: 'pose-objects', upstream: 'pose-objects', access: 'public', sameOrigin: false, preserveHost: true, timeoutMs: 120000, maxBodyBytes: 200 * MB,
    match: (path, method) => (method === 'GET' || method === 'PUT') && /^\/smartgym-pose-private\/pose\/uploads\/[a-f0-9-]{36}$/.test(path) },
  { name: 'pose-studio', upstream: 'pose-engine', access: 'session', sameOrigin: true, timeoutMs: 300000, maxBodyBytes: 201 * MB,
    match: (path, method) => (method === 'GET' && ['/api/pose-studio/health', '/api/pose-studio/exercises'].includes(path)) ||
      (method === 'POST' && path === '/api/pose-studio/analyze-video'),
    rewrite: path => path.replace('/api/pose-studio/', '/api/') },
  // Pose HTTP API (T83): the Pose service validates its own contract, owner and feature flags.
  { name: 'pose', upstream: 'pose', access: 'user', audience: 'pose', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 64 * KB,
    match: prefix('/api/v1/pose') },
  { name: 'program-catalog', upstream: 'catalog-public', access: 'user', audience: 'catalog', sameOrigin: true, timeoutMs: 5000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && (path === '/api/v1/program-templates' || path === '/api/v1/program-categories') },
  // Admin statistics come from each owner (T83); the admin page calls them one by one.
  { name: 'progress-admin', upstream: 'progress', access: 'admin', audience: 'progress', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && path === '/api/v1/admin/progress/stats' },
  { name: 'pose-admin', upstream: 'pose', access: 'admin', audience: 'pose', sameOrigin: true, timeoutMs: 7000, maxBodyBytes: 0,
    match: (path, method) => method === 'GET' && path === '/api/v1/admin/pose/stats' },
  { name: 'rag-admin', upstream: 'chat', access: 'admin', audience: 'chat', sameOrigin: true, timeoutMs: 10000, maxBodyBytes: 4 * KB,
    match: prefix('/api/v1/admin/rag') },
  // Catalog CMS, including stats, media uploads and program templates. Identity admin routes go to Identity (auth/admin.ts).
  { name: 'catalog-admin', upstream: 'catalog-admin', access: 'admin', audience: 'catalog', sameOrigin: true, timeoutMs: 15000, maxBodyBytes: 512 * KB,
    match: path => path.startsWith('/api/v1/admin/') && !/^\/api\/v1\/admin\/(identity|identity-audit|users)(\/|$)/.test(path) },
];

export function findRoute(path: string, method: string): Route | undefined {
  return ROUTES.find(route => route.match(path, method));
}

const read = (file: string | undefined) => file ? readFileSync(file, 'utf8') : undefined;
const mtls = (prefixName: string, origin: string | undefined, code: string): UpstreamConfig | undefined => origin ? {
  code, origin, tls: { key: read(process.env[prefixName + '_KEY_FILE']), cert: read(process.env[prefixName + '_CERT_FILE']), ca: read(process.env[prefixName + '_CA_FILE']) },
} : undefined;

/** Upstreams from the existing deployment variables; a missing origin answers 503 for its routes. */
export function loadUpstreams(env = process.env): Map<string, UpstreamConfig> {
  const objectCa = read(env.WEB_OBJECT_STORAGE_CA_FILE);
  const entries: [string, UpstreamConfig | undefined][] = [
    ['workout', mtls('BFF_WORKOUT', env.BFF_WORKOUT_ORIGIN, 'WORKOUT_UNAVAILABLE')],
    ['progress', mtls('BFF_PROGRESS', env.BFF_PROGRESS_ORIGIN, 'PROGRESS_UNAVAILABLE')],
    ['notification', mtls('BFF_NOTIFICATION', env.BFF_NOTIFICATION_ORIGIN, 'NOTIFICATION_UNAVAILABLE')],
    ['chat', mtls('BFF_CHAT', env.BFF_CHAT_ORIGIN, 'RAG_UNAVAILABLE')],
    ['catalog-admin', mtls('BFF_CATALOG_ADMIN', env.BFF_CATALOG_ADMIN_ORIGIN, 'CATALOG_ADMIN_UNAVAILABLE')],
    ['pose', mtls('BFF_POSE_TLS', env.BFF_POSE_ORIGIN, 'POSE_UNAVAILABLE')],
    ['pose-engine', mtls('BFF_POSE_STUDIO_TLS', env.BFF_POSE_STUDIO_ENGINE_ORIGIN, 'POSE_UNAVAILABLE')],
    ['catalog-public', { code: 'CATALOG_UNAVAILABLE', origin: env.CATALOG_URL ?? 'http://127.0.0.1:3001' }],
    ['catalog-objects', env.WEB_CATALOG_OBJECT_ORIGIN ? { code: 'MEDIA_UNAVAILABLE', origin: env.WEB_CATALOG_OBJECT_ORIGIN, tls: { ca: objectCa } } : undefined],
    ['pose-objects', env.WEB_POSE_OBJECT_ORIGIN ? { code: 'MEDIA_UNAVAILABLE', origin: env.WEB_POSE_OBJECT_ORIGIN, tls: { ca: objectCa } } : undefined],
  ];
  const upstreams = new Map<string, UpstreamConfig>();
  for (const [name, config] of entries) {
    if (!config) continue;
    const url = new URL(config.origin);
    if (url.origin !== config.origin || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) ||
      name === 'catalog-public'))) throw new Error('Invalid upstream origin for ' + name);
    upstreams.set(name, config);
  }
  return upstreams;
}
