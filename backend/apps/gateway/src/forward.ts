import type { IncomingHttpHeaders, OutgoingHttpHeaders } from 'node:http';

/** Header the Web BFF reads for the real client address, only from the gateway's certificate. */
export const CLIENT_IP_HEADER = 'x-smartgym-client-ip';

const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection',
  'te', 'trailer', 'transfer-encoding', 'upgrade', 'http2-settings',
]);
// Set by the gateway only. A client-supplied copy would let it pick its own rate-limit identity.
const GATEWAY_OWNED = new Set([
  CLIENT_IP_HEADER, 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'x-forwarded-port',
  'x-forwarded-server', 'x-real-ip', 'forwarded', 'x-request-id', 'x-smartgym-request-id',
]);

export interface ForwardContext { clientIp: string; requestId: string; upgrade?: string }

export function normalizeAddress(address: string | undefined): string {
  return (address ?? '').replace(/^::ffff:/, '');
}

/** Request headers for the upstream: hop-by-hop and spoofable headers removed, gateway headers added. */
export function forwardRequestHeaders(incoming: IncomingHttpHeaders, { clientIp, requestId, upgrade }: ForwardContext): OutgoingHttpHeaders {
  const named = String(incoming.connection ?? '').split(',').map(token => token.trim().toLowerCase());
  const out: OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(incoming)) {
    if (value === undefined || HOP_BY_HOP.has(name) || GATEWAY_OWNED.has(name) || named.includes(name)) continue;
    out[name] = value;
  }
  out[CLIENT_IP_HEADER] = clientIp;
  out['x-forwarded-for'] = clientIp;
  out['x-forwarded-proto'] = 'https';
  out['x-request-id'] = requestId;
  out['x-smartgym-request-id'] = requestId;
  if (upgrade) { out.connection = 'Upgrade'; out.upgrade = upgrade; }
  return out;
}

/** Response headers for the client: only hop-by-hop headers are dropped. */
export function forwardResponseHeaders(upstream: IncomingHttpHeaders): OutgoingHttpHeaders {
  const named = String(upstream.connection ?? '').split(',').map(token => token.trim().toLowerCase());
  const out: OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(upstream)) {
    if (value !== undefined && !HOP_BY_HOP.has(name) && !named.includes(name)) out[name] = value;
  }
  return out;
}
