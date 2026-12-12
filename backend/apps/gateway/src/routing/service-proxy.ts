import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import { Agent as HttpAgent, request as httpRequest } from 'node:http';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream';
import { ConsecutiveBreaker, BrokenCircuitError, circuitBreaker, handleAll } from 'cockatiel';
import { AuthError, clientIp, problem, requireSameOrigin } from '../auth/http.js';
import { serviceToken } from '../auth/identity.js';
import { adminAssertionForSession, assertionForSession } from '../auth/session.js';
import { forwardResponseHeaders } from '../forward.js';
import { RateLimited, rateLimited, throttle } from '../rate-limit.js';
import { UpstreamProxy } from '../proxy.js';
import { findRoute, loadUpstreams, type Route, type UpstreamConfig } from './routes.js';

// Only these request headers reach a service: never the browser's cookies or Authorization.
const REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'content-length', 'if-match', 'if-none-match', 'idempotency-key',
  'range', 'x-amz-checksum-sha256', 'last-event-id'];

interface Upstream { config: UpstreamConfig; url: URL; agent: HttpAgent | HttpsAgent; breaker: ReturnType<typeof circuitBreaker> }

/** Streams a routed request to its service with timeout and a circuit breaker per upstream (cockatiel). */
export class ServiceRouter {
  private readonly upstreams = new Map<string, Upstream>();

  constructor(private readonly webOrigin: string | undefined, configs = loadUpstreams()) {
    for (const [name, config] of configs) {
      const url = new URL(config.origin);
      const agent = url.protocol === 'https:'
        ? new HttpsAgent({ keepAlive: true, maxSockets: 128, minVersion: 'TLSv1.2', ...config.tls })
        : new HttpAgent({ keepAlive: true, maxSockets: 128 });
      // Five consecutive failures open the breaker for 15 seconds; then one trial request passes.
      this.upstreams.set(name, { config, url, agent, breaker: circuitBreaker(handleAll, { halfOpenAfter: 15000, breaker: new ConsecutiveBreaker(5) }) });
    }
  }

  /** Answers routed requests; resolves false when no route matches. */
  async http(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'https://gateway.invalid');
    const route = findRoute(url.pathname, req.method ?? 'GET');
    if (!route) return false;
    const upstream = this.upstreams.get(route.upstream);
    try {
      if (!upstream) throw new AuthError(503, 'SERVICE_UNAVAILABLE');
      if (route.sameOrigin) {
        if (!this.webOrigin) throw new AuthError(503, upstream.config.code);
        requireSameOrigin(req, this.webOrigin);
      }
      const length = Number(req.headers['content-length'] ?? 0);
      if (!Number.isSafeInteger(length) || length > route.maxBodyBytes || (route.maxBodyBytes === 0 && req.headers['transfer-encoding'])) {
        throw new AuthError(length > route.maxBodyBytes && route.maxBodyBytes > 0 ? 413 : 400, length > route.maxBodyBytes && route.maxBodyBytes > 0 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST');
      }
      const authorization = await this.authorize(req, route);
      await this.forward(req, res, route, upstream, url, authorization);
    } catch (error) {
      if (error instanceof RateLimited) rateLimited(res, error, UpstreamProxy.requestId(req));
      else if (error instanceof AuthError) problem(res, error.status, error.code);
      else problem(res, 503, error instanceof BrokenCircuitError || !upstream ? (upstream?.config.code ?? 'SERVICE_UNAVAILABLE') : upstream.config.code);
    }
    return true;
  }

  private async authorize(req: IncomingMessage, route: Route): Promise<string | undefined> {
    if (route.access === 'public') return undefined;
    const cookie = req.headers.cookie ?? '';
    const assertion = route.access === 'admin' ? await adminAssertionForSession(cookie) : await assertionForSession(cookie);
    await throttle('user', assertion.userId);
    return route.audience ? 'Bearer ' + serviceToken(assertion, route.audience) : undefined;
  }

  private forward(req: IncomingMessage, res: ServerResponse, route: Route, upstream: Upstream, url: URL, authorization?: string): Promise<void> {
    const requestId = UpstreamProxy.requestId(req);
    res.setHeader('x-request-id', requestId);
    const headers: OutgoingHttpHeaders = { 'x-request-id': requestId, 'x-smartgym-client-ip': clientIp(req) };
    for (const name of REQUEST_HEADERS) if (req.headers[name] !== undefined) headers[name] = req.headers[name];
    if (authorization) headers.authorization = authorization;
    if (route.preserveHost) headers.host = req.headers.host;
    const path = (route.rewrite ? route.rewrite(url.pathname) : url.pathname) + url.search;
    const send = upstream.url.protocol === 'https:' ? httpsRequest : httpRequest;
    // preserveHost forwards the browser's Host (needed for presigned URLs); TLS must still be verified against the upstream's own name.
    const tlsName = upstream.url.protocol === 'https:' && !isIP(upstream.url.hostname) ? { servername: upstream.url.hostname } : {};
    // The breaker sees one attempt per request: connection errors, timeouts and 5xx count as failures.
    return upstream.breaker.execute(() => new Promise<void>((resolve, reject) => {
      const outgoing = send(new URL(path, upstream.url), { method: req.method, headers, agent: upstream.agent, ...upstream.config.tls, ...tlsName }, reply => {
        const status = reply.statusCode ?? 502;
        // The client may have gone away while the upstream was answering; piping into a closed response throws.
        if (res.destroyed || res.writableEnded) { reply.destroy(); resolve(); return; }
        if (status >= 500) { reply.resume(); reject(new Error('upstream ' + status)); return; }
        res.writeHead(status, { ...forwardResponseHeaders(reply.headers),
          ...(res.getHeader('cache-control') === 'private, no-store' ? { 'cache-control': 'private, no-store' } : {}),
          'x-content-type-options': 'nosniff' });
        pipeline(reply, res, () => undefined);
        resolve();
      });
      outgoing.setTimeout(route.timeoutMs, () => outgoing.destroy(new Error('upstream timeout')));
      outgoing.on('error', reject);
      // A client that goes away must not leave the upstream request (an SSE stream or upload) running.
      res.on('close', () => { if (!res.writableFinished) outgoing.destroy(); });
      if (req.method === 'GET' || req.method === 'HEAD') outgoing.end();
      else pipeline(req, outgoing, () => undefined);
    }));
  }

  close(): void {
    for (const upstream of this.upstreams.values()) upstream.agent.destroy();
  }
}
