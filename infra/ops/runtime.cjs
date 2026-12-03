const { randomUUID } = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { Server } = require('node:http');
const { Server: HttpsServer } = require('node:https');
const { ROOT_CONTEXT, context, trace, metrics } = require('@opentelemetry/api');
const telemetryEnabled = process.env.OTEL_SDK_DISABLED === 'false';
if (telemetryEnabled) require('@opentelemetry/auto-instrumentations-node/register');

const requestContext = new AsyncLocalStorage();
const service = process.env.OTEL_SERVICE_NAME || 'smartgym';
const write = process.stdout.write.bind(process.stdout);
const pending = [];
const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
const meter = metrics.getMeter('smartgym.runtime');
const internalHosts = new Set(['identity', 'catalog', 'workout', 'progress', 'notification', 'pose', 'pose-engine', 'rag']);
const outgoing = require('node:http').ClientRequest.prototype;
const end = outgoing.end;
outgoing.end = function (...args) {
  const id = requestContext.getStore()?.requestId;
  if (id && !this.headersSent && internalHosts.has(this.host)) this.setHeader('x-smartgym-request-id', id);
  return end.apply(this, args);
};
const requests = meter.createCounter('smartgym.http.requests');
const duration = meter.createHistogram('smartgym.http.duration', { unit: 's' });
meter.createObservableGauge('smartgym.process.rss', { unit: 'By' })
  .addCallback(observation => observation.observe(process.memoryUsage.rss(), { 'service.name': service }));
function log(level, entry) {
  const record = { timestamp: new Date().toISOString(), service, level, ...requestContext.getStore(), ...entry };
  const message = JSON.stringify(record);
  write(message + '\n');
  if (telemetryEnabled && endpoint && pending.length < 512) pending.push({
    timeUnixNano: String(BigInt(Date.now()) * 1000000n), severityText: level.toUpperCase(),
    body: { stringValue: message }, traceId: record.traceId,
    attributes: [{ key: 'level', value: { stringValue: level } }],
  });
}

if (telemetryEnabled && endpoint) {
  let exporting = false;
  setInterval(async () => {
    if (exporting || !pending.length) return;
    exporting = true;
    const logRecords = pending.splice(0);
    try {
      await context.with(ROOT_CONTEXT, () =>
        fetch(new URL('/v1/logs', endpoint), {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ resourceLogs: [{ resource: { attributes: [{ key: 'service.name',
            value: { stringValue: service } }] }, scopeLogs: [{ scope: { name: 'smartgym.runtime' }, logRecords }] }] }),
          signal: AbortSignal.timeout(2000),
        }));
    } catch {
      // The JSON lines remain available through the Docker logging driver.
    } finally { exporting = false; }
  }, 1000).unref();
}
// Sentry (T76): runtime errors go to Sentry when SENTRY_DSN is set. The event carries the same
// fields as the JSON log line (service, message, error code, request and trace id), never request
// bodies, headers or user data. At most 30 events a minute per process; sending never blocks.
const sentry = (() => {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return undefined;
  try {
    const url = new URL(dsn);
    const project = url.pathname.replace(/^\/+/, '');
    if (url.protocol !== 'https:' || !url.username || !/^\d+$/.test(project)) throw new Error();
    return { envelope: new URL('/api/' + project + '/envelope/', url.origin), key: url.username, dsn: url.origin.replace('//', '//' + url.username + '@') + '/' + project };
  } catch { write(JSON.stringify({ level: 'warn', service, message: 'Invalid SENTRY_DSN; Sentry disabled' }) + '\n'); return undefined; }
})();
let sentryWindow = 0, sentrySent = 0;
function report(message, extra = {}, error) {
  if (!sentry) return Promise.resolve();
  const minute = Math.floor(Date.now() / 60000);
  if (minute !== sentryWindow) { sentryWindow = minute; sentrySent = 0; }
  if (++sentrySent > 30) return Promise.resolve();
  const eventId = randomUUID().replaceAll('-', '');
  const event = {
    event_id: eventId, timestamp: Date.now() / 1000, platform: 'node', level: 'error', logger: service,
    server_name: service, environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.SENTRY_RELEASE, tags: { service, ...(extra.errorCode ? { errorCode: extra.errorCode } : {}) },
    extra: { ...requestContext.getStore(), ...extra },
    ...(error instanceof Error ? { exception: { values: [{ type: error.name, value: String(error.message).slice(0, 500),
      stacktrace: { frames: String(error.stack ?? '').split('\n').slice(1, 30).reverse().map(line => ({ function: line.trim().slice(0, 200) })) } }] } }
      : { message: { formatted: String(message).slice(0, 500) } }),
  };
  const body = JSON.stringify({ event_id: eventId, dsn: sentry.dsn, sent_at: new Date().toISOString() }) + '\n' +
    JSON.stringify({ type: 'event' }) + '\n' + JSON.stringify(event);
  return context.with(ROOT_CONTEXT, () => fetch(sentry.envelope, {
    method: 'POST', body, signal: AbortSignal.timeout(3000),
    headers: { 'content-type': 'application/x-sentry-envelope', 'x-sentry-auth': 'Sentry sentry_version=7, sentry_client=smartgym-runtime/1.0, sentry_key=' + sentry.key },
  })).then(() => undefined, () => undefined);
}
if (sentry) {
  // Keeps Node's default outcome (print the error, exit 1) but gives the report up to 2.5 s to leave.
  // Unhandled rejections arrive here too, with origin 'unhandledRejection'.
  process.on('uncaughtException', (error, origin) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + '\n');
    log('error', { message: origin === 'unhandledRejection' ? 'Unhandled promise rejection' : 'Uncaught exception' });
    setTimeout(() => process.exit(1), 2500);
    void report(origin, {}, error).finally(() => process.exit(1));
  });
}

