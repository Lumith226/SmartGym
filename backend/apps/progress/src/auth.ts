import { readFile } from 'node:fs/promises';
import type { TLSSocket } from 'node:tls';
import { InternalAuthError, InternalSigner, InternalVerifier, rolesOf, type CallerPolicy, type InternalCaller } from '@smartgym/common';
import { reject } from './contract.js';

/** Who may call Progress with an internal JWT (ADR 0029, T68). Only the Gateway acts for users. */
export const PROGRESS_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], identity: ['users.purge'] };

type Certificates = { key: string; cert: string; ca: string };
export interface AuthConfig {
  tls: Certificates;
  verifier: InternalVerifier;
  signer: InternalSigner;
}

export async function loadAuthConfig(): Promise<AuthConfig> {
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(field => {
    const file = process.env['PROGRESS_TLS_' + field + '_FILE'];
    if (!file) throw new Error('Missing Progress configuration');
    return readFile(file, 'utf8');
  }));
  return { tls: { key, cert, ca }, verifier: InternalVerifier.fromEnv('progress', PROGRESS_CALLERS), signer: InternalSigner.fromEnv('progress') };
}

export interface ProgressRequest { socket: TLSSocket; headers: Record<string, string | string[] | undefined>; actor?: string; roles?: string[] }

export async function verifyCaller(req: ProgressRequest, config: AuthConfig, required: readonly string[] = []): Promise<InternalCaller> {
  try {
    return await config.verifier.verify(req.headers.authorization, required);
  } catch (error) {
    if (error instanceof InternalAuthError) reject(error.status, error.code);
    throw error;
  }
}

export async function authenticatePrincipal(req: ProgressRequest, config: AuthConfig): Promise<{ sub: string; roles: string[] }> {
  const caller = await verifyCaller(req, config, ['user']);
  if (caller.service !== 'gateway') reject(403, 'SERVICE_FORBIDDEN');
  return { sub: caller.userId!, roles: rolesOf(caller) };
}

export async function authenticate(req: ProgressRequest, config: AuthConfig): Promise<string> {
  return (await authenticatePrincipal(req, config)).sub;
}
