import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ConfigError, ZodValidationPipe, env, parseEnv, toJsonSchema } from '../src/index.js';

describe('parseEnv', () => {
  const schema = z.object({ PORT: env.port(8080), DB_URL: env.url(['postgres:']), DEBUG: env.bool(false), ORIGINS: env.list() });

  it('parses and coerces declared keys only', () => {
    const parsed = parseEnv(schema, { DB_URL: 'postgres://h/db', ORIGINS: 'a, b,,c', EXTRA: 'ignored' });
    expect(parsed).toEqual({ PORT: 8080, DB_URL: 'postgres://h/db', DEBUG: false, ORIGINS: ['a', 'b', 'c'] });
  });

  it('names invalid keys without echoing their values', () => {
    const secret = 'mysql://user:s3cr3t@host/db';
    let error: unknown;
    try { parseEnv(schema, { DB_URL: secret, PORT: '70000' }); } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).keys).toEqual(['DB_URL', 'ORIGINS', 'PORT']);
    expect((error as Error).message).not.toContain('s3cr3t');
  });
});

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(z.object({ name: z.string().min(2), sets: z.number().int().positive() }).strict());

  it('returns the parsed value', () => {
    expect(pipe.transform({ name: 'Squat', sets: 3 })).toEqual({ name: 'Squat', sets: 3 });
  });

  it('reports path and code but not the rejected input', () => {
    let error: unknown;
    try { pipe.transform({ name: 'x', sets: -1, password: 'hunter2' }); } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(BadRequestException);
    const body = (error as BadRequestException).getResponse() as { code: string; issues: { path: string; code: string }[] };
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.issues.map(issue => issue.path).sort()).toEqual(['', 'name', 'sets']);
    expect(JSON.stringify(body)).not.toContain('hunter2');
  });

  it('generates JSON Schema from the same definition', () => {
    expect(toJsonSchema(z.object({ id: z.uuid() }))).toMatchObject({ type: 'object', required: ['id'] });
  });
});
