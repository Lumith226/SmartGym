import {readFile} from 'node:fs/promises';
import {request} from 'node:https';
import {valid} from './contracts.mjs';
// Server Components read the signed-in profile through the Gateway (ADR 0031, T68): Web forwards
// the browser's auth cookies to `GET /api/v1/me` and never calls Identity or holds service keys.
export class AuthError extends Error{
  constructor(status=503,code='AUTH_UNAVAILABLE'){super(code);this.status=status;this.code=code;}
}
const ACCESS='__Host-sg_at',REFRESH='__Host-sg_rt';
/** The auth cookies to forward, or undefined when the browser has none; duplicates count as unauthenticated. */
function authCookies(header=''){
  const parts=header.split(';').map(part=>part.trim()),pick=name=>{
    const values=parts.filter(part=>part.startsWith(name+'='));
    if(values.length>1)throw new AuthError(401,'UNAUTHENTICATED');
    return values[0];
  };
  const cookies=[pick(ACCESS),pick(REFRESH)].filter(Boolean);
  return cookies.length?cookies.join('; '):undefined;
}
let configuration;
async function readConfig(){
  const origin=process.env.WEB_GATEWAY_ORIGIN,caFile=process.env.WEB_GATEWAY_CA_FILE;
  if(!origin||!caFile)throw new AuthError();
  const url=new URL(origin);if(url.protocol!=='https:'||url.origin!==origin)throw new AuthError();
  return {origin,ca:await readFile(caFile,'utf8')};
}
export async function profileForSession(rawCookie){
  if(process.env.BFF_AUTH_ENABLED!=='true')throw new AuthError();
  const cookie=authCookies(rawCookie);if(!cookie)throw new AuthError(401,'UNAUTHENTICATED');
  const config=await (configuration??=readConfig().catch(error=>{configuration=undefined;throw error;}));
  const result=await new Promise((resolve,reject)=>{
    const req=request(new URL('/api/v1/me',config.origin),{ca:config.ca,method:'GET',agent:false,signal:AbortSignal.timeout(5000),headers:{accept:'application/json',cookie}},res=>{
      let text='';res.setEncoding('utf8');res.on('data',chunk=>{text+=chunk;if(Buffer.byteLength(text)>16384)req.destroy(new Error('Response too large'));});
      res.on('error',()=>reject(new AuthError()));
      res.on('end',()=>{try{resolve({status:res.statusCode,body:text?JSON.parse(text):null});}catch{reject(new AuthError());}});
    });
    req.on('error',()=>reject(new AuthError()));req.end();
  });
  if(result.status===401)throw new AuthError(401,'UNAUTHENTICATED');
  if(result.status!==200||!valid('Profile',result.body)||!result.body.emailVerified)throw new AuthError();
  return result.body;
}
