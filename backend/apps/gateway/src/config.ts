import { readFile } from 'node:fs/promises';
import { env, parseEnv } from '@smartgym/common';
import { z } from 'zod';

const schema = z.object({
  GATEWAY_HOST: z.string().default('0.0.0.0'),
  GATEWAY_PORT: env.port(3100),
  GATEWAY_TLS_KEY_FILE: z.string().min(1),
  GATEWAY_TLS_CERT_FILE: z.string().min(1),
  /** The Web BFF the gateway forwards to (strangler step 1, ADR 0028). */
  GATEWAY_UPSTREAM_ORIGIN: env.url(['https:']),
  GATEWAY_UPSTREAM_KEY_FILE: z.string().min(1),
  GATEWAY_UPSTREAM_CERT_FILE: z.string().min(1),
  GATEWAY_UPSTREAM_CA_FILE: z.string().min(1),
  GATEWAY_UPSTREAM_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600000).default(120000),
});

export type GatewayConfig = z.infer<typeof schema>;
export const GATEWAY_CONFIG = Symbol('SMARTGYM_GATEWAY_CONFIG');

export interface GatewayTls {
  server: { key: string; cert: string };
  upstream: { key: string; cert: string; ca: string };
}

export function loadConfig(source: Record<string, string | undefined> = process.env): GatewayConfig {
  return parseEnv(schema, source);
}

export async function loadTls(config: GatewayConfig): Promise<GatewayTls> {
  const read = (path: string) => readFile(path, 'utf8');
  const [key, cert, upstreamKey, upstreamCert, ca] = await Promise.all([
    config.GATEWAY_TLS_KEY_FILE, config.GATEWAY_TLS_CERT_FILE,
    config.GATEWAY_UPSTREAM_KEY_FILE, config.GATEWAY_UPSTREAM_CERT_FILE, config.GATEWAY_UPSTREAM_CA_FILE,
  ].map(read));
  return { server: { key, cert }, upstream: { key: upstreamKey, cert: upstreamCert, ca } };
}
