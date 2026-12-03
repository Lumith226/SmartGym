import { readFile } from 'node:fs/promises';
import type { TLSSocket } from 'node:tls';
import { InternalAuthError, InternalVerifier, rolesOf, type CallerPolicy, type InternalCaller } from '@smartgym/common';
import { reject } from './contract.js';

/** Who may call Pose with an internal JWT (ADR 0029, T68). Progress reads results it imports for a user. */
export const POSE_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], progress: ['user', 'results.read'] };

type Certificates = { key: string; cert: string; ca: string };
export interface AuthConfig {
  tls: Certificates;
  verifier: InternalVerifier;
}

export async function loadAuthConfig(): Promise<AuthConfig> {
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(field => {
    const file = process.env['POSE_TLS_' + field + '_FILE'];
    if (!file) throw new Error('Missing Pose configuration');
    return readFile(file, 'utf8');
  }));
  return { tls: { key, cert, ca }, verifier: InternalVerifier.fromEnv('pose', POSE_CALLERS) };
}

export interface PoseRequest { socket: TLSSocket; headers: Record<string, string | string[] | undefined>; actor?: string; roles?: string[] }

export async function verifyCaller(req: PoseRequest, config: AuthConfig, required: readonly string[] = []): Promise<InternalCaller> {
  try {
    return await config.verifier.verify(req.headers.authorization, required);
  } catch (error) {
    if (error instanceof InternalAuthError) reject(error.status, error.code);
    throw error;
  }
}

/** The user a call acts for. `bff` is the Gateway (user endpoints); `progress` may only read results. */
export async function authenticatePrincipal(req: PoseRequest, config: AuthConfig, caller: 'bff' | 'progress' = 'bff'): Promise<{ sub: string; roles: string[] }> {
  const verified = await verifyCaller(req, config, caller === 'progress' ? ['user', 'results.read'] : ['user']);
  if (verified.service !== (caller === 'progress' ? 'progress' : 'gateway')) reject(403, 'SERVICE_FORBIDDEN');
  return { sub: verified.userId!, roles: rolesOf(verified) };
}

export async function authenticate(req: PoseRequest, config: AuthConfig, caller: 'bff' | 'progress' = 'bff'): Promise<string> {
  return (await authenticatePrincipal(req, config, caller)).sub;
}
