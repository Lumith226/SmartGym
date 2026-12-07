import { context, propagation } from '@opentelemetry/api';
import { HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Temporal } from '@js-temporal/polyfill';
import { reject, uuid, validEvent } from '../../contract.js';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Database, Orm, SqlClient } from '../../database.js';
import { workoutSessions } from '../../schema.js';
import { sessionEvent } from '../sessions/sessions.service.js';
import { fingerprint, getOwnedPlan, type Item } from '../plans/plans.service.js';
import { project, resolveLocal, type Candidate, type ScheduleInput } from './schedule-time.js';

export type Snapshot = { planId: string; exercises: Item[] };
export type ScheduleRow = Record<string, unknown> & { id: string; owner_user_id: string; plan_id: string; mode: 'ONCE' | 'WEEKLY';
  time_zone: string; starts_on: string; ends_on: string | null; local_time: string; duration_minutes: number; weekdays: number[] | null;
  status: 'ACTIVE' | 'CANCELED'; version: number; plan_snapshot: Snapshot; conflicts: unknown[] };
export type OccurrenceRow = Record<string, unknown> & { id: string; owner_user_id: string; schedule_id: string; starts_at: Date; ends_at: Date;
  time_zone: string; status: 'SCHEDULED' | 'CANCELED'; version: number; plan_snapshot: Snapshot; local_date: string; occurrence_key: string; overridden: boolean };
export const scheduleSelect = `SELECT s.*,(SELECT p.title FROM workout_plans p WHERE p.id=s.plan_id AND p.owner_user_id=s.owner_user_id) AS plan_name,s.start_date::text AS starts_on,s.end_date::text AS ends_on,to_char(s.local_start,'HH24:MI') AS local_time,
  coalesce((SELECT jsonb_agg(jsonb_build_object('status','CONFLICT','localDate',c.local_date::text,
    'startAt',c.starts_at,'endAt',c.ends_at,'code',c.code) ORDER BY c.local_date) FROM schedule_conflicts c WHERE c.schedule_id=s.id),'[]'::jsonb) AS conflicts
  FROM workout_schedules s`;
export const scheduleInput = (row: ScheduleRow): ScheduleInput => ({ planId: row.plan_id, timeZone: row.time_zone, startDate: row.starts_on,
  ...(row.ends_on ? { endDate: row.ends_on } : {}), startLocalTime: row.local_time, durationMinutes: row.duration_minutes,
  recurrence: row.mode, ...(row.weekdays ? { weekdays: row.weekdays } : {}) });
const document = (row: ScheduleRow) => ({ id: row.id, ...scheduleInput(row), status: row.status, version: row.version, projectionConflicts: row.conflicts, ...(typeof row.plan_name==='string'?{planName:row.plan_name}:{}) });
export const occurrenceDocument = (row: OccurrenceRow) => ({ id: row.id, scheduleId: row.schedule_id, planId: row.plan_snapshot.planId,
  plannedExercises: row.plan_snapshot.exercises, startAt: row.starts_at.toISOString(), endAt: row.ends_at.toISOString(),
  timeZone: row.time_zone, status: row.status, version: row.version, ...(row.session ? {session:row.session} : {}), ...(typeof row.plan_name==='string'?{planName:row.plan_name}:{}) });
const occurrenceSelect = `SELECT o.*,(SELECT p.title FROM workout_plans p WHERE p.id=(o.plan_snapshot->>'planId')::uuid AND p.owner_user_id=o.owner_user_id) AS plan_name,(SELECT jsonb_build_object('id',ws.id,'status',ws.status) FROM workout_sessions ws
  WHERE ws.owner_user_id=o.owner_user_id AND ws.occurrence_id=o.id ORDER BY ws.created_at DESC,ws.id DESC LIMIT 1) AS session FROM workout_occurrences o`;

export async function lockOwner(db: SqlClient, owner: string) { await db.query('SELECT pg_advisory_xact_lock(73021,hashtext($1))', [owner]); }

