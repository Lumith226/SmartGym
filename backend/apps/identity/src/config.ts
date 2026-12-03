import { readFile } from 'node:fs/promises';
import { InternalVerifier, type CallerPolicy } from '@smartgym/common';
import { IdentityKeys } from './modules/accounts/crypto.js';

/**
 * Who may call Identity with an internal JWT (ADR 0029, T68). The Gateway relays browser auth
 * (`auth`; the user's own access token travels in the forwarded cookie), Notification reads
 * delivery data.
 */
export const IDENTITY_CALLERS: CallerPolicy = { gateway: ['auth'], notification: ['contacts.read', 'deliveries.read'] };

export interface Config {
  webOrigin: string; keys: IdentityKeys;
  tls: { key: string; cert: string; ca: string };
  verifier: InternalVerifier;
}
export function validateConfig(config: Config): Config {
  const origin = new URL(config.webOrigin);
  if (origin.origin !== config.webOrigin || (origin.protocol !== 'https:' && !['http://localhost','http://127.0.0.1'].includes(origin.protocol + '//' + origin.hostname))) throw new Error('Invalid web origin');
  if (!(config.verifier instanceof InternalVerifier)) throw new Error('Internal JWT verifier required');
  return config;
}
export async function loadConfig(): Promise<Config> {
  const required = (name: string) => { const value = process.env[name]; if (!value) throw new Error('Missing Identity configuration'); return value; };
  const secret = async (name: string) => {
    const value = (await readFile(required(name), 'utf8')).trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error('Invalid Identity secret file');
    return Buffer.from(value, 'base64url');
  };
  const previous = process.env.IDENTITY_PREVIOUS_JWKS_FILE ? JSON.parse(await readFile(process.env.IDENTITY_PREVIOUS_JWKS_FILE, 'utf8')).keys : [];
  if (!Array.isArray(previous)) throw new Error('Invalid previous JWKS file');
  const keys = new IdentityKeys(await readFile(required('IDENTITY_SIGNING_KEY_FILE'), 'utf8'), required('IDENTITY_SIGNING_KID'), required('IDENTITY_ISSUER'),
    await secret('IDENTITY_DELIVERY_KEY_FILE'), await secret('IDENTITY_LIMITER_KEY_FILE'), previous);
  return validateConfig({ keys, webOrigin: required('IDENTITY_WEB_ORIGIN'), verifier: InternalVerifier.fromEnv('identity', IDENTITY_CALLERS),
    tls: { key: await readFile(required('IDENTITY_TLS_KEY_FILE'), 'utf8'), cert: await readFile(required('IDENTITY_TLS_CERT_FILE'), 'utf8'), ca: await readFile(required('IDENTITY_TLS_CA_FILE'), 'utf8') } });
}
