import { readFile } from 'node:fs/promises';
import { env, parseEnv } from '@smartgym/common';
import { z } from 'zod';

const schema = z.object({
  GATEWAY_HOST: z.string().default('0.0.0.0'),
  GATEWAY_PORT: env.port(3100),
  GATEWAY_TLS_KEY_FILE: z.string().min(1),
  GATEWAY_TLS_CERT_FILE: z.string().min(1),
  /**
   * CA for the Nginx edge client certificate (T69). When set, the listener asks for a client
   * certificate without requiring one; only a certificate listed in BFF_TRUSTED_PROXY_FINGERPRINTS
   * makes the Gateway trust the edge's x-smartgym-client-ip.
   */
  GATEWAY_TLS_CLIENT_CA_FILE: z.string().min(1).optional(),
  /**
   * Web (`next start`, T67). Plain HTTP is allowed because Next.js cannot serve TLS itself and Web
   * is only reachable on the private network; with https the three TLS files are required.
   */
  GATEWAY_UPSTREAM_ORIGIN: env.url(['https:', 'http:']),
  GATEWAY_UPSTREAM_KEY_FILE: z.string().min(1).optional(),
  GATEWAY_UPSTREAM_CERT_FILE: z.string().min(1).optional(),
  GATEWAY_UPSTREAM_CA_FILE: z.string().min(1).optional(),
  GATEWAY_UPSTREAM_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600000).default(120000),
});

export type GatewayConfig = z.infer<typeof schema>;
export const GATEWAY_CONFIG = Symbol('SMARTGYM_GATEWAY_CONFIG');

export interface GatewayTls {
  server: { key: string; cert: string; ca?: string; requestCert?: boolean; rejectUnauthorized?: boolean };
  /** Empty when Web is reached over plain HTTP. */
  upstream: { key?: string; cert?: string; ca?: string };
}

export function loadConfig(source: Record<string, string | undefined> = process.env): GatewayConfig {
  return parseEnv(schema, source);
}

export async function loadTls(config: GatewayConfig): Promise<GatewayTls> {
  const read = (path: string) => readFile(path, 'utf8');
  const [key, cert] = await Promise.all([config.GATEWAY_TLS_KEY_FILE, config.GATEWAY_TLS_CERT_FILE].map(read));
  const server = config.GATEWAY_TLS_CLIENT_CA_FILE
    ? { key, cert, ca: await read(config.GATEWAY_TLS_CLIENT_CA_FILE), requestCert: true, rejectUnauthorized: false }
    : { key, cert };
  if (new URL(config.GATEWAY_UPSTREAM_ORIGIN).protocol === 'http:') return { server, upstream: {} };
  const files = [config.GATEWAY_UPSTREAM_KEY_FILE, config.GATEWAY_UPSTREAM_CERT_FILE, config.GATEWAY_UPSTREAM_CA_FILE];
  if (files.some(file => !file)) throw new Error('GATEWAY_UPSTREAM_*_FILE are required for an https upstream');
  const [upstreamKey, upstreamCert, ca] = await Promise.all(files.map(file => read(file!)));
  return { server, upstream: { key: upstreamKey, cert: upstreamCert, ca } };
}