for (const [method, level] of [['log', 'info'], ['info', 'info'], ['warn', 'warn'], ['error', 'error']]) {
  console[method] = (...args) => {
    const entry = { message: typeof args[0] === 'string' ? args[0] : 'Application event',
      ...(typeof args[1]?.code === 'string' ? { errorCode: args[1].code } : {}) };
    log(level, entry);
    if (level === 'error') void report(entry.message, entry, args.find(arg => arg instanceof Error));
  };
}

for (const prototype of [Server.prototype, HttpsServer.prototype]) {
  const emit = prototype.emit;
  prototype.emit = function (event, ...args) {
    if (event !== 'request') return emit.call(this, event, ...args);
    const [req, res] = args;
    const started = performance.now();
    // Gateway establishes the public correlation id. Other services accept it
    // only on an authenticated internal TLS connection.
    const incoming = service === 'gateway' ? req.headers['x-request-id'] : req.socket.authorized && req.headers['x-smartgym-request-id'];
    const requestId = typeof incoming === 'string' && /^[A-Za-z0-9._-]{8,128}$/.test(incoming) ? incoming : randomUUID();
    req.headers['x-request-id'] = requestId;
    const traceId = trace.getSpan(context.active())?.spanContext().traceId;
    const fields = { requestId, ...(traceId ? { traceId } : {}) };
    res.setHeader('x-request-id', requestId);
    res.once('finish', () => {
      const elapsed = performance.now() - started;
      const attributes = { 'service.name': service, 'status.class': Math.floor(res.statusCode / 100) + 'xx' };
      requests.add(1, attributes);
      duration.record(elapsed / 1000, attributes);
      log(res.statusCode >= 500 ? 'error' : 'info', {
        ...fields, event: 'request_complete', method: req.method, status: res.statusCode,
        durationMs: Math.round(elapsed),
      });
      if (res.statusCode >= 500 && res.statusCode !== 503) void requestContext.run(fields, () => report('HTTP ' + res.statusCode + ' ' + req.method, { status: res.statusCode }));
    });
    return requestContext.run(fields, () => emit.call(this, event, ...args));
  };
}
