import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Owner migrations apply on a real PostgreSQL 18 and are safe to run twice.
const services = [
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
});
