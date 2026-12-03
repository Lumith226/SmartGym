import type { IncomingMessage } from 'node:http';
import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { REDACTED_PATHS, loggerModule, requestId, traceIdFrom } from '../src/index.js';

const req = (headers: Record<string, string>) => ({ headers }) as unknown as IncomingMessage;

describe('logger helpers', () => {
  it('reuses a well-formed request id and replaces anything else', () => {
    expect(requestId(req({ 'x-request-id': 'gw-12345678' }))).toBe('gw-12345678');
    const replaced = requestId(req({ 'x-request-id': 'bad id\nwith newline' }));
    expect(replaced).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('extracts the trace id from traceparent', () => {
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    expect(traceIdFrom(req({ traceparent: '00-' + traceId + '-00f067aa0ba902b7-01' }))).toBe(traceId);
    expect(traceIdFrom(req({ traceparent: 'garbage' }))).toBeUndefined();
  });

  it('redacts credentials with the shared path list', () => {
    let output = '';
    const sink = new Writable({ write(chunk, _encoding, done) { output += chunk; done(); } });
    pino({ redact: { paths: REDACTED_PATHS, censor: '[redacted]' } }, sink).info({
      req: { headers: { authorization: 'Bearer abc.def.ghi', cookie: '__Host-sg_rt=secret', accept: 'json' } },
      body: { password: 'hunter2', email: 'a@b.c' },
    });
    expect(output).not.toMatch(/abc\.def\.ghi|sg_rt=secret|hunter2/);
    expect(output).toContain('"accept":"json"');
  });

  it('builds a Nest dynamic module', () => {
    expect(loggerModule({ service: 'workout' })).toHaveProperty('module');
  });
});
