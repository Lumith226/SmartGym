import { Logger, listenAddress } from '@smartgym/common';
import { createApp } from './app.js';
import { connectDatabase } from './database.js';
import { loadAdminConfig } from './modules/admin/admin-auth.js';
import { createAdminApp } from './admin-app.js';
import { loadMediaConfig } from './modules/media/media-storage.js';

async function main() {
  const database = connectDatabase();
  const apps: { close(): Promise<void> }[] = [];
  let media: ReturnType<typeof loadMediaConfig>;
  try {
    media = loadMediaConfig();
    const config = await loadAdminConfig();
    const requireAuth = process.env.CATALOG_REQUIRE_AUTH === 'true';
    if (requireAuth && !config) throw new Error('CATALOG_REQUIRE_AUTH requires CATALOG_ADMIN_ENABLED=true and mTLS config');
    const app = await createApp(database, media?.storage, requireAuth ? config : undefined);
    apps.push(app);
    const { port, host } = listenAddress('PORT', 'HOST', 3001);
    await app.listen(port, host);
    if (config) {
      const { port: adminPort, host: adminHost } = listenAddress('CATALOG_ADMIN_PORT', 'CATALOG_ADMIN_HOST', 3101);
      if (adminPort === port) throw new Error('Invalid admin port');
      const admin = await createAdminApp(database, config, media);
      apps.push(admin);
      await admin.listen(adminPort, adminHost);
    }
    let stopping = false;
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      process.once(signal, () => {
        if (stopping) return;
        stopping = true;
        void Promise.allSettled(apps.map(item => item.close())).then(() => { media?.close(); return database.close(); });
      });
    }
    app.get(Logger).log('Catalog listening on port ' + port);
  } catch (error) {
    await Promise.allSettled(apps.map(item => item.close()));
    media?.close();
    await database.close();
    throw error;
  }
}
main().catch(() => { console.error('Catalog startup failed. Check configuration and database.'); process.exitCode = 1; });
