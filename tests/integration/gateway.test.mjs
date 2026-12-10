import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer as httpsServer, request } from 'node:https';
import { connect } from 'node:tls';
import { once } from 'node:events';
import { createServer as netServer } from 'node:net';
import { join, resolve } from 'node:path';
import { X509Certificate } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { createTestTls } = require('../../backend/apps/identity/test/tls.cjs');
const gatewayDir = resolve(import.meta.dirname, '../../backend/apps/gateway');

const freePort = () => new Promise((resolvePort, reject) => {
  const probe = netServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolvePort(port)); });
});

let tls, upstream, upstreamPort, gateway, gatewayPort, output = '';
const seen = [];
let upstreamHandler;

before(async () => {
  tls = await createTestTls();
  upstreamPort = await freePort();
  upstream = httpsServer({
    key: tls.clients.server.key, cert: tls.clients.server.cert, ca: tls.ca,
    requestCert: true, rejectUnauthorized: true,
  }, (req, res) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, fingerprint: req.socket.getPeerCertificate().fingerprint256 });
    upstreamHandler(req, res);
  });
  upstream.on('upgrade', (req, socket) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, upgrade: true });
    if (req.url === '/refused') { socket.end('HTTP/1.1 401 Unauthorized\r\ncontent-length: 0\r\n\r\n'); return; }
    socket.write('HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: test\r\n\r\n');
    socket.on('data', chunk => socket.write(Buffer.concat([Buffer.from('echo:'), chunk])));
  });
  await new Promise(resolveListen => upstream.listen(upstreamPort, '127.0.0.1', resolveListen));
  gatewayPort = await freePort();
  await startGateway(upstreamPort);
});

async function startGateway(port) {
  gateway = spawn(process.execPath, ['--require', resolve(import.meta.dirname, '../../infra/ops/runtime.cjs'), 'dist/main.js'], {
    cwd: gatewayDir, windowsHide: true,
    env: {
      ...process.env, NODE_ENV: 'production', LOG_LEVEL: 'info', OTEL_SERVICE_NAME: 'gateway', OTEL_SDK_DISABLED: 'true', GATEWAY_HOST: '127.0.0.1', GATEWAY_PORT: String(gatewayPort),
      GATEWAY_TLS_KEY_FILE: join(tls.directory, 'server.key'), GATEWAY_TLS_CERT_FILE: join(tls.directory, 'server.crt'),
      GATEWAY_UPSTREAM_ORIGIN: 'https://127.0.0.1:' + port, GATEWAY_UPSTREAM_KEY_FILE: join(tls.directory, 'gateway.key'),
      GATEWAY_UPSTREAM_CERT_FILE: join(tls.directory, 'gateway.crt'), GATEWAY_UPSTREAM_CA_FILE: join(tls.directory, 'ca.crt'),
      GATEWAY_UPSTREAM_IDLE_TIMEOUT_MS: '3000',
    },
  });
  gateway.stdout.on('data', data => { output += data; });
  gateway.stderr.on('data', data => { output += data; });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (gateway.exitCode !== null) throw new Error('Gateway exited: ' + output);
    if ((await call('/health/live').catch(() => ({ status: 0 }))).status === 200) return;
    await delay(100);
  }
  throw new Error('Gateway did not start: ' + output);
}

after(async () => {
  gateway?.kill();
  await new Promise(resolveClose => upstream?.close(resolveClose) ?? resolveClose());
  upstream?.closeAllConnections?.();
  await tls?.stop();
});

function call(path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolveCall, reject) => {
    const req = request({ host: '127.0.0.1', port: gatewayPort, path, method, headers, ca: tls.ca, agent: false }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolveCall({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('forwards method, path, body and status, and presents the gateway client certificate', async () => {
  seen.length = 0;
  upstreamHandler = (req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      res.writeHead(201, { 'content-type': 'application/json', 'set-cookie': ['a=1; Secure', 'b=2; Secure'] });
      res.end(JSON.stringify({ received: Buffer.concat(chunks).toString('utf8') }));
    });
  };
  const response = await call('/dang-ky?x=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"Push"}' });
  assert.equal(response.status, 201);
  assert.deepEqual(JSON.parse(response.body), { received: '{"name":"Push"}' });
  assert.deepEqual(response.headers['set-cookie'], ['a=1; Secure', 'b=2; Secure']);
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].url, '/dang-ky?x=1');
  assert.equal(seen[0].fingerprint, new X509Certificate(tls.clients.gateway.cert).fingerprint256);
});

test('replaces client-supplied forwarding headers with the real peer address', async () => {
  seen.length = 0;
  upstreamHandler = (_req, res) => res.end('ok');
  const response = await call('/dang-nhap', { headers: {
    'x-forwarded-for': '203.0.113.9', 'x-smartgym-client-ip': '203.0.113.9', 'x-real-ip': '203.0.113.9',
    forwarded: 'for=203.0.113.9', 'x-request-id': 'bad id with spaces', connection: 'keep-alive, x-secret', 'x-secret': 'drop-me',
    'x-smartgym-request-id': '00000000-0000-0000-0000-000000000000',
    'x-forwarded-host': 'evil.test', 'x-forwarded-port': '80', 'x-forwarded-server': 'evil.test',
  } });
  assert.equal(response.status, 200);
  const headers = seen[0].headers;
  assert.equal(headers['x-smartgym-client-ip'], '127.0.0.1');
  assert.equal(headers['x-forwarded-for'], '127.0.0.1');
  assert.equal(headers['x-forwarded-proto'], 'https');
  assert.equal(headers['x-real-ip'], undefined);
  assert.equal(headers.forwarded, undefined);
  assert.equal(headers['x-forwarded-host'], undefined);
  assert.equal(headers['x-forwarded-port'], undefined);
  assert.equal(headers['x-forwarded-server'], undefined);
  assert.equal(headers['x-secret'], undefined);
  assert.match(headers['x-request-id'], /^[0-9a-f-]{36}$/);
  assert.equal(headers['x-smartgym-request-id'], headers['x-request-id']);
  assert.equal(response.headers['x-request-id'], headers['x-request-id']);
  let accessLog;
  for (let attempt = 0; attempt < 30; attempt++) {
    accessLog = output.split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } })
      .find(entry => entry.req?.path === '/dang-nhap' && entry.res);
    if (accessLog) break;
    await delay(50);
  }
  assert.equal(accessLog?.req.id, headers['x-request-id'], 'access log, upstream and client share one correlation id');
});

