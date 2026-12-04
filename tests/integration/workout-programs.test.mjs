import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { startPostgres } from '../helpers/postgres.mjs';
import { connectDatabase } from '../../backend/apps/workout/dist/database.js';
import { migrate } from '../../backend/apps/workout/dist/migrate.js';
import { Plans } from '../../backend/apps/workout/dist/modules/plans/plans.service.js';
import { Programs } from '../../backend/apps/workout/dist/modules/programs/programs.service.js';
import { Schedules } from '../../backend/apps/workout/dist/modules/scheduling/schedules.service.js';

// Workout programs (ADR 0033): the backfill of migration 007 and the program aggregate, run in
// process against a real PostgreSQL. Catalog refs come from a named fake client.
const code = error => error?.getResponse?.()?.code;
const fakeCatalog = async ids => ids.map(exerciseId => ({ exerciseId, available: true, nameVi: 'Bài ' + exerciseId }));
const exercise = (exerciseId, sets = 3) => ({ exerciseId, sets, targetReps: 10, restSeconds: 60 });

test('Workout programs: backfill, create, replace, apply, unapply and archive', { timeout: 120000 }, async t => {
  const pg = await startPostgres();
  const db = connectDatabase(pg.connectionString);
  t.after(async () => { await db.close(); await pg.stop(); });

  // Migrations 001-006 first, then plans named the way the Web used to group them.
  const dir = new URL('../../backend/apps/workout/migrations/', import.meta.url);
  const files = (await readdir(dir)).filter(name => /^\d{3}_/.test(name)).sort();
  for (const name of files.slice(0, 6)) {
    const sql = await readFile(new URL(name, dir), 'utf8');
    await db.query(sql);
    await db.query('INSERT INTO workout_migrations VALUES($1,$2)', [Number(name.slice(0, 3)), createHash('sha256').update(sql).digest('hex')]);
  }
  const legacyOwner = randomUUID();
  const legacy = async (title, createdAt) => {
    const id = randomUUID();
    await db.query('INSERT INTO workout_plans(id,owner_user_id,title,created_at) VALUES($1,$2,$3,$4)', [id, legacyOwner, title, createdAt]);
    await db.query('INSERT INTO workout_plan_items(id,plan_id,sort_order,exercise_id,title_snapshot,target_sets,target_reps) VALUES($1,$2,0,$3,$4,3,10)',
      [randomUUID(), id, 'bodyweight_squat', 'Squat không tạ']);
    return id;
  };
  const monday = await legacy('Full Body — T2: Thân dưới', '2026-01-01T00:00:00Z');
  const wednesday = await legacy('Full Body — T4: Thân trên', '2026-01-01T00:00:01Z');
  const duplicate = await legacy('Full Body — T2: Thân dưới', '2026-01-02T00:00:00Z');
  const single = await legacy('Buổi tối thử', '2026-01-03T00:00:00Z');
  await migrate(db);

  const now = () => new Date('2026-12-04T03:00:00Z');
  const programs = new Programs(db, new Plans(db, fakeCatalog), now);
  const backfilled = (await programs.list(legacyOwner, {})).items;
  assert.equal(backfilled.length, 2);
  const fullBody = backfilled.find(p => p.name === 'Full Body');
  assert.deepEqual(fullBody.days.map(d => [d.weekday, d.title]), [[1, 'Thân dưới'], [3, 'Thân trên']]);
  // The newer duplicate Monday joined the program; the older one stays a standalone plan.
  assert.equal(fullBody.days[0].planId, duplicate);
  assert.equal(fullBody.days[1].planId, wednesday);
  const standalone = (await db.query('SELECT program_id FROM workout_plans WHERE id=$1', [monday])).rows[0];
  assert.equal(standalone.program_id, null);
  assert.deepEqual(backfilled.find(p => p.name === 'Buổi tối thử').days.map(d => [d.weekday, d.planId]), [[1, single]]);

  // Create is idempotent and stores one plan per day.
  const owner = randomUUID(), key = 'program-create-0001';
  const input = { name: 'Push Pull', sourceTemplateId: 'push_pull', durationWeeks: 2,
    days: [{ weekday: 1, title: 'Đẩy', exercises: [exercise('push_up')] }, { weekday: 4, title: 'Kéo', exercises: [exercise('pull_up')] }] };
  const created = await programs.create(owner, key, input);
  assert.deepEqual(await programs.create(owner, key, input), created);
  await assert.rejects(programs.create(owner, key, { ...input, name: 'Khác' }), e => code(e) === 'IDEMPOTENCY_CONFLICT');
  assert.equal(created.days.length, 2);
  assert.equal(created.days[0].exercises[0].exerciseNameVi, 'Bài push_up');
  const planNames = (await db.query('SELECT title FROM workout_plans WHERE program_id=$1 ORDER BY program_weekday', [created.id])).rows.map(r => r.title);
  assert.deepEqual(planNames, ['Push Pull — T2: Đẩy', 'Push Pull — T5: Kéo']);
  await assert.rejects(programs.get(randomUUID(), created.id), e => code(e) === 'NOT_FOUND');

  // Apply puts every day in the calendar for durationWeeks weeks, once.
  const applied = await programs.apply(owner, created.id, { timeZone: 'Asia/Bangkok', startDate: '2026-12-07', startLocalTime: '18:00' });
  assert.deepEqual({ ...applied.schedule, scheduleIds: applied.schedule.scheduleIds.length },
    { startDate: '2026-12-07', endDate: '2026-12-20', startLocalTime: '18:00', timeZone: 'Asia/Bangkok', scheduleIds: 2 });
  const occurrences = (await db.query(`SELECT count(*)::int AS n FROM workout_occurrences o JOIN workout_schedules s ON s.id=o.schedule_id
    JOIN workout_plans p ON p.id=s.plan_id WHERE p.program_id=$1 AND o.status='SCHEDULED'`, [created.id])).rows[0].n;
  assert.equal(occurrences, 4);
  await assert.rejects(programs.apply(owner, created.id, { timeZone: 'Asia/Bangkok', startDate: '2026-12-07', startLocalTime: '18:00' }),
    e => code(e) === 'PROGRAM_ALREADY_APPLIED');

  // A second program at the same time rolls back entirely on overlap.
  const clash = await programs.create(owner, 'program-create-0002', { name: 'Trùng giờ', durationWeeks: 1, days: [{ weekday: 1, title: 'A', exercises: [exercise('squat')] }] });
  await assert.rejects(programs.apply(owner, clash.id, { timeZone: 'Asia/Bangkok', startDate: '2026-12-07', startLocalTime: '18:00' }),
    e => code(e) === 'SCHEDULE_OVERLAP');
  assert.equal((await programs.get(owner, clash.id)).schedule, undefined);

  // Replace while applied: edited days keep their plan, a removed day loses its schedule, an added day gets one.
  await assert.rejects(programs.replace(owner, created.id, applied.version + 1, input), e => code(e) === 'VERSION_MISMATCH');
  const replaced = await programs.replace(owner, created.id, applied.version, { ...input, name: 'Push Pull Legs',
    days: [{ weekday: 1, title: 'Đẩy nặng', exercises: [exercise('push_up', 4)] }, { weekday: 6, title: 'Chân', exercises: [exercise('squat')] }] });
  assert.equal(replaced.version, applied.version + 1);
  assert.deepEqual(replaced.days.map(d => [d.weekday, d.title]), [[1, 'Đẩy nặng'], [6, 'Chân']]);
  assert.equal(replaced.days[0].planId, created.days[0].planId);
  assert.equal(replaced.schedule.scheduleIds.length, 2);
  assert.equal(replaced.schedule.endDate, '2026-12-20');
  const removed = (await db.query('SELECT status FROM workout_plans WHERE id=$1', [created.days[1].planId])).rows[0].status;
  assert.equal(removed, 'ARCHIVED');
  const snapshot = (await db.query(`SELECT o.plan_snapshot FROM workout_occurrences o JOIN workout_schedules s ON s.id=o.schedule_id
    WHERE s.plan_id=$1 AND o.status='SCHEDULED' ORDER BY o.starts_at LIMIT 1`, [created.days[0].planId])).rows[0].plan_snapshot;
  assert.equal(snapshot.exercises[0].sets, 4);

  // Archive waits for the schedules to be removed.
  await assert.rejects(programs.archive(owner, created.id, replaced.version), e => code(e) === 'ACTIVE_SCHEDULE_EXISTS');
  const unapplied = await programs.unapply(owner, created.id);
  assert.equal(unapplied.schedule, undefined);
  await programs.archive(owner, created.id, unapplied.version);
  assert.equal((await programs.get(owner, created.id)).status, 'ARCHIVED');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM workout_plans WHERE program_id=$1 AND status='ACTIVE'", [created.id])).rows[0].n, 0);
  await assert.rejects(programs.apply(owner, created.id, { timeZone: 'Asia/Bangkok', startDate: '2026-12-07', startLocalTime: '18:00' }),
    e => code(e) === 'PROGRAM_ARCHIVED');
  assert.deepEqual((await programs.list(owner, { status: 'ARCHIVED' })).items.map(p => p.id), [created.id]);
  const independentOwner=randomUUID();
  const independent=await programs.create(independentOwner,'independent-day-0001',input);
  const manual=await new Schedules(db,()=>new Date('2026-12-04T00:00:00Z')).create(independentOwner,randomUUID(),{
    planId:independent.days[0].planId,timeZone:'Asia/Bangkok',startDate:'2026-12-07',startLocalTime:'10:00',durationMinutes:30,recurrence:'ONCE'});
  assert.equal((await programs.get(independentOwner,independent.id)).schedule,undefined,'a one-off day does not mark the program applied');
  const whole=await programs.apply(independentOwner,independent.id,{timeZone:'Asia/Bangkok',startDate:'2026-12-07',startLocalTime:'18:00'});
  assert.equal(whole.schedule.scheduleIds.length,2);
  await programs.unapply(independentOwner,independent.id);
  assert.equal((await db.query('SELECT status FROM workout_schedules WHERE id=$1',[manual.id])).rows[0].status,'ACTIVE','unapply preserves independent schedules');
  await assert.rejects(programs.archive(independentOwner,independent.id,whole.version),e=>code(e)==='ACTIVE_SCHEDULE_EXISTS');
});
