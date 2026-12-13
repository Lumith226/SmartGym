import { Logger, listenAddress } from '@smartgym/common';
import { createProgressApp } from './app.js';
import { loadAuthConfig } from './auth.js';
import { loadCatalogClient } from './modules/logs/catalog-client.js';
import { loadWorkoutClient } from './modules/logs/workout-client.js';
import { loadPoseClient } from './modules/logs/pose-client.js';
import { connectDatabase } from './database.js';
async function main(){
  const {port,host}=listenAddress('PROGRESS_PORT','PROGRESS_HOST',3445);
  const auth=await loadAuthConfig(),catalog=await loadCatalogClient(auth.signer),workout=await loadWorkoutClient(auth.signer),pose=await loadPoseClient(auth.signer),db=connectDatabase();
  let app:Awaited<ReturnType<typeof createProgressApp>>|undefined;
  try{
    if(!(await db.query('SELECT 1 FROM progress_migrations WHERE version=3')).rows.length)throw Error('Migration required');
    app=await createProgressApp(db,auth,catalog,workout,undefined,pose);await app.listen(port,host);
    let closing=false;const stop=()=>{if(closing)return;closing=true;void app!.close().finally(()=>db.close());};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);app.get(Logger).log('Progress ready');
  }catch(error){await app?.close();await db.close();throw error;}
}
main().catch(()=>{console.error('Progress startup failed; verify config, certificates and schema');process.exitCode=1;});
