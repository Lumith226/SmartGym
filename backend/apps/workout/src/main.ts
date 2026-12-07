import { createWorkoutApp } from './app.js';
import { loadAuthConfig } from './auth.js';
import { loadCatalogClient } from './modules/plans/catalog-client.js';
import { connectDatabase } from './database.js';
import { loadWorkoutConfig } from './config.js';
import { Logger } from '@smartgym/common';

async function main() {
  const config = loadWorkoutConfig();
  const auth = await loadAuthConfig(), catalog = await loadCatalogClient(auth.signer), db = connectDatabase(config.DATABASE_URL);
  let app: Awaited<ReturnType<typeof createWorkoutApp>> | undefined;
  try {
    if (!(await db.query('SELECT 1 FROM workout_migrations WHERE version=9')).rows.length) throw new Error('Migration required');
    app = await createWorkoutApp(db, auth, catalog);
    await app.listen(config.WORKOUT_PORT, config.WORKOUT_HOST);
    let closing = false;
    const stop = () => {
      if (closing) return;
      closing = true;
      void app!.close().finally(() => db.close());
    };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    app.get(Logger).log('Workout ready');
  } catch (error) { await app?.close(); await db.close(); throw error; }
}
main().catch(() => { console.error('Workout startup failed; verify config, certificates and schema'); process.exitCode = 1; });
