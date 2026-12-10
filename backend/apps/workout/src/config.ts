import { env, parseEnv } from '@smartgym/common';
import { z } from 'zod';

/** Workout process settings, validated once at startup with Zod (T70). */
const schema = z.object({
  WORKOUT_PORT: env.port(3444),
  WORKOUT_HOST: z.string().min(1).default('127.0.0.1'),
  DATABASE_URL: z.string().min(1),
  WORKOUT_CATALOG_ORIGIN: env.url(['https:']),
});
export type WorkoutConfig = z.infer<typeof schema>;
export const loadWorkoutConfig = (source: Record<string, string | undefined> = process.env): WorkoutConfig => parseEnv(schema, source);
