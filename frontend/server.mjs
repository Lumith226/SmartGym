import next from 'next';
import {createServer as httpServer} from 'node:http';
import {createServer as httpsServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {redactError} from './server/resilience.mjs';
// BFF routes live in the Gateway since T65 (ADR 0028); this server only renders the UI
// and is reached through the Gateway over mTLS. T67 replaces it with `next start`.
const fatal=(kind)=>(err)=>{console.error(kind,redactError(err));process.exit(1);};
process.on('uncaughtException',fatal('[UNCAUGHT EXCEPTION]'));
process.on('unhandledRejection',fatal('[UNHANDLED REJECTION]'));

function problem(res,status,code){
  res.writeHead(status,{'content-type':'application/problem+json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify({type:'about:blank',status,code}));
}

async function main(){
  const port=Number(process.env.PORT??'3000'),hostname=process.env.HOST??'0.0.0.0';
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid web port');
  const enabled=process.env.BFF_AUTH_ENABLED==='true';
  const webTls=enabled?{key:await readFile(process.env.BFF_WEB_KEY_FILE,'utf8'),cert:await readFile(process.env.BFF_WEB_CERT_FILE,'utf8'),minVersion:'TLSv1.2'}:null;
  const app=next({dev:process.env.NEXT_DEV==='true',hostname,port});await app.prepare();const handler=app.getRequestHandler();
  const server=(enabled?httpsServer.bind(null,webTls):httpServer)(async(req,res)=>{
    try{
      if(!req.url?.startsWith('/')||req.url.startsWith('//')){problem(res,400,'BAD_REQUEST');return;}
      const path=req.url.split('?')[0];
      if(req.method==='GET'&&(path==='/health/live'||path==='/health/ready')){
        res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
        res.end(JSON.stringify({status:path.endsWith('/live')?'live':'ready'}));return;
      }
      if(path.startsWith('/internal/')){problem(res,404,'NOT_FOUND');return;}
      await handler(req,res);
    }catch{if(!res.headersSent)problem(res,503,'WEB_UNAVAILABLE');else res.end();}
  });
  server.requestTimeout=10000;server.headersTimeout=10000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,hostname,resolve);});
  const stop=()=>{server.close(()=>{void app.close();});setTimeout(()=>process.exit(0),10000).unref();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
  console.log('SmartGym Web ready');
}
main().catch((err)=>{console.error('Web startup failed; verify build and TLS config', redactError(err));process.exitCode=1;});
