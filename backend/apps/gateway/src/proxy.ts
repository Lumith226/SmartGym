import { randomUUID } from 'node:crypto';
import { Agent, request as httpsRequest, type RequestOptions } from 'node:https';
import { Agent as HttpAgent, request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { pipeline } from 'node:stream';
import type { GatewayConfig, GatewayTls } from './config.js';
import { forwardRequestHeaders, forwardResponseHeaders, normalizeAddress } from './forward.js';

const REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export function problem(res: ServerResponse, status: number, code: string, requestId: string): void {
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(status, {
    'content-type': 'application/problem+json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-request-id': requestId,
    connection: 'close',
  });
  res.end(JSON.stringify({ type: 'about:blank', title: 'Không thể thực hiện yêu cầu', status, code, requestId }));
}

/**
 * Streams HTTP requests and WebSocket upgrades to Web: plain HTTP on the private network
 * (`next start`, T67) or mutual TLS when the origin is https.
 * Bodies are never buffered or parsed, so uploads and SSE chat behave as before.
 * Routing rules and policies (auth, rate limit) are added in front of this, route by route.
 */
export class UpstreamProxy {
  private readonly origin: URL;
  private readonly agent: Agent | HttpAgent;
  private readonly send: typeof httpsRequest;
  private readonly tls: GatewayTls['upstream'];
  private readonly idleTimeoutMs: number;

  constructor(config: GatewayConfig, tls: GatewayTls) {
    this.origin = new URL(config.GATEWAY_UPSTREAM_ORIGIN);
    this.tls = tls.upstream;
    this.idleTimeoutMs = config.GATEWAY_UPSTREAM_IDLE_TIMEOUT_MS;
    const secure = this.origin.protocol === 'https:';
    this.agent = secure ? new Agent({ keepAlive: true, maxSockets: 256, ...this.tls, minVersion: 'TLSv1.2' }) : new HttpAgent({ keepAlive: true, maxSockets: 256 });
    this.send = secure ? httpsRequest : httpRequest as unknown as typeof httpsRequest;
  }

  private options(req: IncomingMessage, headers: ReturnType<typeof forwardRequestHeaders>, agent: Agent | HttpAgent | false): RequestOptions {
    const secure = this.origin.protocol === 'https:';
    return {
      protocol: this.origin.protocol,
      hostname: this.origin.hostname,
      port: this.origin.port || (secure ? 443 : 80),
      method: req.method,
      path: req.url,
      headers,
      agent: agent as Agent | false,
      ...(secure ? { ...this.tls, minVersion: 'TLSv1.2' as const } : {}),
    };
  }

  /** Request id for correlation: reuse a well-formed one, otherwise create it. */
  static requestId(req: IncomingMessage): string {
    // pino-http already assigned the id used in access logs. Reuse it so a
    // generated id remains the same in logs, the upstream request and the response.
    const loggedId = (req as IncomingMessage & { id?: unknown }).id;
    if (typeof loggedId === 'string' && REQUEST_ID.test(loggedId)) return loggedId;
    const header = req.headers['x-request-id'];
    return typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID();
  }

  http = (req: IncomingMessage, res: ServerResponse): void => {
    const requestId = UpstreamProxy.requestId(req);
    res.setHeader('x-request-id', requestId);
    const headers = forwardRequestHeaders(req.headers, { clientIp: normalizeAddress(req.socket.remoteAddress), requestId });
    const attempt = (retry: boolean) => {
    const upstream = this.send(this.options(req, headers, retry ? false : this.agent), upstreamRes => {
      if (res.destroyed || res.writableEnded) { upstreamRes.destroy(); return; }
      const outgoing = forwardResponseHeaders(upstreamRes.headers);
      if (res.getHeader('cache-control') === 'private, no-store') outgoing['cache-control'] = 'private, no-store';
      // Cookies the BFF refresh step already set (T66) must survive the upstream's own Set-Cookie.
      const preset = res.getHeader('set-cookie');
      if (preset !== undefined) {
        const own = outgoing['set-cookie'];
        outgoing['set-cookie'] = [...[preset].flat().map(String), ...(own === undefined ? [] : [own].flat().map(String))];
      }
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.statusMessage, outgoing);
      pipeline(upstreamRes, res, () => undefined);
    });
    upstream.setTimeout(this.idleTimeoutMs, () => upstream.destroy(new Error('upstream idle timeout')));
    upstream.on('error', () => {
      if (!retry && upstream.reusedSocket && ['GET', 'HEAD'].includes(req.method ?? '') && !res.headersSent && !res.destroyed) { attempt(true); return; }
      if (!res.headersSent && String(req.headers.accept).includes('text/html')) {
        res.writeHead(502, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
        res.end('<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width"><title>Kết nối tạm gián đoạn</title><main><h1>Kết nối tạm gián đoạn</h1><p>Vui lòng tải lại trang sau ít giây.</p><a href="/">Về trang chủ</a></main></html>');
      } else problem(res, 502, 'UPSTREAM_UNAVAILABLE', requestId);
    });
    // A client that goes away must not leave the upstream request (e.g. an SSE stream) running.
    res.on('close', () => { if (!res.writableFinished) upstream.destroy(); });
    if (retry) upstream.end();
    else pipeline(req, upstream, () => undefined);
    };
    attempt(false);
  };

  upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const requestId = UpstreamProxy.requestId(req);
    const kind = req.headers.upgrade;
    if (typeof kind !== 'string' || kind.toLowerCase() !== 'websocket') { socket.destroy(); return; }
    const headers = forwardRequestHeaders(req.headers, { clientIp: normalizeAddress((req.socket as { remoteAddress?: string }).remoteAddress), requestId, upgrade: kind });
    const upstream = this.send(this.options(req, headers, false));
    const refuse = (status: number, text: string) => {
      if (socket.writable) socket.end('HTTP/1.1 ' + status + ' ' + text + '\r\nconnection: close\r\ncontent-length: 0\r\n\r\n');
    };
    upstream.setTimeout(this.idleTimeoutMs, () => upstream.destroy(new Error('upstream idle timeout')));
    upstream.on('upgrade', (upstreamRes, upstreamSocket, upstreamHead) => {
      const lines = ['HTTP/1.1 101 Switching Protocols'];
      for (let index = 0; index < upstreamRes.rawHeaders.length; index += 2) {
        lines.push(upstreamRes.rawHeaders[index] + ': ' + upstreamRes.rawHeaders[index + 1]);
      }
      upstream.setTimeout(0);
      upstreamSocket.setTimeout(0);
      socket.write(lines.join('\r\n') + '\r\n\r\n');
      if (upstreamHead.length) socket.write(upstreamHead);
      if (head.length) upstreamSocket.write(head);
      const close = () => { socket.destroy(); upstreamSocket.destroy(); };
      socket.on('error', close);
      upstreamSocket.on('error', close);
      socket.on('close', close);
      upstreamSocket.on('close', close);
      socket.pipe(upstreamSocket);
      upstreamSocket.pipe(socket);
    });
    // The upstream answered with a normal response (for example 401): relay it and close.
    upstream.on('response', upstreamRes => {
      const outgoing = forwardResponseHeaders(upstreamRes.headers);
      outgoing.connection = 'close';
      const lines = ['HTTP/1.1 ' + upstreamRes.statusCode + ' ' + (upstreamRes.statusMessage ?? '')];
      for (const [name, value] of Object.entries(outgoing)) {
        for (const item of Array.isArray(value) ? value : [value]) lines.push(name + ': ' + item);
      }
      socket.write(lines.join('\r\n') + '\r\n\r\n');
      pipeline(upstreamRes, socket, () => undefined);
    });
    upstream.on('error', () => refuse(502, 'Bad Gateway'));
    socket.on('error', () => upstream.destroy());
    upstream.end();
  };

  onModuleDestroy(): void {
    this.agent.destroy();
  }

  /** Readiness probe: the upstream answers its own readiness endpoint over mutual TLS. */
  async probeUpstream(signal: AbortSignal): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const secure = this.origin.protocol === 'https:';
      const probe = this.send({
        protocol: this.origin.protocol, hostname: this.origin.hostname, port: this.origin.port || (secure ? 443 : 80),
        path: '/health/ready', method: 'GET', agent: false, signal, ...(secure ? this.tls : {}),
      }, res => {
        res.resume();
        res.statusCode === 200 ? resolve() : reject(new Error('upstream not ready'));
      });
      probe.on('error', reject);
      probe.end();
    });
  }
}
