import { readFile } from 'node:fs/promises';
import type { TLSSocket } from 'node:tls';
import { InternalAuthError, InternalVerifier, rolesOf, type CallerPolicy } from '@smartgym/common';
import { reject } from './admin-contract.js';

/**
 * Who may call Catalog with an internal JWT (ADR 0029, T68). The Gateway acts for users;
 * Workout and Progress only read exercise references. The external RAG service still
 * authenticates with its TLS client certificate until it can sign internal tokens.
 */
export const CATALOG_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], workout: ['refs.read'], progress: ['refs.read'] };

type Certificates = { key: string; cert: string; ca: string };
export interface AdminConfig {
  tls: Certificates;
  ragFingerprints?: string[];
  verifier: InternalVerifier;
}

export async function loadAdminConfig(): Promise<AdminConfig | undefined> {
  if (process.env.CATALOG_ADMIN_ENABLED !== 'true') return;
  const required = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error('Missing Catalog admin configuration');
    return value;
  };
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(field => readFile(required('CATALOG_ADMIN_TLS_' + field + '_FILE'), 'utf8')));
  const ragFingerprints: unknown = JSON.parse(process.env.CATALOG_RAG_FINGERPRINTS ?? '[]');
  if (!Array.isArray(ragFingerprints) || !ragFingerprints.every(value => typeof value === 'string' && /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(value))) throw new Error('Invalid RAG fingerprints');
  return { tls: { key, cert, ca }, ragFingerprints, verifier: InternalVerifier.fromEnv('catalog', CATALOG_CALLERS) };
}

export interface AdminRequest { socket: TLSSocket; headers: Record<string, string | string[] | undefined>; actor?: string }

/** Verifies the internal JWT and returns the caller, mapping failures to Catalog problems. */
export async function verifyInternal(req: AdminRequest, config: AdminConfig, required: readonly string[]) {
  try {
    return await config.verifier.verify(req.headers.authorization, required);
  } catch (error) {
    if (error instanceof InternalAuthError) reject(error.status, error.code);
    throw error;
  }
}

async function authenticateToken(req: AdminRequest, config: AdminConfig, requireAdmin: boolean): Promise<string> {
  const caller = await verifyInternal(req, config, ['user']);
  if (caller.service !== 'gateway') reject(403, 'SERVICE_FORBIDDEN');
  if (requireAdmin && !rolesOf(caller).includes('ADMIN')) reject(403, 'ADMIN_REQUIRED');
  return caller.userId!;
}

export function authenticateAdmin(req: AdminRequest, config: AdminConfig): Promise<string> {
  return authenticateToken(req, config, true);
}

export function authenticateUser(req: AdminRequest, config: AdminConfig): Promise<string> {
  return authenticateToken(req, config, false);
}