test('keeps a well-formed request id', async () => {
  seen.length = 0;
  upstreamHandler = (_req, res) => res.end('ok');
  const response = await call('/', { headers: { 'x-request-id': 'edge-request-1234' } });
  assert.equal(seen[0].headers['x-request-id'], 'edge-request-1234');
  assert.equal(response.headers['x-request-id'], 'edge-request-1234');
});

test('streams server-sent events without buffering', async () => {
  upstreamHandler = (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write('data: one\n\n');
    setTimeout(() => { res.write('data: two\n\n'); res.end(); }, 600);
  };
  const started = Date.now();
  const first = await new Promise((resolveFirst, reject) => {
    const req = request({ host: '127.0.0.1', port: gatewayPort, path: '/?stream=1', ca: tls.ca, agent: false }, res => {
      res.once('data', chunk => { resolveFirst({ chunk: chunk.toString(), elapsed: Date.now() - started }); res.destroy(); });
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(first.chunk, 'data: one\n\n');
  assert.ok(first.elapsed < 500, 'first event arrived after ' + first.elapsed + 'ms');
});

test('stops the upstream request when the client disconnects', async () => {
  let closed;
  const upstreamClosed = new Promise(resolveClosed => { closed = resolveClosed; });
  upstreamHandler = (req, res) => { res.writeHead(200); res.write('start'); req.socket.on('close', closed); };
  await new Promise((resolveCall, reject) => {
    const req = request({ host: '127.0.0.1', port: gatewayPort, path: '/?slow=1', ca: tls.ca, agent: false }, res => {
      res.once('data', () => { res.destroy(); resolveCall(); });
    });
    req.on('error', reject);
    req.end();
  });
  await Promise.race([upstreamClosed, delay(3000).then(() => { throw new Error('upstream request was not cancelled'); })]);
});

test('relays WebSocket upgrades in both directions', async () => {
  seen.length = 0;
  const socket = connect({ host: '127.0.0.1', port: gatewayPort, ca: tls.ca, servername: 'localhost' });
  await once(socket, 'secureConnect');
  socket.write('GET /ui/socket HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGVzdA==\r\nSec-WebSocket-Version: 13\r\nX-Smartgym-Client-Ip: 203.0.113.9\r\n\r\n');
  let received = '';
  socket.on('data', chunk => { received += chunk; });
  for (let attempt = 0; attempt < 30 && !received.includes('\r\n\r\n'); attempt++) await delay(50);
  assert.match(received, /^HTTP\/1\.1 101 /);
  socket.write('ping');
  for (let attempt = 0; attempt < 30 && !received.includes('echo:ping'); attempt++) await delay(50);
  assert.ok(received.endsWith('echo:ping'));
  socket.destroy();
  assert.equal(seen[0].upgrade, true);
  assert.equal(seen[0].headers['x-smartgym-client-ip'], '127.0.0.1');
});

test('relays an upstream refusal of a WebSocket upgrade', async () => {
  const socket = connect({ host: '127.0.0.1', port: gatewayPort, ca: tls.ca, servername: 'localhost' });
  await once(socket, 'secureConnect');
  socket.write('GET /refused HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGVzdA==\r\nSec-WebSocket-Version: 13\r\n\r\n');
  let received = '';
  socket.on('data', chunk => { received += chunk; });
  await once(socket, 'close');
  assert.match(received, /^HTTP\/1\.1 401 /);
});

test('health: live answers on its own, ready reflects the upstream', async () => {
  upstreamHandler = (req, res) => { res.writeHead(req.url === '/health/ready' ? 200 : 404); res.end('{}'); };
  assert.equal((await call('/health/live')).status, 200);
  const ready = await call('/health/ready');
  assert.equal(ready.status, 200);
  assert.equal(JSON.parse(ready.body).info.web.status, 'up');
});

test('BFF routes stay in the gateway and fail closed when the BFF is disabled', async () => {
  seen.length = 0;
  for (const path of ['/api/v1/me', '/api/v1/workout-plans', '/api/v1/admin/exercises']) {
    const response = await call(path);
    assert.equal(response.status, path === '/api/v1/me' ? 503 : 401, path);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.equal((await call('/internal/v1/identity/jwks')).status, 404);
  assert.equal(seen.length, 0);
});

test('returns a problem response when the upstream is down, and ready turns 503', async () => {
  const dead = await freePort();
  gateway.kill();
  await once(gateway, 'exit');
  await startGateway(dead);
  const response = await call('/dang-nhap');
  assert.equal(response.status, 502);
  assert.match(response.headers['content-type'], /application\/problem\+json/);
  assert.equal(JSON.parse(response.body).code, 'UPSTREAM_UNAVAILABLE');
  const ready = await call('/health/ready');
  assert.equal(ready.status, 503);
  assert.equal((await call('/health/live')).status, 200);
  assert.doesNotMatch(ready.body, /127\.0\.0\.1|ECONN/);
});
