import { writeFile } from 'node:fs/promises';
import { InternalSigner } from '@smartgym/common';
import { connectDatabase } from './database.js';
import { DeletionSaga, httpPurgeCall } from './modules/accounts/deletion-saga.js';

/**
 * Account-deletion saga worker (T72). `node dist/deletion-main.js` runs the loop;
 * `node dist/deletion-main.js retry <userId>` re-arms a FAILED saga.
 */
async function main() {
  const db = connectDatabase();
  try {
    if (process.argv[2] === 'retry') {
      const userId = process.argv[3] ?? '';
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId)) throw new Error('Usage: deletion-main.js retry <userId>');
      const saga = new DeletionSaga(db, async () => { throw new Error('not used'); });
      console.log(await saga.retry(userId.toLowerCase()) ? 'Deletion saga re-armed' : 'No FAILED deletion saga for that user');
      return;
    }
    const saga = new DeletionSaga(db, await httpPurgeCall(InternalSigner.fromEnv('identity')));
    let stopped = false;
    const stop = () => { stopped = true; };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    while (!stopped) {
      let worked = false;
      try { worked = await saga.tick(); } catch { console.error('Deletion saga tick failed; state retained'); }
      if (process.env.SMARTGYM_WORKER_HEARTBEAT === 'true') await writeFile('/tmp/smartgym-worker-ready', '');
      if (!worked) await new Promise(resolve => setTimeout(resolve, 5000));
    }
  } finally { await db.close(); }
}
main().catch(error => { console.error('Identity deletion worker failed:', error instanceof Error ? error.message : 'unknown'); process.exitCode = 1; });
