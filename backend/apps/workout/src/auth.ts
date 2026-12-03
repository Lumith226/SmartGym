import { readFile } from 'node:fs/promises';
import type { TLSSocket } from 'node:tls';
import { InternalAuthError, InternalSigner, InternalVerifier, type CallerPolicy, type InternalCaller } from '@smartgym/common';
import { reject } from './contract.js';

/** Who may call Workout with an internal JWT (ADR 0029, T68). Progress reads occurrences for a user. */
export const WORKOUT_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], progress: ['user', 'occurrences.read'], identity: ['users.purge'] };

type Certificates = { key: string; cert: string; ca: string };
export interface AuthConfig {
  tls: Certificates;
  verifier: InternalVerifier;
  signer: InternalSigner;
}

export async function loadAuthConfig(): Promise<AuthConfig> {
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(field => {
    const file = process.env['WORKOUT_TLS_' + field + '_FILE'];
    if (!file) throw new Error('Missing Workout configuration');
    return readFile(file, 'utf8');
  }));
  return { tls: { key, cert, ca }, verifier: InternalVerifier.fromEnv('workout', WORKOUT_CALLERS), signer: InternalSigner.fromEnv('workout') };
}

export interface WorkoutRequest { socket: TLSSocket; headers: Record<string, string | string[] | undefined>; actor?: string }

export async function verifyCaller(req: WorkoutRequest, config: AuthConfig, required: readonly string[] = []): Promise<InternalCaller> {
  try {
    return await config.verifier.verify(req.headers.authorization, required);
  } catch (error) {
    if (error instanceof InternalAuthError) reject(error.status, error.code);
    throw error;
  }
}

/** Returns the user the call acts for: user endpoints accept only the Gateway, the occurrence read only Progress. */
export async function authenticate(req: WorkoutRequest, config: AuthConfig, caller: 'gateway' | 'progress' = 'gateway'): Promise<string> {
  const verified = await verifyCaller(req, config, caller === 'progress' ? ['user', 'occurrences.read'] : ['user']);
  if (verified.service !== caller) reject(403, 'SERVICE_FORBIDDEN');
  return verified.userId!;
}
