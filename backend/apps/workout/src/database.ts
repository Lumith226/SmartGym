import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { schema } from './schema.js';

/** Drizzle handle over the same pool or transaction client (T70). */
export type Orm = NodePgDatabase<typeof schema>;

export interface SqlClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string, values?: unknown[],
  ): Promise<{ rows: T[] }>;
  /** Typed queries; inside `transaction` it runs on the transaction's connection. */
  orm?: Orm;
}

export interface Database extends SqlClient {
  orm: Orm;
  transaction<T>(action: (client: SqlClient & { orm: Orm }) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function connectDatabase(connectionString = process.env.DATABASE_URL): Database {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const pool = new Pool({
    connectionString, max: 10, connectionTimeoutMillis: 3000,
    statement_timeout: 5000, idle_in_transaction_session_timeout: 5000,
  });
  return {
    query: (sql, values) => pool.query(sql, values),
    orm: drizzle(pool, { schema }),
    async transaction<T>(action: (client: SqlClient & { orm: Orm }) => Promise<T>): Promise<T> {
      const client: PoolClient = await pool.connect();
      try {
        await client.query('BEGIN');
        const scoped = { query: client.query.bind(client) as SqlClient['query'], orm: drizzle(client, { schema }) };
        const result = await action(scoped);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