export async function insertOccurrence(db: SqlClient, owner: string, scheduleId: string, timeZone: string, snapshot: Snapshot, candidate: Candidate) {
  const exists = (await db.query('SELECT 1 FROM workout_occurrences WHERE schedule_id=$1 AND occurrence_key=$2', [scheduleId, candidate.key])).rows.length;
  if (exists) return;
  const overlap = (await db.query<{ starts_at: Date; time_zone: string; title: string | null }>(`SELECT o.starts_at,o.time_zone,
      (SELECT p.title FROM workout_plans p WHERE p.id=(o.plan_snapshot->>'planId')::uuid) AS title FROM workout_occurrences o
    WHERE o.owner_user_id=$1 AND o.status='SCHEDULED' AND tstzrange(o.starts_at,o.ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')
    ORDER BY o.starts_at,o.id LIMIT 1`, [owner, candidate.start, candidate.end])).rows[0];
  if (overlap) {
    const when = new Intl.DateTimeFormat('vi-VN', { timeZone: overlap.time_zone, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(overlap.starts_at);
    throw new HttpException({ code: 'SCHEDULE_OVERLAP', detail: `Trùng với buổi “${overlap.title ?? 'tập khác'}” (${when}). Hãy chọn giờ hoặc ngày khác.` }, 409);
  }
  const id = randomUUID();
  await db.query(`INSERT INTO workout_occurrences(id,owner_user_id,schedule_id,occurrence_key,local_date,starts_at,ends_at,time_zone,status,plan_snapshot)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'SCHEDULED',$9)`, [id, owner, scheduleId, candidate.key, candidate.localDate,
    candidate.start, candidate.end, timeZone, JSON.stringify(snapshot)]);
  await occurrenceEvent(db, id);
}

export async function occurrenceEvent(db: SqlClient, id: string) {
  const row = (await db.query<OccurrenceRow>('SELECT * FROM workout_occurrences WHERE id=$1', [id])).rows[0];
  const event = { id: randomUUID(), type: 'workout.occurrence.changed.v1', producer: 'workout', schemaVersion: 1,
    occurredAt: new Date().toISOString(), aggregateId: row.id, aggregateVersion: row.version, correlationId: randomUUID(),
    data: { occurrenceId: row.id, userId: row.owner_user_id, status: row.status, startAt: row.starts_at.toISOString(),
      endAt: row.ends_at.toISOString(), timeZone: row.time_zone } };
  if (!validEvent(event)) throw new Error('Invalid Workout event');
  const traceHeaders: Record<string, string> = {};
  propagation.inject(context.active(), traceHeaders);
  await db.query(`INSERT INTO outbox_events(event_id,type,schema_version,aggregate_id,aggregate_version,occurred_at,correlation_id,payload,traceparent)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [event.id, event.type, event.schemaVersion, event.aggregateId, event.aggregateVersion,
    event.occurredAt, event.correlationId, JSON.stringify(event), traceHeaders.traceparent ?? null]);
}

/**
 * Inserts one schedule and its projected occurrences inside the caller's transaction, which must
 * already hold the owner lock. Programs reuse it to schedule every day of a week atomically.
 */
export async function insertSchedule(db: SqlClient, owner: string, input: ScheduleInput, now: Date, applicationId?:string) {
  if (input.endDate && input.endDate < Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(input.timeZone).toPlainDate().toString()) reject(422, 'SCHEDULE_IN_PAST');
  if (input.recurrence === 'ONCE' && Temporal.Instant.compare(resolveLocal(input.startDate, input.startLocalTime, input.timeZone),
    Temporal.Instant.fromEpochMilliseconds(now.getTime())) <= 0) reject(422, 'SCHEDULE_IN_PAST');
  const plan = await getOwnedPlan(db, owner, input.planId, true);
  if (plan.status !== 'ACTIVE') reject(409, 'PLAN_ARCHIVED');
  const id = randomUUID(), snapshot = { planId: plan.id, exercises: plan.exercises };
  await db.query(`INSERT INTO workout_schedules(id,owner_user_id,plan_id,mode,time_zone,start_date,end_date,local_start,duration_minutes,weekdays,plan_snapshot,program_application_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [id, owner, plan.id, input.recurrence, input.timeZone, input.startDate,
    input.endDate ?? null, input.startLocalTime, input.durationMinutes, input.weekdays ?? null, JSON.stringify(snapshot),applicationId??null]);
  for (const candidate of project(input, now)) await insertOccurrence(db, owner, id, input.timeZone, snapshot, candidate);
  return id;
}

/** Cancels a schedule and its future occurrences inside the caller's transaction. */
export async function cancelSchedule(db: SqlClient, id: string, now: Date) {
  await db.query("UPDATE workout_schedules SET status='CANCELED',version=version+1,updated_at=now() WHERE id=$1", [id]);
  const canceled = (await db.query<{ id: string }>(`UPDATE workout_occurrences SET status='CANCELED',version=version+1,updated_at=now()
    WHERE schedule_id=$1 AND status='SCHEDULED' AND starts_at>$2
      AND NOT EXISTS(SELECT 1 FROM workout_sessions ws WHERE ws.occurrence_id=workout_occurrences.id AND ws.status NOT IN ('SCHEDULED','ABANDONED')) RETURNING id`, [id, now])).rows;
  for (const item of canceled) await occurrenceEvent(db, item.id);
  await db.query('DELETE FROM schedule_conflicts WHERE schedule_id=$1', [id]);
}

/**
 * A session that was started but never finished keeps its occurrence SCHEDULED after the schedule is removed,
 * and that occurrence still holds the time slot. Abandon such sessions and free the slot; finished ones stay.
 */
export async function releaseUnfinished(db: SqlClient & { orm: Orm }, owner: string, now: Date) {
  const stuck = (await db.query<{ id: string }>(`SELECT o.id FROM workout_occurrences o JOIN workout_schedules s ON s.id=o.schedule_id
    WHERE o.owner_user_id=$1 AND s.status='CANCELED' AND o.status='SCHEDULED' AND o.ends_at>$2
      AND NOT EXISTS(SELECT 1 FROM workout_sessions ws WHERE ws.occurrence_id=o.id AND ws.status IN ('COMPLETED','PARTIALLY_COMPLETED','SKIPPED'))`, [owner, now])).rows;
  for (const { id } of stuck) {
    const abandoned = await db.orm.update(workoutSessions)
      .set({ status: 'ABANDONED', pausedAt: null, updatedAt: now, version: sql`${workoutSessions.version}+1` })
      .where(and(eq(workoutSessions.ownerUserId, owner), eq(workoutSessions.occurrenceId, id), inArray(workoutSessions.status, ['SCHEDULED', 'STARTED', 'PAUSED'])))
      .returning();
    for (const row of abandoned) await sessionEvent(db.orm, row);
    await db.query("UPDATE workout_occurrences SET status='CANCELED',version=version+1,updated_at=now() WHERE id=$1", [id]);
    await occurrenceEvent(db, id);
  }
}

function pagination(query: Record<string, unknown>, fields: string[]) {
  if (Object.keys(query).some(key => !fields.includes(key)) || Object.values(query).some(value => typeof value !== 'string')) reject(400, 'BAD_REQUEST');
  if (!/^[1-9][0-9]{0,2}$/.test(String(query.limit ?? '20')) || Number(query.limit ?? 20) > 100) reject(400, 'BAD_REQUEST');
  return Number(query.limit ?? 20);
}
function cursorOf(raw: unknown, scope: string): { id: string; start?: string } | undefined {
  if (raw === undefined) return;
  try {
    if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{1,1024}$/.test(raw)) throw Error();
    const value = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (value.scope !== scope || typeof value.id !== 'string' || !uuid.test(value.id)) throw Error();
    return value;
  } catch { reject(400, 'INVALID_CURSOR'); }
}
const encodeCursor = (scope: string, id: string, start?: string) => Buffer.from(JSON.stringify({ scope, id, start })).toString('base64url');
const dateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
function instant(value: unknown) {
  if (typeof value !== 'string' || !dateTime.test(value)) reject(400, 'BAD_REQUEST');
  try { return Temporal.Instant.from(value); } catch { reject(400, 'BAD_REQUEST'); }
}

export class Schedules {
  constructor(private readonly db: Database, private readonly now = () => new Date()) {}

  async get(owner: string, id: string, db: SqlClient = this.db) {
    const row = (await db.query<ScheduleRow>(scheduleSelect + ' WHERE s.owner_user_id=$1 AND s.id=$2', [owner, id])).rows[0];
    if (!row) reject(404, 'NOT_FOUND');
    return document(row);
  }

  async list(owner: string, query: Record<string, unknown>) {
    const limit = pagination(query, ['status', 'limit', 'cursor']);
    const status = query.status ?? 'ACTIVE';
    if (!['ACTIVE', 'CANCELED'].includes(String(status))) reject(400, 'BAD_REQUEST');
    const scope = fingerprint([owner, status, limit]);
    const cursor = cursorOf(query.cursor, scope);
    const rows = (await this.db.query<ScheduleRow>(scheduleSelect + ' WHERE s.owner_user_id=$1 AND s.status=$2 AND ($3::uuid IS NULL OR s.id>$3) ORDER BY s.id LIMIT $4',
      [owner, status, cursor?.id ?? null, limit + 1])).rows;
    return { items: rows.slice(0, limit).map(document), nextCursor: rows.length > limit ? encodeCursor(scope, rows[limit - 1].id) : null };
  }

  private async replay(db: SqlClient, owner: string, key: string, digest: string) {
    const row = (await db.query<{ fingerprint: string; response: ReturnType<typeof document> }>(`SELECT fingerprint,response FROM workout_idempotency
      WHERE owner_user_id=$1 AND operation='schedule:create' AND key=$2 AND expires_at>now()`, [owner, key])).rows[0];
    if (!row) return;
    if (row.fingerprint !== digest) reject(409, 'IDEMPOTENCY_CONFLICT');
    return row.response;
  }

  async create(owner: string, key: string, input: ScheduleInput) {
    const digest = fingerprint(input);
    const prior = await this.replay(this.db, owner, key, digest);
    if (prior) return prior;
    try {
      return await this.db.transaction(async db => {
        await lockOwner(db, owner);
        const prior = await this.replay(db, owner, key, digest);
        if (prior) return prior;
        const id = await insertSchedule(db, owner, input, this.now());
        const result = await this.get(owner, id, db);
        await db.query("DELETE FROM workout_idempotency WHERE owner_user_id=$1 AND operation='schedule:create' AND key=$2 AND expires_at<=now()", [owner, key]);
        await db.query(`INSERT INTO workout_idempotency(owner_user_id,operation,key,fingerprint,response) VALUES($1,'schedule:create',$2,$3,$4)`,
          [owner, key, digest, JSON.stringify(result)]);
        return result;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23P01') reject(409, 'SCHEDULE_OVERLAP');
      throw error;
    }
  }

  async occurrence(owner: string, id: string, db: SqlClient = this.db) {
    const row = (await db.query<OccurrenceRow>(occurrenceSelect+' WHERE o.owner_user_id=$1 AND o.id=$2', [owner, id])).rows[0];
    if (!row) reject(404, 'NOT_FOUND');
    return occurrenceDocument(row);
  }

  async occurrences(owner: string, query: Record<string, unknown>) {
    const limit = pagination(query, ['from', 'to', 'limit', 'cursor']);
    const from = instant(query.from), to = instant(query.to);
    const duration = to.epochMilliseconds - from.epochMilliseconds;
    if (duration <= 0 || duration > 35 * 86400000) reject(400, 'BAD_REQUEST');
    const scope = fingerprint([owner, from.toString(), to.toString(), limit]);
    const cursor = cursorOf(query.cursor, scope);
    if (cursor && (typeof cursor.start !== 'string' || !dateTime.test(cursor.start) || !Number.isFinite(Date.parse(cursor.start)))) reject(400, 'INVALID_CURSOR');
    const rows = (await this.db.query<OccurrenceRow>(occurrenceSelect+` WHERE o.owner_user_id=$1 AND starts_at>=$2 AND starts_at<$3
      AND ($4::timestamptz IS NULL OR (starts_at,id)>($4::timestamptz,$5::uuid)) ORDER BY starts_at,id LIMIT $6`,
      [owner, from.toString(), to.toString(), cursor?.start ?? null, cursor?.id ?? null, limit + 1])).rows;
    return { items: rows.slice(0, limit).map(occurrenceDocument), nextCursor: rows.length > limit ? encodeCursor(scope, rows[limit - 1].id, rows[limit - 1].starts_at.toISOString()) : null };
  }
}
