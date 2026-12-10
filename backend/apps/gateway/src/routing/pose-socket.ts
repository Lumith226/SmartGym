import { readFileSync } from 'node:fs';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { TLSSocket } from 'node:tls';
import WebSocket, { WebSocketServer, type RawData } from 'ws';
import { AuthError } from '../auth/http.js';
import { serviceToken, type Assertion } from '../auth/identity.js';
import { assertionForSession } from '../auth/session.js';

/**
 * WebSocket relay for Pose live (`/api/v1/pose/live-sessions/{id}/stream`) and Pose Studio
 * (`/api/pose-studio/live`), T83. The session is checked at the handshake and again every
 * `recheckMs`; the socket closes with 1008 when the session ends, expires or changes user.
 */
export type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;

const PROTOCOL = 'smartgym.pose.v1';
const LIVE_STREAM = /^\/api\/v1\/pose\/live-sessions\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/stream$/i;
const STUDIO_STREAM = '/api/pose-studio/live';
const CLOSE_CODES = new Set([1000, 1001, 1008, 1009, 1011]);

interface Target {
  /** Upstream WebSocket URL for this request. */
  url: (path: string) => URL;
  tls: { key?: string; cert?: string; ca?: string };
  protocol?: string;
  /** Internal JWT audience; the Pose Studio engine has none and relies on mTLS. */
  audience?: string;
  maxPayload: number;
  limit: number;
  handshakeMs: number;
}

const read = (file: string | undefined) => file ? readFileSync(file, 'utf8') : undefined;
const tlsFrom = (prefix: string) => ({ key: read(process.env[prefix + '_KEY_FILE']), cert: read(process.env[prefix + '_CERT_FILE']), ca: read(process.env[prefix + '_CA_FILE']) });

function relay(peer: WebSocket, upstream: WebSocket, cookie: string, initial: Assertion, recheckMs: number, bufferLimit: number): () => void {
  let closed = false, checking = false, expiry: NodeJS.Timeout | undefined;
  const close = (code = 1011) => {
    if (closed) return;
    closed = true;
    clearTimeout(expiry); clearInterval(recheck);
    for (const socket of [peer, upstream]) {
      if (socket.readyState === WebSocket.OPEN) socket.close(code);
      else if (socket.readyState === WebSocket.CONNECTING) socket.terminate();
    }
  };
  const expires = (assertion: Assertion) => {
    clearTimeout(expiry);
    expiry = setTimeout(() => close(1008), Math.max(0, Date.parse(assertion.expiresAt) - Date.now()));
  };
  const recheck = setInterval(async () => {
    if (checking || closed) return;
    checking = true;
    try {
      const assertion = await assertionForSession(cookie);
      if (closed) return;
      if (assertion.userId !== initial.userId) { close(1008); return; }
      expires(assertion);
    } catch { close(1008); } finally { checking = false; }
  }, recheckMs);
  expires(initial);
  const forward = (target: WebSocket, data: RawData, binary: boolean) => {
    if (closed || target.readyState !== WebSocket.OPEN) return;
    if (target.bufferedAmount > bufferLimit) { close(1008); return; }
    target.send(data, { binary }, error => { if (error) close(); });
  };
  for (const [from, to] of [[peer, upstream], [upstream, peer]] as const) {
    from.on('error', () => close());
    from.on('close', code => close(CLOSE_CODES.has(code) ? code : 1011));
    from.on('message', (data, binary) => forward(to, data, binary));
  }
  return () => close(1001);
}

