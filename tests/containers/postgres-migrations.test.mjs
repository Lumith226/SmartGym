import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Owner migrations apply on a real PostgreSQL 18 and are safe to run twice.
const services = [
  { name: 'catalog', tables: ['exercises', 'revision_equipment', 'revision_muscle_groups'] },
  { name: 'progress', tables: ['workout_logs', 'progress_pose_claims'] },
  { name: 'identity', tables: ['users', 'refresh_tokens', 'account_deletions'] },
  { name: 'workout', tables: ['workout_plans', 'workout_occurrences', 'workout_sessions'] },
];

describe.each(services)('$name migrations', ({ name, tables }) => {
  let container, db;
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:18').start();
    const { connectDatabase } = await import(`../../backend/apps/${name}/dist/database.js`);
    db = connectDatabase(container.getConnectionUri());
  });
  afterAll(async () => { await db?.close(); await container?.stop(); });

  it('creates the owner tables and is idempotent', async () => {
    const { migrate } = await import(`../../backend/apps/${name}/dist/migrate.js`);
    await migrate(db);
    await migrate(db);
    const { rows } = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
    const present = rows.map(row => row.table_name);
    for (const table of tables) expect(present).toContain(table);
  });

  if (name === 'progress') it('reserves both set and summary IDs across AI and POSE per owner', async () => {
    const { migrate } = await import('../../backend/apps/progress/dist/migrate.js');
    await migrate(db);
    const owner = randomUUID(), first = randomUUID(), second = randomUUID();
    const summary = poseResultId => ({poseResultId, repCount: 3, source: 'LIVE'});
    const snapshot = { aiSummary: summary(first), aiResults: [first, second].map(id => ({summary: summary(id)})) };
    await db.query(`INSERT INTO workout_logs(id,owner_user_id,performed_at,source_type,source_snapshot)
      VALUES(gen_random_uuid(),$1,now(),'AI',$2)`, [owner, JSON.stringify(snapshot)]);
    const direct = (user, result) => db.query(`INSERT INTO workout_logs(id,owner_user_id,performed_at,source_type,source_snapshot,pose_result_id)
      VALUES(gen_random_uuid(),$1,now(),'POSE','{}',$2)`, [user, result]);
    for (const id of [first, second]) {
      await expect(direct(owner, id)).rejects.toMatchObject({code:'23505', constraint:'progress_pose_claims_pkey'});
    }
    // Storage uniqueness is scoped by owner. The API separately validates ownership.
    await direct(randomUUID(), second);
    const { rows } = await db.query('SELECT result_id FROM progress_pose_claims WHERE owner_user_id=$1', [owner]);
    expect(rows.map(row => row.result_id).sort()).toEqual([first, second].sort());
  });
});
