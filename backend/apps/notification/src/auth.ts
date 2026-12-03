import type { TLSSocket } from 'node:tls';
import { InternalAuthError, InternalVerifier, type CallerPolicy, type InternalCaller } from '@smartgym/common';
import { reject } from './contracts.js';

/** Who may call Notification with an internal JWT (ADR 0029, T68). Only the Gateway acts for users. */
export const NOTIFICATION_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], identity: ['users.purge'] };

/** Present only when the owner API is enabled. */
export interface AuthConfig { verifier: InternalVerifier }

export interface NotificationRequest { socket: TLSSocket; headers: Record<string, string | string[] | undefined>; actor?: string }

export async function verifyCaller(req: { headers: NotificationRequest['headers'] }, verifier: InternalVerifier, required: readonly string[] = []): Promise<InternalCaller> {
  try {
    return await verifier.verify(req.headers.authorization, required);
  } catch (error) {
    if (error instanceof InternalAuthError) reject(error.status, error.code);
    throw error;
  }
}

export async function authenticate(req: NotificationRequest, config: AuthConfig): Promise<string> {
  const caller = await verifyCaller(req, config.verifier, ['user']);
  if (caller.service !== 'gateway') reject(403, 'SERVICE_FORBIDDEN');
  return caller.userId!;
}
