// Moves local data from the six per-service PostgreSQL containers (before ADR 0030)
// into the shared `postgres` service. Old volumes are never deleted, so rolling back
// means checking out the previous compose.yaml.
//
// Usage: node scripts/consolidate-postgres.mjs
//   1. stops writers (API, relay, worker containers),
//   2. dumps each old database (running container, or a temporary one on its volume),
//   3. starts the shared server and restores each dump into the matching empty database.
import { execFile } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const project = process.env.COMPOSE_PROJECT_NAME || 'smartgym';
const compose = ['compose', '--env-file', '.env', '-f', 'infra/compose.yaml'];
const services = ['catalog', 'identity', 'notification', 'workout', 'progress', 'pose'];
const writers = ['web', 'catalog', 'catalog-relay', 'catalog-media-worker', 'identity', 'identity-relay', 'notification',
  'workout', 'workout-relay', 'workout-materializer', 'progress', 'pose', 'pose-worker'];

const docker = async (args, options = {}) =>
  (await run('docker', args, { cwd: root, windowsHide: true, maxBuffer: 1 << 26, ...options })).stdout.trim();
const exists = async (kind, name) => {
  try { await docker([kind, 'inspect', name]); return true; } catch { return false; }
};
const waitReady = async (container, user, database) => {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { await docker(['exec', container, 'pg_isready', '-U', user, '-d', database]); return; } catch {}
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error(`PostgreSQL in ${container} did not become ready`);
};

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = join(root, '.local', 'backups', 'postgres-' + stamp);
await mkdir(backupDir, { recursive: true });

console.log('Stopping writers…');
await docker([...compose, 'stop', ...writers]).catch(() => {});

const dumps = [];
for (const service of services) {
  const role = 'smartgym_' + service, volume = `${project}_${service}-data`, file = join(backupDir, service + '.dump');
  const running = `${project}-${service}-db-1`;
  let container = null, temporary = false;
  if (await exists('container', running) && (await docker(['inspect', '-f', '{{.State.Running}}', running])) === 'true') {
    container = running;
  } else if (await exists('volume', volume)) {
    container = `${project}-${service}-db-export`;
    await docker(['run', '-d', '--rm', '--name', container, '-e', 'POSTGRES_PASSWORD=unused',
      '-v', volume + ':/var/lib/postgresql', 'postgres:18']);
    temporary = true;
  } else {
    console.log(`- ${service}: no old database, skipped`);
    continue;
  }
  try {
    await waitReady(container, role, role);
    await docker(['exec', container, 'pg_dump', '-U', role, '-d', role, '-Fc', '-f', '/tmp/export.dump']);
    await docker(['cp', container + ':/tmp/export.dump', file]);
    console.log(`- ${service}: dumped ${(await stat(file)).size} bytes`);
    dumps.push({ service, role, file });
  } finally {
    if (temporary) await docker(['stop', container]).catch(() => {});
  }
}

console.log('Starting shared PostgreSQL…');
await docker([...compose, 'up', '-d', '--wait', 'postgres']);
const target = (await docker([...compose, 'ps', '-q', 'postgres'])).split('\n')[0];

for (const { service, role, file } of dumps) {
  const tables = await docker(['exec', target, 'psql', '-U', 'smartgym_admin', '-d', role, '-tAc',
    "SELECT count(*) FROM pg_tables WHERE schemaname='public'"]);
  if (tables !== '0') { console.log(`- ${service}: target already has ${tables} tables, not restored`); continue; }
  await docker(['cp', file, target + ':/tmp/' + service + '.dump']);
  // Restore as the service role so it owns every object, exactly like its own migrations would.
  await docker(['exec', target, 'pg_restore', '-U', 'smartgym_admin', '-d', role, '--no-owner', '--role=' + role,
    '--exit-on-error', '/tmp/' + service + '.dump']);
  await docker(['exec', target, 'rm', '/tmp/' + service + '.dump']);
  console.log(`- ${service}: restored`);
}

console.log(`Done. Backups: ${backupDir}`);
console.log('Start the stack with: node scripts/start-compose-local.mjs');
console.log('Old containers can be removed with `docker compose ... up --remove-orphans`; old volumes are kept.');
