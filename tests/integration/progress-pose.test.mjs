import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {once} from 'node:events';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createTestTls} from '../../backend/apps/identity/test/tls.cjs';
import {createInternalKeys} from '../helpers/internal-keys.mjs';
import {loadPoseClient} from '../../backend/apps/progress/dist/modules/logs/pose-client.js';

test('Progress refuses an expired, missing or foreign Pose result and distinguishes outages', async t=>{
  const tls=await createTestTls();
  t.after(tls.stop);
  const keys=await createInternalKeys(['progress']);
  t.after(keys.stop);
  const owner=randomUUID(),id=randomUUID();
  let status=410;
  const verifier=keys.verifier('pose',{progress:['user','results.read']});
  const server=createServer({...tls.clients.server,ca:tls.ca,requestCert:true,rejectUnauthorized:true},async(req,res)=>{
    const claims=await verifier.verify(req.headers.authorization,['user','results.read']);
    assert.equal(claims.userId,owner);
    const detail=req.url.endsWith('/video');
    res.writeHead(detail ? status : 200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(detail ? {} : {source:'LIVE',id,repCount:3}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const env={PROGRESS_POSE_ORIGIN:'https://127.0.0.1:'+server.address().port,
    PROGRESS_POSE_TLS_KEY_FILE:join(tls.directory,'progress.key'),
    PROGRESS_POSE_TLS_CERT_FILE:join(tls.directory,'progress.crt'),
    PROGRESS_POSE_TLS_CA_FILE:join(tls.directory,'ca.crt')};
  const prior={...process.env};
  Object.assign(process.env,env);
  t.after(()=>{for(const name of Object.keys(env)) if(prior[name])process.env[name]=prior[name];else delete process.env[name];});
  const pose=await loadPoseClient(keys.signer('progress'));
  for(status of [410,404]) assert.equal(await pose(id,owner),undefined);
  status=503;
  await assert.rejects(pose(id,owner),/unavailable/);
  status=200;
  assert.equal((await pose(id,owner)).repCount,3);
});
