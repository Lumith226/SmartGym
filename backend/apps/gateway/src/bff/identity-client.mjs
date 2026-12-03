import {readFile} from 'node:fs/promises';
import {request} from 'node:https';
import {InternalSigner} from '@smartgym/common';
import {valid} from './contracts.mjs';
import {getCachedSession,setCachedSession,invalidateCachedSession,invalidateUserSessionCache} from './resilience.mjs';
export {invalidateCachedSession,invalidateUserSessionCache};
// ADR 0029 / T66: short-lived access token plus rotating refresh token, both host-only cookies.
export const ACCESS='__Host-sg_at',REFRESH='__Host-sg_rt',SESSION=ACCESS;
const ACCESS_VALUE=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,REFRESH_VALUE=/^[A-Za-z0-9_-]{43}$/;
const attributes='; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=';
export const clearSessionCookie=[ACCESS+'='+attributes+'0',REFRESH+'='+attributes+'0'];
const accessCookie=/^__Host-sg_at=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=900$/;
const refreshCookie=/^__Host-sg_rt=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800$/;
/** True when Identity answered with exactly the access cookie followed by the refresh cookie. */
export const validTokenCookies=cookies=>cookies.length===2&&accessCookie.test(cookies[0])&&refreshCookie.test(cookies[1])&&cookies[0].length<=4200;
export const validClearCookies=cookies=>cookies.length===2&&cookies[0]===clearSessionCookie[0]&&cookies[1]===clearSessionCookie[1];
export class AuthError extends Error{
  constructor(status=503,code='AUTH_UNAVAILABLE'){super(code);this.status=status;this.code=code;}
}
let configuration;
export function loadAuthConfig(){
  if(process.env.BFF_AUTH_ENABLED!=='true')return Promise.reject(new AuthError());
  return configuration??=readConfig();
}
async function readConfig(){
  const required=name=>{const value=process.env[name];if(!value)throw new AuthError();return value;};
  const webOrigin=required('BFF_WEB_ORIGIN'),identityOrigin=required('BFF_IDENTITY_ORIGIN');
  for(const value of [webOrigin,identityOrigin]){const url=new URL(value);if(url.protocol!=='https:'||url.origin!==value)throw new AuthError();}
  const [key,cert,ca]=await Promise.all(['BFF_IDENTITY_KEY_FILE','BFF_IDENTITY_CERT_FILE','BFF_IDENTITY_CA_FILE'].map(name=>readFile(required(name),'utf8')));
  return{webOrigin,identityOrigin,tls:{key,cert,ca}};
}
/** Reads one auth cookie; duplicates or malformed values are treated as unauthenticated. */
export function cookieValue(header,name){
  const matches=String(header??'').split(';').map(part=>part.trim()).filter(part=>part.startsWith(name+'='));
  if(matches.length>1)throw new AuthError(401,'UNAUTHENTICATED');
  const value=matches[0]?.slice(name.length+1);
  if(!value)return undefined;
  if(!(name===ACCESS?ACCESS_VALUE.test(value)&&value.length<=4096:REFRESH_VALUE.test(value)))throw new AuthError(401,'UNAUTHENTICATED');
  return value;
}
/** The auth cookies to forward to Identity, or undefined when the browser has none. */
export function sessionCookie(header=''){
  const access=cookieValue(header,ACCESS),refresh=cookieValue(header,REFRESH);
  const parts=[access&&ACCESS+'='+access,refresh&&REFRESH+'='+refresh].filter(Boolean);
  return parts.length?parts.join('; '):undefined;
}
/** Access token inside a forwarded cookie string (cache key for the introspected assertion). */
export const accessTokenOf=cookie=>cookie?cookieValue(cookie,ACCESS):undefined;
export const hasLegacySessionCookie = (header = '') => header.split(';').some(part => part.trim().startsWith('sg_session='));
export const clearLegacySessionCookie = 'sg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
let signer;
/** Signs the Gateway's internal JWTs (ADR 0029, T68) with SMARTGYM_INTERNAL_KEY_FILE. */
export const gatewaySigner=()=>signer??=InternalSigner.fromEnv('gateway');
/** Internal JWT for a call to `audience` made on behalf of the user in `assertion`. */
export const serviceToken=(assertion,audience)=>gatewaySigner().forUser(audience,assertion.userId,assertion.roles);
export async function identityRequest(config,path,{method='GET',body,cookie,ip,origin,csrf,ifMatch}={}){
  const pathname=path.split('?')[0];
  const allowed=['/api/v1/me','/api/v1/me/password','/api/v1/admin/users','/api/v1/admin/stats','/api/v1/admin/identity-audit','/internal/v1/identity/sessions/introspect','/internal/v1/identity/google-login'].includes(pathname)||
    /^\/api\/v1\/auth\/[a-z-]+$/.test(pathname)||/^\/api\/v1\/admin\/users\/[^/]+(?:\/(status|role|restore))?$/.test(pathname);
  if(!allowed)throw new AuthError();
  const payload=body===undefined?undefined:JSON.stringify(body);
  const headers={accept:'application/json',authorization:'Bearer '+gatewaySigner().token('identity',{scope:['auth']}),...(payload===undefined?{}:{'content-type':'application/json','content-length':String(Buffer.byteLength(payload))}),
    ...(cookie?{cookie}:{}),...(ip?{'x-smartgym-client-ip':ip}:{}),...(origin?{origin}:{}),...(csrf?{'x-smartgym-csrf':csrf}:{}),...(ifMatch?{'if-match':ifMatch}:{})};
  return new Promise((resolve,reject)=>{
    const req=request(new URL(path,config.identityOrigin),{...config.tls,method,headers,agent:false,signal:AbortSignal.timeout(5000)},res=>{
      let text='';res.setEncoding('utf8');res.on('data',chunk=>{text+=chunk;if(Buffer.byteLength(text)>131072)req.destroy(new Error('Response too large'));});
      res.on('error',()=>reject(new AuthError()));
      res.on('end',()=>{try{
        if(res.headers['cache-control']!=='no-store')throw new AuthError();
        if(text&&!res.headers['content-type']?.startsWith('application/json')&&!res.headers['content-type']?.startsWith('application/problem+json'))throw new AuthError();
        resolve({status:res.statusCode,body:text?JSON.parse(text):null,cookies:res.headers['set-cookie']??[],retryAfter:res.headers['retry-after']});
      }catch{reject(new AuthError());}});
    });req.on('error',()=>reject(new AuthError()));req.end(payload);
  });
}
async function verifiedSession(rawCookie){
  const cookie=sessionCookie(rawCookie),handle=accessTokenOf(cookie);if(!handle)throw new AuthError(401,'UNAUTHENTICATED');
  const config=await loadAuthConfig();
  const cached=await getCachedSession(handle);
  if(cached)return {config,cookie,assertion:cached};
  const assertion=await identityRequest(config,'/internal/v1/identity/sessions/introspect',{method:'POST',body:{accessToken:handle}});
  if(assertion.status===401)throw new AuthError(401,'UNAUTHENTICATED');
  if(assertion.status!==200||!valid('IdentityAssertion',assertion.body)||!assertion.body.emailVerified||Date.parse(assertion.body.expiresAt)<=Date.now())throw new AuthError();
  await setCachedSession(handle,assertion.body);
  return {config,cookie,assertion:assertion.body};
}
export async function assertionForSession(rawCookie){
  if(process.env.BFF_AUTH_ENABLED!=='true')throw new AuthError();
  const {assertion}=await verifiedSession(rawCookie);
  return assertion;
}
export async function adminAssertionForSession(rawCookie){
  if(process.env.BFF_AUTH_ENABLED!=='true')throw new AuthError();
  const {assertion}=await verifiedSession(rawCookie);
  if(!assertion.roles.includes('ADMIN'))throw new AuthError(403,'ADMIN_REQUIRED');
  return assertion;
}
export async function profileForSession(rawCookie){
  const {config,cookie,assertion}=await verifiedSession(rawCookie);
  const profile=await identityRequest(config,'/api/v1/me',{cookie});
  if(profile.status===401)throw new AuthError(401,'UNAUTHENTICATED');
  if(profile.status!==200||!valid('Profile',profile.body)||!profile.body.emailVerified||profile.body.id!==assertion.userId||
    JSON.stringify(profile.body.roles)!==JSON.stringify(assertion.roles))throw new AuthError();
  return profile.body;
}
