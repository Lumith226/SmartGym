import { ConfigModule } from '@nestjs/config';
import type { DynamicModule } from '@nestjs/common';
import { z } from 'zod';

export class ConfigError extends Error {
  constructor(readonly keys: string[]) {
    // Name the invalid keys only. Values may be secrets and never appear in logs.
    super('Invalid configuration: ' + keys.join(', '));
    this.name = 'ConfigError';
  }
}

/**
 * Parses environment variables with a Zod schema and fails fast at startup.
 * Unknown variables are ignored; the result contains only what the schema declares.
 */
export function parseEnv<S extends z.ZodType>(schema: S, source: Record<string, string | undefined> = process.env): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map(issue => issue.path.join('.') || '(root)'))].sort();
    throw new ConfigError(keys);
  }
  return result.data;
}

/** Global `@nestjs/config` module whose `ConfigService` holds the parsed, typed values. */
export function configModule<S extends z.ZodType>(schema: S): Promise<DynamicModule> {
  return ConfigModule.forRoot({
    isGlobal: true,
    ignoreEnvFile: true,
    cache: true,
    validate: config => parseEnv(schema, config as Record<string, string | undefined>) as Record<string, unknown>,
  });
}

/** Common building blocks for env schemas. */
export const env = {
  port: (fallback: number) => z.coerce.number().int().min(1).max(65535).default(fallback),
  url: (protocols: string[]) => z.string().url().refine(value => protocols.includes(new URL(value).protocol), 'unsupported protocol'),
  bool: (fallback: boolean) => z.enum(['true', 'false']).default(fallback ? 'true' : 'false').transform(value => value === 'true'),
  list: () => z.string().transform(value => value.split(',').map(item => item.trim()).filter(Boolean)),
};
