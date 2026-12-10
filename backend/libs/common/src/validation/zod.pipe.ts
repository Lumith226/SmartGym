import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

export interface ValidationIssue { path: string; code: string }

/**
 * Validates one request part (body, query, param) against a Zod schema and returns
 * the parsed value. Errors list path and code only; input values are never echoed.
 *
 * Usage: `@Body(new ZodValidationPipe(CreatePlan)) body: z.infer<typeof CreatePlan>`
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const issues: ValidationIssue[] = result.error.issues.slice(0, 20).map(issue => ({
      path: issue.path.map(String).join('.'),
      code: issue.code,
    }));
    throw new BadRequestException({ status: 400, code: 'VALIDATION_FAILED', title: 'Dữ liệu không hợp lệ', issues });
  }
}

/** JSON Schema (draft 2020-12) generated from the same Zod schema, for contract files and OpenAPI. */
export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema) as Record<string, unknown>;
}
