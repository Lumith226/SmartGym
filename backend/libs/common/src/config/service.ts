import { Module, type DynamicModule, type Type } from '@nestjs/common';
import { z } from 'zod';
import { loggerModule } from '../logging/logger.module.js';
import { env, parseEnv } from './env.js';

/**
 * Wraps a service's root module with the shared pino logger (T71), so `app.get(Logger)` works
 * without each service changing its own module graph.
 */
export function withServiceLogging(root: Type<unknown> | DynamicModule, service: string): Type<unknown> {
  @Module({ imports: [loggerModule({ service }), root] })
  class ServiceRoot {}
  return ServiceRoot;
}

/** Listen port and host from the service's own variable names, validated with Zod. */
export function listenAddress(portName: string, hostName: string, fallbackPort: number, source: Record<string, string | undefined> = process.env) {
  const parsed = parseEnv(z.object({ [portName]: env.port(fallbackPort), [hostName]: z.string().min(1).default('127.0.0.1') }), source) as Record<string, unknown>;
  return { port: parsed[portName] as number, host: parsed[hostName] as string };
}
