import { execFile } from 'node:child_process';
import { X509Certificate, createHash, createPublicKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { access, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv, promisify } from 'node:util';
import { prepareComposeRagIndex } from './prepare-compose-rag-index.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = resolve(root, '.local/compose');
// Read the KB release and other paths from the repo .env (the shell may not have them), so a rerun
// copies the same KB the rag image was built for. Values already set in the shell win.
try {
  for (const [key, value] of Object.entries(parseEnv(await readFile(join(root, '.env'), 'utf8')))) process.env[key] ??= value;
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const services = ['catalog', 'identity', 'notification', 'workout', 'progress', 'pose'];
const roles = [...services, 'web', 'gateway', 'edge', 'chat', 'broker', 'mail', 'rag', 'catalog-objects', 'pose-objects'];
const openssl = process.env.OPENSSL_BINARY || 'openssl';
const exec = promisify(execFile);
const caDir = join(directory, 'ca');
const caKey = join(caDir, 'ca.key');
const caCert = join(caDir, 'ca.crt');
const exists = path => access(path).then(() => true, error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});
const secret = () => randomBytes(32).toString('base64url');
// A machine-wide OPENSSL_CONF pointing to a missing file (seen with some Windows installers) breaks every openssl call.
const opensslEnv = { ...process.env };
if (opensslEnv.OPENSSL_CONF && !await access(opensslEnv.OPENSSL_CONF).then(() => true, () => false)) delete opensslEnv.OPENSSL_CONF;
const run = args => exec(openssl, args, { cwd: directory, env: opensslEnv, windowsHide: true, timeout: 30000 });
const writeNew = (path, value) => writeFile(path, value, { flag: 'wx', mode: 0o600 });
const saveIfMissing = async (path, value) => {
  if (!await exists(path)) await writeNew(path, value);
};

async function createCertificate(role, kind, authority = { key: caKey, cert: caCert }, stem = kind) {
  const target = join(directory, role, stem);
  const key = target + '.key';
  const cert = target + '.crt';
  if (await exists(key) && await exists(cert)) return;
  if (await exists(key) || await exists(cert)) throw new Error('Incomplete certificate pair for ' + role + '/' + kind);
  const ext = target + '.ext';
  const csr = target + '.csr';
  await saveIfMissing(ext, 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=' +
    (kind === 'server' ? 'serverAuth\nsubjectAltName=DNS:' + role + ',IP:127.0.0.1,DNS:localhost\n' : 'clientAuth\n'));
  await run(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', csr, '-subj', '/CN=smartgym-' + role + '-' + kind]);
  await run(['x509', '-req', '-in', csr, '-CA', authority.cert, '-CAkey', authority.key, '-set_serial', '0x' + randomBytes(16).toString('hex'),
    '-out', cert, '-days', '365', '-extfile', ext]);
}

await mkdir(caDir, { recursive: true });
if (!await exists(caKey) && !await exists(caCert)) {
  await run(['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-keyout', caKey, '-out', caCert,
    '-subj', '/CN=SmartGym Local CA', '-days', '1825', '-addext', 'basicConstraints=critical,CA:TRUE',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
}
if (!await exists(caKey) || !await exists(caCert)) throw new Error('Incomplete local CA');
const ca = await readFile(caCert);
for (const role of roles) {
  const folder = join(directory, role);
  await mkdir(folder, { recursive: true });
  await createCertificate(role, 'server');
  await createCertificate(role, 'client');
  await saveIfMissing(join(folder, 'ca.crt'), ca);
}
// Internal JWT (ADR 0029, T68): each calling service signs with its own RSA key (kid = service name)
// and every service trusts the public keys in internal-jwks.json. TLS stays for the channel only.
// identity signs for the account-deletion saga (T72).
const internalSigners = ['gateway', 'workout', 'progress', 'notification', 'chat', 'identity'];
const internalKeys = [];
for (const role of internalSigners) {
  const file = join(directory, role, 'internal.key');
  if (!await exists(file)) {
    await writeNew(file, generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
  }
  internalKeys.push({ ...createPublicKey(await readFile(file, 'utf8')).export({ format: 'jwk' }), kid: role, alg: 'RS256', use: 'sig' });
}
// Public keys only, so the file is rewritten to follow key changes.
for (const role of [...services, 'gateway', 'chat']) {
  await writeFile(join(directory, role, 'internal-jwks.json'), JSON.stringify({ keys: internalKeys }) + '\n', { mode: 0o644 });
}
const identityDir = join(directory, 'identity');
const signing = join(identityDir, 'signing.key');
if (!await exists(signing)) await run(['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', signing]);
await saveIfMissing(join(identityDir, 'delivery.key'), secret());
await saveIfMissing(join(identityDir, 'limiter.key'), secret());
await saveIfMissing(join(directory, 'web', 'authjs-secret'), secret());

const issuer = 'https://identity:3002';
const webOrigin = 'https://127.0.0.1:3100';
const certs = (prefix, kind) => Object.fromEntries([
  [prefix + '_KEY_FILE', '/run/secrets/' + kind + '.key'],
  [prefix + '_CERT_FILE', '/run/secrets/' + kind + '.crt'],
  [prefix + '_CA_FILE', '/run/secrets/ca.crt'],
]);
const environments = {
  identity: {
    IDENTITY_WEB_ORIGIN: webOrigin, IDENTITY_ISSUER: issuer, IDENTITY_SIGNING_KID: 'smartgym-local',
    IDENTITY_SIGNING_KEY_FILE: '/run/secrets/signing.key', IDENTITY_DELIVERY_KEY_FILE: '/run/secrets/delivery.key',
    IDENTITY_LIMITER_KEY_FILE: '/run/secrets/limiter.key', ...certs('IDENTITY_TLS', 'server'),
  },
  catalog: {
    ...certs('CATALOG_ADMIN_TLS', 'server'),
    CATALOG_MEDIA_FFMPEG: '/usr/bin/ffmpeg', CATALOG_MEDIA_FFPROBE: '/usr/bin/ffprobe',
  },
  workout: {
    ...certs('WORKOUT_TLS', 'server'), ...certs('WORKOUT_CATALOG_TLS', 'client'), WORKOUT_CATALOG_ORIGIN: 'https://catalog:3101',
  },
  progress: {
    ...certs('PROGRESS_TLS', 'server'),
    ...certs('PROGRESS_CATALOG_TLS', 'client'), ...certs('PROGRESS_WORKOUT_TLS', 'client'), ...certs('PROGRESS_POSE_TLS', 'client'),
    PROGRESS_CATALOG_ORIGIN: 'https://catalog:3101',
    PROGRESS_WORKOUT_ORIGIN: 'https://workout:3444', PROGRESS_POSE_ORIGIN: 'https://pose:3443',
  },
  pose: {
    ...certs('POSE_TLS', 'server'), POSE_CONSENT_VERSION: 'pose-v1',
    POSE_FFMPEG: '/usr/bin/ffmpeg', POSE_FFPROBE: '/usr/bin/ffprobe', POSE_TEMP_DIR: '/tmp',
  },
  notification: {
    ...certs('NOTIFICATION_TLS', 'server'), ...certs('NOTIFICATION_IDENTITY', 'client'),
    NOTIFICATION_IDENTITY_ORIGIN: issuer, NOTIFICATION_WEB_ORIGIN: webOrigin,
  },
  web: {
    BFF_WEB_KEY_FILE: '/run/secrets/server.key', BFF_WEB_CERT_FILE: '/run/secrets/server.crt',
    ...certs('BFF_IDENTITY', 'client'), BFF_IDENTITY_ORIGIN: issuer,
    ...certs('BFF_CATALOG_ADMIN', 'client'), BFF_CATALOG_ADMIN_ORIGIN: 'https://catalog:3101',
    ...certs('BFF_WORKOUT', 'client'), BFF_WORKOUT_ORIGIN: 'https://workout:3444',
    ...certs('BFF_PROGRESS', 'client'), BFF_PROGRESS_ORIGIN: 'https://progress:3445',
    ...certs('BFF_NOTIFICATION', 'client'), BFF_NOTIFICATION_ORIGIN: 'https://notification:3003',
    ...certs('BFF_POSE_TLS', 'client'), BFF_POSE_ORIGIN: 'https://pose:3443',
  },
};
const envText = values => Object.entries(values).map(([name, value]) => name + '=' + value).join('\n') + '\n';
for (const [role, values] of Object.entries(environments)) await saveIfMissing(join(directory, role + '.env'), envText(values));
// ADR 0028: the Gateway owns the public port. Web runs `next start` (T67) and is reached over plain
// HTTP on the private network; the Gateway mounts the service client secrets at /run/secrets and
// its own at /run/gateway. Paths only (no secrets), so the file is rewritten to follow layout changes.
await writeFile(join(directory, 'gateway.env'), envText({
  GATEWAY_TLS_KEY_FILE: '/run/gateway/server.key', GATEWAY_TLS_CERT_FILE: '/run/gateway/server.crt',
  GATEWAY_UPSTREAM_ORIGIN: 'http://web:3100',
  // T69: the Nginx edge presents edge/client.crt; only that certificate may set the client address.
  GATEWAY_TLS_CLIENT_CA_FILE: '/run/gateway/ca.crt',
  BFF_TRUSTED_PROXY_FINGERPRINTS: JSON.stringify([new X509Certificate(await readFile(join(directory, 'edge', 'client.crt'))).fingerprint256]),
}), { mode: 0o600 });
const engineAuthority = { key: join(caDir, 'pose-engine.key'), cert: join(caDir, 'pose-engine.crt') };
if (!await exists(engineAuthority.key) && !await exists(engineAuthority.cert)) {
  await run(['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-keyout', engineAuthority.key, '-out', engineAuthority.cert,
    '-subj', '/CN=SmartGym Pose Engine CA', '-days', '1825', '-addext', 'basicConstraints=critical,CA:TRUE',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
}
await mkdir(join(directory, 'pose-engine'), { recursive: true });
await createCertificate('pose-engine', 'server', engineAuthority);
await createCertificate('pose', 'client', engineAuthority, 'engine-client');
await createCertificate('web', 'client', engineAuthority, 'pose-studio-client');
const engineCa = await readFile(engineAuthority.cert);
await saveIfMissing(join(directory, 'pose-engine', 'ca.crt'), engineCa);
await saveIfMissing(join(directory, 'pose', 'engine-ca.crt'), engineCa);
await saveIfMissing(join(directory, 'web', 'pose-studio-ca.crt'), engineCa);
await saveIfMissing(join(directory, 'pose.engine.env'), envText({
  POSE_ENGINE_ORIGIN: 'https://pose-engine:8001',
  POSE_ENGINE_TLS_KEY_FILE: '/run/secrets/engine-client.key',
  POSE_ENGINE_TLS_CERT_FILE: '/run/secrets/engine-client.crt',
  POSE_ENGINE_TLS_CA_FILE: '/run/secrets/engine-ca.crt',
}));
const ragPath = resolve(root, process.env.SMARTGYM_RAG_SOURCE || '../smart-gym-ai/services/kb_rag');
const revisionFiles = process.env.SMARTGYM_RAG_PRESERVE_RELEASE === 'true'
  ? (await readdir(join(ragPath, 'kb_service'))).filter(f => f.endsWith('.py')).sort()
  : ['app.py', 'knowledge.py', 'chatbot.py', 'presentation.py', 'grounding.py', 'observation_chat.py'];
const revision = createHash('sha256').update(Buffer.concat(await Promise.all(
  revisionFiles.map(file => readFile(join(ragPath, 'kb_service', file))),
))).digest('hex').slice(0, 16);
const ragTokenFile = join(directory, 'web', 'rag-token');
await saveIfMissing(ragTokenFile, secret());
await prepareComposeRagIndex(process.env.SMARTGYM_RAG_INDEX_DIR || join(ragPath, 'data', 'index'), join(directory, 'rag-index'), join(directory, 'web', 'rag-sources.json'), {
  approvedSourceFile: process.env.SMARTGYM_RAG_SOURCES_FILE,
  preserveVersion: process.env.SMARTGYM_RAG_PRESERVE_RELEASE === 'true',
});
await saveIfMissing(join(directory, 'rag.provider.env'), envText({ KB_INTERNAL_TOKEN: (await readFile(ragTokenFile, 'utf8')).trim() }));
await saveIfMissing(join(directory, 'web.rag.env'), envText({
  BFF_RAG_ORIGIN: 'https://rag:8010', BFF_RAG_RUNTIME_REVISION: revision, ...certs('BFF_RAG_TLS', 'client'),
  BFF_RAG_TOKEN_FILE: '/run/secrets/rag-token', BFF_RAG_SOURCES_FILE: '/run/secrets/rag-sources.json',
}));
if (process.env.SMARTGYM_RAG_PRESERVE_RELEASE === 'true') {
  const webEnv = join(directory, 'web.rag.env');
  const previous = await readFile(webEnv, 'utf8');
  const updated = previous.replace(/^BFF_RAG_RUNTIME_REVISION=.*$/m, 'BFF_RAG_RUNTIME_REVISION=' + revision);
  if (updated !== previous) await writeFile(webEnv, updated, {mode: 0o600});
}
for (const role of ['catalog', 'pose']) {
  const objects = role + '-objects';
  const folder = join(directory, objects);
  const credentialsFile = join(directory, objects + '.env');
  const access = 'smartgym-' + role + '-' + randomBytes(8).toString('hex');
  await saveIfMissing(credentialsFile, envText({ RUSTFS_ACCESS_KEY: access, RUSTFS_SECRET_KEY: secret() }));
  const credentials = Object.fromEntries((await readFile(credentialsFile, 'utf8')).trim().split(/\r?\n/).map(line => line.split('=')));
  await saveIfMissing(join(folder, 'rustfs_key.pem'), await readFile(join(folder, 'server.key')));
  await saveIfMissing(join(folder, 'rustfs_cert.pem'), await readFile(join(folder, 'server.crt')));
  const endpoint = 'https://' + objects + ':9000';
  const shared = { AWS_ACCESS_KEY_ID: credentials.RUSTFS_ACCESS_KEY, AWS_SECRET_ACCESS_KEY: credentials.RUSTFS_SECRET_KEY,
    NODE_EXTRA_CA_CERTS: '/run/secrets/ca.crt', S3_BOOTSTRAP_ENDPOINT: endpoint, S3_BOOTSTRAP_BUCKET: 'smartgym-' + role + '-private' };
  await saveIfMissing(join(directory, role + '.storage.env'), envText(role === 'catalog' ? {
    ...shared, CATALOG_MEDIA_S3_ENDPOINT: endpoint, CATALOG_MEDIA_BUCKET: shared.S3_BOOTSTRAP_BUCKET,
    CATALOG_MEDIA_REGION: 'us-east-1', CATALOG_MEDIA_CLAMD_HOST: 'clamav', CATALOG_MEDIA_CLAMD_PORT: '3310',
  } : {
    ...shared, POSE_S3_ENDPOINT: endpoint, POSE_S3_BUCKET: shared.S3_BOOTSTRAP_BUCKET, POSE_S3_REGION: 'us-east-1',
  }));
}
const brokerDir = join(directory, 'broker');
const authFile = join(directory, 'broker-credentials.json');
const publishers = {
  identity: 'identity\\.email-action\\.requested\\.v1',
  workout: 'workout\\.(occurrence|session)\\.changed\\.v1',
  catalog: 'catalog\\.exercise\\.(published|updated|unpublished)\\.v1',
};
const names = [...Object.keys(publishers), 'notification'];
await saveIfMissing(authFile, JSON.stringify(Object.fromEntries(names.map(name => [name, secret()]))));
const brokerPasswords = JSON.parse(await readFile(authFile, 'utf8'));
const vhost = 'smartgym';
const events = 'smartgym.events.v1';
const topology = { vhosts: [{ name: vhost }], users: [], permissions: [], topic_permissions: [],
  exchanges: [{ name: events, vhost, type: 'topic', durable: true, auto_delete: false, internal: false, arguments: {} }],
  queues: [], bindings: [] };
for (const name of names) {
  const salt = randomBytes(4);
  const hash = createHash('sha256').update(salt).update(brokerPasswords[name]).digest();
  topology.users.push({ name, password_hash: Buffer.concat([salt, hash]).toString('base64'),
    hashing_algorithm: 'rabbit_password_hashing_sha256', tags: [] });
  topology.permissions.push({ user: name, vhost, configure: '^$', write: publishers[name] ? '^smartgym\\.events\\.v1$' : '^$',
    read: name === 'notification' ? '^smartgym\\.notification\\.(email|workout)\\.v1$' : '^$' });
  // T73: Notification republishes failed messages to its retry exchanges.
  if (name === 'notification') topology.permissions.at(-1).write = '^smartgym\\.(email|workout)\\.retry\\.v1$';
  if (publishers[name]) topology.topic_permissions.push({ user: name, vhost, exchange: events, write: '^' + publishers[name] + '$', read: '^$' });
}
for (const [kind, queueBase, routingKeys] of [
  ['email', 'smartgym.notification.email', ['identity.email-action.requested.v1']],
  ['workout', 'smartgym.notification.workout', ['workout.occurrence.changed.v1', 'workout.session.changed.v1']],
  ['catalog', 'smartgym.rag.catalog', ['catalog.exercise.published.v1', 'catalog.exercise.updated.v1', 'catalog.exercise.unpublished.v1']],
]) {
  const dlx = 'smartgym.' + kind + '.dlx.v1';
  const queue = queueBase + '.v1';
  const dead = queueBase + '.dlq.v1';
  topology.exchanges.push({ name: dlx, vhost, type: 'direct', durable: true, auto_delete: false, internal: false, arguments: {} });
  topology.queues.push(
    { name: queue, vhost, durable: true, auto_delete: false, arguments: { 'x-queue-type': 'quorum',
      'x-dead-letter-exchange': dlx, 'x-dead-letter-routing-key': 'rejected' } },
    { name: dead, vhost, durable: true, auto_delete: false, arguments: { 'x-queue-type': 'quorum' } },
  );
  for (const [source, destination, routing_key] of [[dlx, dead, 'rejected'], ...routingKeys.map(key => [events, queue, key])]) {
    topology.bindings.push({ source, vhost, destination, destination_type: 'queue', routing_key, arguments: {} });
  }
  if (kind === 'catalog') continue;
  // T73: retry with delay; after the TTL the message returns to the work queue with its routing key.
  const retry = 'smartgym.' + kind + '.retry.v1', requeue = 'smartgym.' + kind + '.requeue.v1', delay = queueBase + '.retry.v1';
  for (const name of [retry, requeue]) topology.exchanges.push({ name, vhost, type: 'topic', durable: true, auto_delete: false, internal: false, arguments: {} });
  topology.queues.push({ name: delay, vhost, durable: true, auto_delete: false,
    arguments: { 'x-queue-type': 'quorum', 'x-message-ttl': 30000, 'x-dead-letter-exchange': requeue } });
  topology.bindings.push({ source: retry, vhost, destination: delay, destination_type: 'queue', routing_key: '#', arguments: {} });
  for (const routing_key of routingKeys) topology.bindings.push({ source: requeue, vhost, destination: queue, destination_type: 'queue', routing_key, arguments: {} });
}
await saveIfMissing(join(brokerDir, 'definitions.json'), JSON.stringify(topology));
for (const name of names) {
  const values = { [name.toUpperCase() + '_AMQP_URL']: 'amqps://' + name + ':' + brokerPasswords[name] + '@broker:5671/' + vhost,
    AMQP_CA_FILE: '/run/secrets/ca.crt' };
  if (name === 'notification') Object.assign(values, {
    SMTP_HOST: 'mail', SMTP_PORT: '1025', SMTP_FROM: 'smartgym@smartgym.test', SMTP_SECURE: 'false', SMTP_CA_FILE: '/run/secrets/ca.crt',
  });
  await saveIfMissing(join(directory, name + '.infrastructure.env'), envText(values));
}
const database = { SMARTGYM_WEB_ORIGIN: webOrigin, POSTGRES_ADMIN_PASSWORD: secret() };
for (const name of [...services, 'chat']) {
  const password = secret();
  database[name.toUpperCase() + '_DB_PASSWORD'] = password;
  database[name.toUpperCase() + '_DATABASE_URL'] = 'postgresql://smartgym_' + name + ':' + password + '@' + name + '-db:5432/smartgym_' + name;
}
await saveIfMissing(join(root, '.env'), envText(database));
// Existing .env files predate the shared PostgreSQL server (ADR 0030): add its admin password once.
{
  const envFile = join(root, '.env'), current = await readFile(envFile, 'utf8');
  if (!/^POSTGRES_ADMIN_PASSWORD=/m.test(current)) {
    const separator = current.endsWith('\n') || current === '' ? '' : '\n';
    await writeFile(envFile, current + separator + 'POSTGRES_ADMIN_PASSWORD=' + secret() + '\n', { mode: 0o600 });
  }
}
console.log('Created missing local Compose credentials and internal service configuration.');
console.log('Review the RAG source registry before enabling citation responses.');
