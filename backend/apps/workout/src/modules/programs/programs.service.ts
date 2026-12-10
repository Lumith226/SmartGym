import { randomUUID } from 'node:crypto';
import { Temporal } from '@js-temporal/polyfill';
import { reject, uuid } from '../../contract.js';
import type { Database, Orm, SqlClient } from '../../database.js';
import { fingerprint, getOwnedPlan, saveItems, type ItemInput, type Plan, type Plans } from '../plans/plans.service.js';
import { cancelSchedule, insertSchedule, lockOwner, occurrenceEvent, releaseUnfinished } from '../scheduling/schedules.service.js';
import { validateSchedule } from '../scheduling/schedule-time.js';

export type ProgramDayInput = { weekday: number; title: string; exercises: ItemInput[] };
export type ProgramInput = { name: string; sourceTemplateId?: string; durationWeeks: number; days: ProgramDayInput[] };
export type ProgramApply = { timeZone: string; startDate: string; startLocalTime: string };
export type ProgramDay = { weekday: number; planId: string; title: string; exercises: Plan['exercises'] };
export type ProgramSchedule = { startDate: string; endDate?: string; startLocalTime: string; timeZone: string; scheduleIds: string[]; variedTimes?:boolean };
export type Program = { endedOn?: string; id: string; name: string; sourceTemplateId?: string; durationWeeks: number; status: 'ACTIVE' | 'ARCHIVED';
  version: number; createdAt: string; updatedAt: string; days: ProgramDay[]; schedule?: ProgramSchedule };

type ProgramRow = { id: string; name: string; source_template_id: string | null; duration_weeks: number; status: Program['status'];
  version: number; created_at: Date; updated_at: Date };
type ScheduleSummary = { id: string; plan_id: string; starts_on: string; ends_on: string | null; local_time: string; time_zone: string };

/** Short weekday labels, 1 = Monday as in schedules (ISO). */
export const WEEKDAY_LABEL = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
/** Plans keep a readable name in the calendar: "<program> — T2: <day title>". */
export const planName = (program: string, weekday: number, title: string) => `${program} — ${WEEKDAY_LABEL[weekday]}: ${title}`;
const dayTitleOf = (plan: Plan, weekday: number) => {
  const marker = ` — ${WEEKDAY_LABEL[weekday]}: `;
  const at = plan.name.indexOf(marker);
  return at >= 0 ? plan.name.slice(at + marker.length) : plan.name;
};

/** Minutes a day takes: every set's work and rest plus 5 minutes, rounded to 5 (same estimate as the Web). */
export function estimateMinutes(exercises: ItemInput[]) {
  const seconds = exercises.reduce((sum, ex) => sum + ex.sets * ((ex.targetDurationSeconds ?? (ex.targetReps ?? 10) * 3) + (ex.restSeconds ?? 60)), 0);
  return Math.max(10, Math.min(240, Math.round((seconds / 60 + 5) / 5) * 5));
}

const CREATE = 'program:create';

export class Programs {
  constructor(private readonly db: Database, private readonly plans: Plans, private readonly now = () => new Date()) {}

  private today(timeZone = 'UTC') {
    return Temporal.Instant.fromEpochMilliseconds(this.now().getTime()).toZonedDateTimeISO(timeZone).toPlainDate().toString();
  }

  /** Schedules of the program's plans that still run (active and not past their end date). */
  private async running(db: SqlClient, programId: string) {
    return (await db.query<ScheduleSummary>(`SELECT s.id,s.plan_id,s.start_date::text AS starts_on,s.end_date::text AS ends_on,
      to_char(s.local_start,'HH24:MI') AS local_time,s.time_zone FROM workout_schedules s JOIN workout_plans p ON p.id=s.plan_id
      WHERE p.program_id=$1 AND s.program_application_id=$1 AND s.status='ACTIVE' AND (s.end_date IS NULL OR s.end_date>=$2::date) ORDER BY s.start_date,s.id`,
      [programId, this.today()])).rows;
  }

