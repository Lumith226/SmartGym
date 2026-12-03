import { Logger, listenAddress } from '@smartgym/common';
import { connectDatabase } from './database.js';
import { loadConfig } from './config.js';
import { createApp } from './app.js';

async function main() {
  const config = await loadConfig(), { port, host } = listenAddress('PORT', 'HOST', 3002);
  const database = connectDatabase();
  try {
    const { app, identity } = await createApp(database, config);
    // Scrub expired encrypted delivery tokens before listening, then every minute.
    await identity.cleanup();
    await app.listen(port, host);
    let cleaning = false;
    const timer = setInterval(async () => {
      if (cleaning) return; cleaning = true;
      try { await identity.cleanup(); } catch { console.error('Identity cleanup unavailable'); } finally { cleaning = false; }
    }, 60000).unref();
    let stopping = false;
    const stop = async () => { if (stopping) return; stopping = true; clearInterval(timer); await app.close(); await database.close(); };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    app.get(Logger).log('Identity listening on configured HTTPS endpoint');
  } catch (error) { await database.close(); throw error; }
}
main().catch(() => { console.error('Identity startup failed; verify secrets, TLS, database and migrations'); process.exitCode = 1; });
