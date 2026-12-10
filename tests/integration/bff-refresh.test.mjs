import {test} from 'node:test';import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {createTestTls} from '../../backend/apps/identity/test/tls.cjs';
import {refreshBeforeRouting} from '../../backend/apps/gateway/src/bff/router.mjs';
// T66 (ADR 0029): the Gateway rotates the refresh token before routing when the access token is missing or expiring.
import {useGatewayKey,internalClaims} from '../helpers/internal-keys.mjs';
test('Gateway refreshes expiring access tokens once per refresh token',{timeout:30000},async t=>{
  const tls=await createTestTls();t.after(()=>tls.stop());await useGatewayKey(close=>t.after(close));
  const jwt=exp=>'h.'+Buffer.from(JSON.stringify({exp})).toString('base64url')+'.x';
  const fresh=jwt(Math.floor(Date.now()/1000)+600),next=jwt(Math.floor(Date.now()/1000)+900),rotated='n'.repeat(43);
  const attrs='; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=';
  let calls=0,status=204,seen;
  const identity=createServer({...tls.clients.server,ca:tls.ca,requestCert:true,rejectUnauthorized:true},async(req,res)=>{
    calls++;seen={url:req.url,headers:req.headers};for await(const chunk of req);
    await new Promise(resolve=>setTimeout(resolve,50));
    res.setHeader('cache-control','no-store');
    if(status===204)res.setHeader('set-cookie',['__Host-sg_at='+next+attrs+'900','__Host-sg_rt='+rotated+attrs+'604800']);
    if(status===401)res.setHeader('content-type','application/problem+json');
    res.writeHead(status);res.end(status===401?JSON.stringify({type:'about:blank',status:401,code:'UNAUTHENTICATED'}):undefined);
  });
  await new Promise(resolve=>identity.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>identity.close(resolve)));
  const config={webOrigin:'https://web.test',identityOrigin:'https://127.0.0.1:'+identity.address().port,tls:{...tls.clients.bff,ca:tls.ca}};
  const run=async(cookie,path='/app')=>{const set=[];const req={headers:{cookie},socket:{remoteAddress:'127.0.0.1'}};
    await refreshBeforeRouting(req,{setHeader:(name,value)=>set.push(...[value].flat())},config,path);return {cookie:req.headers.cookie,set};};

  const untouched=await run('__Host-sg_at='+fresh+'; __Host-sg_rt='+'a'.repeat(43));
  assert.equal(calls,0);assert.deepEqual(untouched.set,[]);
  assert.equal((await run('__Host-sg_rt='+'a'.repeat(43),'/api/v1/auth/logout')).set.length,0);assert.equal(calls,0);

  const results=await Promise.all([1,2,3].map(()=>run('theme=dark; __Host-sg_rt='+'b'.repeat(43))));
  assert.equal(calls,1);assert.equal(seen.url,'/api/v1/auth/refresh');assert.equal(seen.headers.cookie,'__Host-sg_rt='+'b'.repeat(43));
  for(const result of results){
    assert.equal(result.cookie,'theme=dark; __Host-sg_at='+next+'; __Host-sg_rt='+rotated);
    assert.equal(result.set.length,2);assert.match(result.set[1],/^__Host-sg_rt=n{43}; /);
  }
  status=401;
  const rejected=await run('theme=dark; __Host-sg_at='+jwt(1)+'; __Host-sg_rt='+'c'.repeat(43));
  assert.equal(rejected.cookie,'theme=dark');assert.deepEqual(rejected.set.map(value=>value.split(';')[0]),['__Host-sg_at=','__Host-sg_rt=']);
});
