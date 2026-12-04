import { sql } from 'drizzle-orm';
import { boolean, date, integer, jsonb, pgTable, primaryKey, text, time, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Typed table definitions for Drizzle (T70). The SQL files in `migrations/` stay the source of
 * truth: CHECK constraints, partial indexes and the GiST exclusion on occurrences cannot be
 * expressed here, so this file mirrors columns only and is never used to generate migrations.
 */
const at = (name: string) => timestamp(name, { withTimezone: true });

export const workoutPrograms = pgTable('workout_programs', {
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull(),
  name: text('name').notNull(),
  sourceTemplateId: text('source_template_id'),
  durationWeeks: integer('duration_weeks').notNull().default(4),
  status: text('status').$type<'ACTIVE' | 'ARCHIVED'>().notNull().default('ACTIVE'),
  version: integer('version').notNull().default(1),
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
});

export const workoutPlans = pgTable('workout_plans', {
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').$type<'ACTIVE' | 'ARCHIVED'>().notNull().default('ACTIVE'),
  version: integer('version').notNull().default(1),
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
  programId: uuid('program_id').references(() => workoutPrograms.id),
  programWeekday: integer('program_weekday'),
});

export const workoutPlanItems = pgTable('workout_plan_items', {
  id: uuid('id').primaryKey(),
  planId: uuid('plan_id').notNull().references(() => workoutPlans.id),
  sortOrder: integer('sort_order').notNull(),
  exerciseId: text('exercise_id').notNull(),
  titleSnapshot: text('title_snapshot').notNull(),
  targetSets: integer('target_sets').notNull(),
  targetReps: integer('target_reps'),
  targetDurationSeconds: integer('target_duration_seconds'),
  restSeconds: integer('rest_seconds'),
});

export const workoutIdempotency = pgTable('workout_idempotency', {
  ownerUserId: uuid('owner_user_id').notNull(),
  operation: text('operation').notNull().default('plan:create'),
  key: text('key').notNull(),
  fingerprint: text('fingerprint').notNull(),
  response: jsonb('response'),
  expiresAt: at('expires_at').notNull().default(sql`now()+interval '24 hours'`),
}, table => [primaryKey({ columns: [table.ownerUserId, table.operation, table.key] })]);

export const workoutSchedules = pgTable('workout_schedules', {
  programApplicationId: uuid('program_application_id').references(() => workoutPrograms.id),
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull(),
  planId: uuid('plan_id').notNull().references(() => workoutPlans.id),
  mode: text('mode').$type<'ONCE' | 'WEEKLY'>().notNull(),
  timeZone: text('time_zone').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date'),
  localStart: time('local_start').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  weekdays: integer('weekdays').array(),
  status: text('status').$type<'ACTIVE' | 'CANCELED'>().notNull().default('ACTIVE'),
  version: integer('version').notNull().default(1),
  planSnapshot: jsonb('plan_snapshot').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
  nextProjectionAt: at('next_projection_at').notNull().defaultNow(),
  lastProjectedAt: at('last_projected_at'),
  projectionError: text('projection_error'),
});

export const workoutOccurrences = pgTable('workout_occurrences', {
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull(),
  scheduleId: uuid('schedule_id').notNull().references(() => workoutSchedules.id),
  occurrenceKey: text('occurrence_key').notNull(),
  localDate: date('local_date').notNull(),
  startsAt: at('starts_at').notNull(),
  endsAt: at('ends_at').notNull(),
  timeZone: text('time_zone').notNull(),
  status: text('status').$type<'SCHEDULED' | 'CANCELED'>().notNull(),
  planSnapshot: jsonb('plan_snapshot').notNull(),
  version: integer('version').notNull().default(1),
  overridden: boolean('overridden').notNull().default(false),
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
});

export type SessionStatus = 'SCHEDULED' | 'STARTED' | 'PAUSED' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'SKIPPED' | 'ABANDONED';
export const workoutSessions = pgTable('workout_sessions', {
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull(),
  occurrenceId: uuid('occurrence_id').references(() => workoutOccurrences.id),
  planId: uuid('plan_id').references(() => workoutPlans.id),
  status: text('status').$type<SessionStatus>().notNull(),
  timeZone: text('time_zone').notNull(),
  plannedSnapshot: jsonb('planned_snapshot').notNull(),
  observationSnapshot: jsonb('observation_snapshot').notNull(),
  reviewSnapshot: jsonb('review_snapshot'),
  startedAt: at('started_at'),
  pausedAt: at('paused_at'),
  completedAt: at('completed_at'),
  version: integer('version').notNull().default(1),
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
});

export const outboxEvents = pgTable('outbox_events', {
  eventId: uuid('event_id').primaryKey(),
  type: text('type').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  aggregateId: uuid('aggregate_id').notNull(),
  aggregateVersion: integer('aggregate_version').notNull(),
  occurredAt: at('occurred_at').notNull(),
  correlationId: uuid('correlation_id').notNull(),
  payload: jsonb('payload').notNull(),
  status: text('status').$type<'PENDING' | 'PUBLISHED'>().notNull().default('PENDING'),
  attempts: integer('attempts').notNull().default(0),
  availableAt: at('available_at').notNull().defaultNow(),
  publishedAt: at('published_at'),
  leaseToken: uuid('lease_token'),
  leaseUntil: at('lease_until'),
  errorCode: text('error_code'),
  traceparent: text('traceparent'),
});

export const schema = { workoutPrograms, workoutPlans, workoutPlanItems, workoutIdempotency, workoutSchedules, workoutOccurrences, workoutSessions, outboxEvents };