  private async document(db: SqlClient, owner: string, row: ProgramRow): Promise<Program> {
    // An archived program shows the days that were archived with it (same transaction, so the same updated_at);
    // days replaced by earlier edits were archived at other times and stay hidden.
    const ids = (await db.query<{ id: string; program_weekday: number }>(`SELECT id,program_weekday FROM workout_plans
      WHERE program_id=$1 AND (status='ACTIVE' OR ($2::boolean AND status='ARCHIVED' AND updated_at=(SELECT updated_at FROM workout_programs WHERE id=$1))) ORDER BY program_weekday`,
      [row.id, row.status === 'ARCHIVED'])).rows;
    const days: ProgramDay[] = [];
    for (const { id, program_weekday: weekday } of ids) {
      const plan = await getOwnedPlan(db, owner, id);
      days.push({ weekday, planId: id, title: dayTitleOf(plan, weekday), exercises: plan.exercises });
    }
    const schedules = await this.running(db, row.id);
    const open = schedules.some(s => !s.ends_on);
    const schedule: ProgramSchedule | undefined = schedules.length ? {
      startDate: schedules[0].starts_on,
      ...(open ? {} : { endDate: schedules.map(s => s.ends_on!).sort().at(-1)! }),
      startLocalTime: schedules[0].local_time, timeZone: schedules[0].time_zone, scheduleIds: schedules.map(s => s.id),
      ...(new Set(schedules.map(s=>s.local_time+' '+s.time_zone)).size>1?{variedTimes:true}:{}),
    } : undefined;
    // Without a running schedule: the end date of the last one that finished, so clients can say the program is done.
    const ended = schedule ? undefined : (await db.query<{ ends_on: string | null }>(`SELECT max(s.end_date)::text AS ends_on FROM workout_schedules s JOIN workout_plans p ON p.id=s.plan_id
      WHERE p.program_id=$1 AND s.program_application_id=$1 AND s.status='ACTIVE' AND s.end_date<$2::date`, [row.id, this.today()])).rows[0]?.ends_on;
    return { id: row.id, name: row.name, ...(row.source_template_id ? { sourceTemplateId: row.source_template_id } : {}),
      durationWeeks: row.duration_weeks, status: row.status, version: row.version,
      createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), days, ...(schedule ? { schedule } : {}), ...(ended ? { endedOn: ended } : {}) };
  }

  private async owned(db: SqlClient, owner: string, id: string, lock = false) {
    const row = (await db.query<ProgramRow>("SELECT * FROM workout_programs WHERE owner_user_id=$1 AND id=$2 AND status<>'DELETED'" + (lock ? ' FOR UPDATE' : ''), [owner, id])).rows[0];
    if (!row) reject(404, 'NOT_FOUND');
    return row;
  }

  async get(owner: string, id: string, db: SqlClient = this.db) { return this.document(db, owner, await this.owned(db, owner, id)); }

  async list(owner: string, query: Record<string, unknown>) {
    if (Object.keys(query).some(key => !['status', 'limit', 'cursor'].includes(key)) ||
        Object.values(query).some(value => typeof value !== 'string')) reject(400, 'BAD_REQUEST');
    const status = String(query.status ?? 'ACTIVE');
    if (!['ACTIVE', 'ARCHIVED'].includes(status) || !/^[1-9][0-9]?$/.test(String(query.limit ?? '20')) || Number(query.limit ?? 20) > 50) reject(400, 'BAD_REQUEST');
    const limit = Number(query.limit ?? 20), scope = fingerprint([owner, status, limit]);
    let after: string | null = null;
    if (query.cursor) {
      try {
        const value = String(query.cursor);
        if (!/^[A-Za-z0-9_-]{1,1024}$/.test(value)) throw Error();
        const cursor = JSON.parse(Buffer.from(value, 'base64url').toString());
        if (cursor.scope !== scope || typeof cursor.after !== 'string' || !uuid.test(cursor.after)) throw Error();
        after = cursor.after;
      } catch { reject(400, 'INVALID_CURSOR'); }
    }
    const rows = (await this.db.query<ProgramRow>(`SELECT * FROM workout_programs WHERE owner_user_id=$1 AND status=$2
      AND ($3::uuid IS NULL OR id>$3) ORDER BY id LIMIT $4`, [owner, status, after, limit + 1])).rows;
    const items = await Promise.all(rows.slice(0, limit).map(row => this.document(this.db, owner, row)));
    return { items, nextCursor: rows.length > limit ? Buffer.from(JSON.stringify({ scope, after: items.at(-1)!.id })).toString('base64url') : null };
  }

  async create(owner: string, key: string, input: ProgramInput) {
    const digest = fingerprint(input);
    const replay = async (db: SqlClient) => {
      const row = (await db.query<{ fingerprint: string; response: Program | null }>(`SELECT fingerprint,response FROM workout_idempotency
        WHERE owner_user_id=$1 AND operation=$2 AND key=$3 AND expires_at>now()`, [owner, CREATE, key])).rows[0];
      if (!row) return;
      if (row.fingerprint !== digest) reject(409, 'IDEMPOTENCY_CONFLICT');
      if (!row.response) reject(409, 'REQUEST_IN_PROGRESS');
      return row.response;
    };
    const prior = await replay(this.db);
    if (prior) return prior;
    const items = await Promise.all(input.days.map(day => this.plans.snapshots(day)));
    return this.db.transaction(async db => {
      await db.query('DELETE FROM workout_idempotency WHERE owner_user_id=$1 AND operation=$2 AND key=$3 AND expires_at<=now()', [owner, CREATE, key]);
      const claim = (await db.query(`INSERT INTO workout_idempotency(owner_user_id,operation,key,fingerprint) VALUES($1,$2,$3,$4)
        ON CONFLICT DO NOTHING RETURNING key`, [owner, CREATE, key, digest])).rows;
      if (!claim.length) return (await replay(db))!;
      const id = randomUUID();
      await db.query('INSERT INTO workout_programs(id,owner_user_id,name,source_template_id,duration_weeks) VALUES($1,$2,$3,$4,$5)',
        [id, owner, input.name, input.sourceTemplateId ?? null, input.durationWeeks]);
      for (const [index, day] of input.days.entries()) await this.insertDay(db, owner, id, input.name, day, items[index]);
      const result = await this.get(owner, id, db);
      await db.query('UPDATE workout_idempotency SET response=$4 WHERE owner_user_id=$1 AND operation=$2 AND key=$3', [owner, CREATE, key, JSON.stringify(result)]);
      return result;
    });
  }

  private async insertDay(db: SqlClient & { orm: Orm }, owner: string, programId: string, name: string, day: ProgramDayInput, items: Plan['exercises']) {
    const planId = randomUUID();
    await db.query(`INSERT INTO workout_plans(id,owner_user_id,title,program_id,program_weekday) VALUES($1,$2,$3,$4,$5)`,
      [planId, owner, planName(name, day.weekday, day.title), programId, day.weekday]);
    await saveItems(db.orm, planId, items);
    return planId;
  }

  /**
   * Replaces the program's name, length and days. Days keep their plan (so schedules and history
   * stay attached); a removed day's schedule is canceled and its plan archived; while the program
   * runs, an added day gets a schedule with the same time and end date, and edited days refresh
   * the exercises of their future occurrences.
   */
  async replace(owner: string, id: string, expected: number, input: ProgramInput) {
    const previous = await this.get(owner, id);
    const items = await Promise.all(input.days.map(day =>
      this.plans.snapshots(day, previous.days.find(old => old.weekday === day.weekday)?.exercises)));
    return this.db.transaction(async db => {
      await lockOwner(db, owner);
      const row = await this.owned(db, owner, id, true);
      if (row.version !== expected) reject(412, 'VERSION_MISMATCH');
      if (row.status === 'ARCHIVED') reject(409, 'PROGRAM_ARCHIVED');
      const current = await this.document(db, owner, row);
      const now = this.now();
      for (const old of current.days) {
        if (input.days.some(day => day.weekday === old.weekday)) continue;
        const schedules = (await db.query<{ id: string }>("SELECT id FROM workout_schedules WHERE plan_id=$1 AND status='ACTIVE'", [old.planId])).rows;
        for (const schedule of schedules) await cancelSchedule(db, schedule.id, now);
        await db.query("UPDATE workout_plans SET status='ARCHIVED',version=version+1,updated_at=now() WHERE id=$1", [old.planId]);
      }
      for (const [index, day] of input.days.entries()) {
        const old = current.days.find(existing => existing.weekday === day.weekday);
        if (!old) {
          const planId = await this.insertDay(db, owner, id, input.name, day, items[index]);
          if (current.schedule) {
            const start = [current.schedule.startDate, this.today(current.schedule.timeZone)].sort().at(-1)!;
            await insertSchedule(db, owner, { planId, timeZone: current.schedule.timeZone, startDate: start,
              ...(current.schedule.endDate ? { endDate: current.schedule.endDate } : {}), startLocalTime: current.schedule.startLocalTime,
              durationMinutes: estimateMinutes(day.exercises), recurrence: 'WEEKLY', weekdays: [day.weekday] }, now,id);
          }
          continue;
        }
        await db.query('UPDATE workout_plans SET title=$2,version=version+1,updated_at=now() WHERE id=$1', [old.planId, planName(input.name, day.weekday, day.title)]);
        await db.query('DELETE FROM workout_plan_items WHERE plan_id=$1', [old.planId]);
        await saveItems(db.orm, old.planId, items[index]);
        if (JSON.stringify(old.exercises) !== JSON.stringify(items[index])) {
          const snapshot = JSON.stringify({ planId: old.planId, exercises: items[index] });
          await db.query("UPDATE workout_schedules SET plan_snapshot=$2,updated_at=now() WHERE plan_id=$1 AND status='ACTIVE'", [old.planId, snapshot]);
          const changed=await db.query<{id:string}>(`UPDATE workout_occurrences o SET plan_snapshot=$2,version=o.version+1,updated_at=now() FROM workout_schedules s
            WHERE o.schedule_id=s.id AND s.plan_id=$1 AND o.status='SCHEDULED' AND NOT o.overridden AND o.starts_at>$3
            AND o.plan_snapshot IS DISTINCT FROM $2::jsonb AND NOT EXISTS(SELECT 1 FROM workout_sessions ws WHERE ws.occurrence_id=o.id AND ws.status NOT IN ('SCHEDULED','ABANDONED')) RETURNING o.id`, [old.planId, snapshot, now]);
          for(const occurrence of changed.rows)await occurrenceEvent(db,occurrence.id);
        }
      }
      await db.query(`UPDATE workout_programs SET name=$2,duration_weeks=$3,version=version+1,updated_at=now() WHERE id=$1`,
        [id, input.name, input.durationWeeks]);
      return this.get(owner, id, db);
    });
  }

  /** Puts every day in the calendar every week from startDate for durationWeeks; all or nothing. */
  async apply(owner: string, id: string, input: ProgramApply) {
    validateSchedule({ planId: id, timeZone: input.timeZone, startDate: input.startDate, startLocalTime: input.startLocalTime,
      durationMinutes: 30, recurrence: 'WEEKLY', weekdays: [1] });
    return this.db.transaction(async db => {
      await lockOwner(db, owner);
      const row = await this.owned(db, owner, id, true);
      if (row.status === 'ARCHIVED') reject(409, 'PROGRAM_ARCHIVED');
      const program = await this.document(db, owner, row);
      if (!program.days.length) reject(422, 'PROGRAM_EMPTY');
      if (program.schedule) reject(409, 'PROGRAM_ALREADY_APPLIED');
      const end = Temporal.PlainDate.from(input.startDate).add({ days: row.duration_weeks * 7 - 1 }).toString();
      await releaseUnfinished(db, owner, this.now());
      for (const day of program.days) {
        await insertSchedule(db, owner, { planId: day.planId, timeZone: input.timeZone, startDate: input.startDate, endDate: end,
          startLocalTime: input.startLocalTime, durationMinutes: estimateMinutes(day.exercises), recurrence: 'WEEKLY', weekdays: [day.weekday] }, this.now(),id);
      }
      return this.get(owner, id, db);
    }).catch(error => {
      if ((error as { code?: string }).code === '23P01') reject(409, 'SCHEDULE_OVERLAP');
      throw error;
    });
  }

  /** Takes the program out of the calendar: cancels its running schedules and their future occurrences. */
  unapply(owner: string, id: string) {
    return this.db.transaction(async db => {
      await lockOwner(db, owner);
      await this.owned(db, owner, id, true);
      for (const schedule of await this.running(db, id)) await cancelSchedule(db, schedule.id, this.now());
      await releaseUnfinished(db, owner, this.now());
      return this.get(owner, id, db);
    });
  }

  archive(owner: string, id: string, expected: number) {
    return this.db.transaction(async db => {
      await lockOwner(db, owner);
      const row = await this.owned(db, owner, id, true);
      if (row.version !== expected) reject(412, 'VERSION_MISMATCH');
      // Deleting an archived program removes it for good (its rows stay for session history).
      if (row.status === 'ARCHIVED') { await db.query("UPDATE workout_programs SET status='DELETED',version=version+1,updated_at=now() WHERE id=$1", [id]); return; }
      if ((await db.query("SELECT 1 FROM workout_schedules s JOIN workout_plans p ON p.id=s.plan_id WHERE p.program_id=$1 AND s.status='ACTIVE' LIMIT 1",[id])).rows.length) reject(409, 'ACTIVE_SCHEDULE_EXISTS');
      await db.query("UPDATE workout_plans SET status='ARCHIVED',version=version+1,updated_at=now() WHERE program_id=$1 AND status='ACTIVE'", [id]);
      await db.query("UPDATE workout_programs SET status='ARCHIVED',version=version+1,updated_at=now() WHERE id=$1", [id]);
    });
  }

  /** Brings an archived program back with the days it was archived with. It returns without a calendar schedule. */
  restore(owner: string, id: string, expected: number) {
    return this.db.transaction(async db => {
      await lockOwner(db, owner);
      const row = await this.owned(db, owner, id, true);
      if (row.version !== expected) reject(412, 'VERSION_MISMATCH');
      if (row.status === 'ARCHIVED') {
        await db.query(`UPDATE workout_plans SET status='ACTIVE',version=version+1,updated_at=now() WHERE program_id=$1 AND status='ARCHIVED'
          AND updated_at=(SELECT updated_at FROM workout_programs WHERE id=$1)`, [id]);
        await db.query("UPDATE workout_programs SET status='ACTIVE',version=version+1,updated_at=now() WHERE id=$1", [id]);
      }
      return this.get(owner, id, db);
    });
  }
}
