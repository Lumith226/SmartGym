import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { LoggerModule } from 'nestjs-pino';
import type { DynamicModule } from '@nestjs/common';
import { ApplicationConfig, HttpAdapterHost } from '@nestjs/core';

/** Request and response fields that may carry credentials or personal data. */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-smartgym-csrf"]',
  'req.headers["idempotency-key"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.refreshToken',
  '*.accessToken',
];

const REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;
const TRACEPARENT = /^[0-9a-f]{2}-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/;

/** Reuses a well-formed `x-request-id` from the gateway, otherwise creates one. */
export function requestId(req: IncomingMessage): string {
  const header = req.headers['x-request-id'];
  return typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID();
}

/** Trace id from a W3C `traceparent` header, so logs line up with Tempo traces. */
export function traceIdFrom(req: IncomingMessage): string | undefined {
  const header = req.headers.traceparent;
  return typeof header === 'string' ? TRACEPARENT.exec(header)?.[1] : undefined;
}

export interface LoggerOptions { service: string; level?: string }

/**
 * Structured JSON logs (pino) with request id, trace id and redaction.
 * Health probes are not logged to keep noise down.
 */
export function loggerModule({ service, level = process.env.LOG_LEVEL ?? 'info' }: LoggerOptions): DynamicModule {
  const base = LoggerModule.forRoot({
    pinoHttp: {
      level,
      base: { service },
      redact: { paths: REDACTED_PATHS, censor: '[redacted]' },
      genReqId: req => requestId(req),
      customProps: req => {
        const traceId = traceIdFrom(req);
        return traceId ? { traceId } : {};
      },
      autoLogging: { ignore: req => (req.url ?? '').startsWith('/health') },
      serializers: {
        req: req => ({ id: req.id, method: req.method, path: String(req.url ?? '').split('?')[0] }),
        res: res => ({ statusCode: res.statusCode }),
      },
    },
  });
  // nestjs-pino 5 injects ApplicationConfig into LoggerModule but its dynamic module
  // does not import the core provider. Supplying it here makes in-process and HTTP
  // bootstrap behave identically across Nest 12 adapters.
  return {
    ...base,
    providers: [...(base.providers ?? []), ApplicationConfig, HttpAdapterHost],
  };
}