export class PoseSockets {
  private readonly sessions = new Set<() => void>();
  private readonly wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2 * 1024 * 1024,
    handleProtocols: offered => offered.has(PROTOCOL) ? PROTOCOL : false });
  private pending = 0;
  private closing = false;
  private readonly live?: Target;
  private readonly studio?: Target;
  private readonly recheckMs: number;

  constructor(private readonly webOrigin: string | undefined, env = process.env) {
    this.recheckMs = Number(env.BFF_POSE_RECHECK_MS ?? 30000);
    if (!Number.isInteger(this.recheckMs) || this.recheckMs < 1000 || this.recheckMs > 30000) throw new Error('Invalid Pose session recheck interval');
    const pose = env.BFF_POSE_LIVE_ENABLED === 'true' ? env.BFF_POSE_ORIGIN : undefined;
    if (pose) {
      if (new URL(pose).protocol !== 'https:' || new URL(pose).origin !== pose) throw new Error('Private Pose HTTPS origin required');
      this.live = { url: path => new URL(path, pose.replace(/^https:/, 'wss:')), tls: tlsFrom('BFF_POSE_TLS'), protocol: PROTOCOL, audience: 'pose',
        maxPayload: 262144, limit: 262144, handshakeMs: 10000 };
    }
    const engine = env.BFF_POSE_STUDIO_ENGINE_ORIGIN;
    if (engine) {
      if (new URL(engine).protocol !== 'https:' || new URL(engine).origin !== engine) throw new Error('Invalid Pose Studio engine origin');
      this.studio = { url: () => new URL('/ws/live', engine.replace(/^https:/, 'wss:')), tls: tlsFrom('BFF_POSE_STUDIO_TLS'),
        maxPayload: 2 * 1024 * 1024, limit: 2 * 1024 * 1024, handshakeMs: 5000 };
    }
  }

  /** Registers the upgrade listener; upgrades for other paths go to `fallback` (Web). */
  attach(server: Server, fallback: UpgradeHandler): () => void {
    server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const path = req.url ?? '';
      if (path.startsWith('/api/v1/pose/')) this.upgrade(req, socket, head, this.live, LIVE_STREAM.test(path));
      else if (path === STUDIO_STREAM) this.upgrade(req, socket, head, this.studio, true);
      else fallback(req, socket, head);
    });
    return () => { this.closing = true; for (const stop of this.sessions) stop(); this.wss.close(); };
  }

  private upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, target: Target | undefined, known: boolean): void {
    socket.on('error', () => socket.destroy());
    const deny = (status: number) => {
      if (!socket.destroyed) socket.end(`HTTP/1.1 ${status} Upgrade Rejected\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n`);
    };
    if (!known) { deny(404); return; }
    if (!target || !this.webOrigin) { deny(503); return; }
    const offered = req.headers['sec-websocket-protocol'];
    if (req.method !== 'GET' || head.length || req.headers.upgrade?.toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13' ||
      !/^[A-Za-z0-9+/]{22}==$/.test(String(req.headers['sec-websocket-key'] ?? '')) || (target.protocol ? offered !== target.protocol : offered !== undefined)) { deny(400); return; }
    if (!(req.socket as TLSSocket).encrypted || req.headers.host !== new URL(this.webOrigin).host || req.headers.origin !== this.webOrigin ||
      ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']))) { deny(403); return; }
    if (this.closing || this.pending + this.sessions.size >= 32) { deny(429); return; }
    socket.pause();
    this.pending++;
    void (async () => {
      let upstream: WebSocket | undefined;
      try {
        const cookie = req.headers.cookie ?? '';
        const assertion = await assertionForSession(cookie);
        if (this.closing || socket.destroyed) return;
        upstream = new WebSocket(target.url(req.url ?? '/'), target.protocol, {
          ...target.tls, maxPayload: target.maxPayload, handshakeTimeout: target.handshakeMs, perMessageDeflate: false, followRedirects: false,
          headers: target.audience ? { authorization: 'Bearer ' + serviceToken(assertion, target.audience) } : {},
        });
        upstream.on('error', () => undefined);
        const opened = upstream;
        await new Promise<void>((resolve, reject) => {
          opened.once('open', () => resolve());
          opened.once('error', reject);
          opened.once('unexpected-response', (_request, response) => {
            response.destroy();
            const status = response.statusCode ?? 503;
            reject(new AuthError([400, 401, 403, 404, 409, 410, 429, 503].includes(status) ? status : 503));
          });
        });
        if (this.closing || socket.destroyed) { opened.terminate(); deny(503); return; }
        this.wss.handleUpgrade(req, socket, head, peer => {
          const stop = relay(peer, opened, cookie, assertion, this.recheckMs, target.limit);
          this.sessions.add(stop);
          peer.once('close', () => this.sessions.delete(stop));
          socket.resume();
        });
      } catch (error) {
        upstream?.terminate();
        deny(error instanceof AuthError ? error.status : 503);
      } finally { this.pending--; }
    })().catch(() => socket.destroy());
  }
}
