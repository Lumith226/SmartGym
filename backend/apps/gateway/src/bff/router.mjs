// BFF routes moved from the Web custom server into the Gateway (T65, ADR 0028).
// Handlers keep their original contract checks; only the host process changed.
import {createHash} from 'node:crypto';
import {loadAuthConfig,profileForSession,AuthError,ACCESS,REFRESH,cookieValue,identityRequest,validTokenCookies,clearSessionCookie,invalidateCachedSession} from './identity-client.mjs';
import {handleAuth,problem,readBody} from './auth.mjs';
import {handleGoogleAuth,loadAuthJsConfig} from './auth-js.mjs';
import {handleCatalogAdmin} from './catalog-admin.mjs';
import {handleAdminUsers,handleProgramTemplates} from './admin-users.mjs';
import {handleWorkout} from './workout.mjs';
import {handleProgress} from './progress.mjs';
import {handleNotifications} from './notifications.mjs';
import {handleChat} from './chat.mjs';
import {handleMediaGateway} from './media-gateway.mjs';
import {attachPoseLiveBff,handlePoseLive,loadPoseLiveConfig} from './pose-live.mjs';
import {loadPoseStudio} from './pose-studio.mjs';
import {clientIp} from './client-ip.mjs';
export {redactError} from './resilience.mjs';

const ADMIN_FORBIDDEN='<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width"><title>Không có quyền quản trị — SmartGym</title><main><h1>Không có quyền quản trị</h1><p>Tài khoản của bạn không có quyền truy cập trang này.</p><a href="/app">Về tài khoản</a> · <a href="/">Thư viện bài tập</a></main></html>';
const ADMIN_API=path=>path==='/api/v1/admin/overview-stats'||path==='/api/v1/admin/identity-audit'||
  path==='/api/v1/admin/users'||path.startsWith('/api/v1/admin/users/')||path.startsWith('/api/v1/admin/rag/')||
  path==='/api/v1/admin/program-templates'||path.startsWith('/api/v1/admin/program-templates/')||
  path==='/api/v1/admin/program-categories'||path.startsWith('/api/v1/admin/program-categories/');

async function googleAuth(req,res,url,config){
  if(!req.socket.encrypted||req.headers.host!==url.host){problem(res,403,'ORIGIN_REJECTED');return;}
  if(!['GET','POST'].includes(req.method)){problem(res,405,'METHOD_NOT_ALLOWED');return;}
  const headers=new Headers();
  for(const name of ['cookie','origin','content-type','x-auth-return-redirect']){
    if(typeof req.headers[name]==='string')headers.set(name,req.headers[name]);
  }
  let body;
  if(req.method==='POST'){
    if(headers.get('origin')!==url.origin||['cross-site','same-site'].includes(req.headers['sec-fetch-site'])){problem(res,403,'CSRF_REJECTED');return;}
    if(headers.get('content-type')?.split(';')[0].trim()!=='application/x-www-form-urlencoded'){problem(res,400,'BAD_REQUEST');return;}
    try{body=await readBody(req,4096);}catch{problem(res,400,'BAD_REQUEST');return;}
  }
  const response=await handleGoogleAuth(new Request(url,{method:req.method,headers,body}),config,clientIp(req));
  const outgoing=Object.fromEntries(response.headers);
  const cookies=response.headers.getSetCookie();
  if(cookies.length)outgoing['set-cookie']=cookies;
  res.writeHead(response.status,outgoing);
  res.end(Buffer.from(await response.arrayBuffer()));
}

const REFRESH_BEFORE_MS=30000,inflight=new Map();
const expiresAt=token=>{try{return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8')).exp*1000;}catch{return 0;}};
const withTokens=(header,tokens)=>[...String(header??'').split(';').map(part=>part.trim())
  .filter(part=>part&&!part.startsWith(ACCESS+'=')&&!part.startsWith(REFRESH+'=')),
  ...(tokens?[ACCESS+'='+tokens.access,REFRESH+'='+tokens.refresh]:[])].join('; ');
const cookieToken=cookie=>cookie.slice(cookie.indexOf('=')+1,cookie.indexOf(';'));

/**
 * T66 (ADR 0029): when the access token is missing or about to expire but a refresh
 * token is present, rotate it before routing so the request carries a fresh token.
 * Concurrent requests with the same refresh token share one rotation; a rejected
 * refresh token clears both cookies and the request continues unauthenticated.
 */
export async function refreshBeforeRouting(req,res,config,path){
  if(path.startsWith('/api/v1/auth/')||path.startsWith('/api/auth/')||path.startsWith('/_next/'))return;
  let access,refresh;
  try{access=cookieValue(req.headers.cookie,ACCESS);refresh=cookieValue(req.headers.cookie,REFRESH);}catch{return;}
  if(!refresh||(access&&expiresAt(access)-Date.now()>REFRESH_BEFORE_MS))return;
  const key=createHash('sha256').update(refresh).digest('hex');
  let pending=inflight.get(key);
  if(!pending){
    pending=identityRequest(config,'/api/v1/auth/refresh',{method:'POST',body:{},cookie:REFRESH+'='+refresh,
      ip:clientIp(req),origin:config.webOrigin,csrf:'1'}).catch(()=>null);
    inflight.set(key,pending);
    // Keep the result briefly so requests racing the first one reuse the same pair.
    void pending.finally(()=>setTimeout(()=>inflight.delete(key),5000).unref());
  }
  const upstream=await pending;
  if(upstream?.status===204&&validTokenCookies(upstream.cookies)){
    if(access)await invalidateCachedSession(access);
    req.headers.cookie=withTokens(req.headers.cookie,{access:cookieToken(upstream.cookies[0]),refresh:cookieToken(upstream.cookies[1])});
    res.setHeader('Set-Cookie',upstream.cookies);
  }else if(upstream?.status===401){
    req.headers.cookie=withTokens(req.headers.cookie);
    res.setHeader('Set-Cookie',clearSessionCookie);
  }
}

/**
 * Builds the Gateway BFF. `http` returns true when it answered the request;
 * false means the request belongs to Web and must be proxied unchanged.
 * `upgrade` returns true when it took the socket (Pose live / Pose Studio).
 */
export async function createBff(){
  const enabled=process.env.BFF_AUTH_ENABLED==='true',config=enabled?await loadAuthConfig():null;
  if(config)await loadAuthJsConfig();
  const pose=config?await loadPoseLiveConfig():null;
  const studio=config?await loadPoseStudio(config.webOrigin):null;
  const unavailable=(res,code)=>{problem(res,503,code);return true;};

  async function http(req,res){
    if(!req.url?.startsWith('/')||req.url.startsWith('//')){problem(res,400,'BAD_REQUEST');return true;}
    const url=new URL(req.url,config?.webOrigin??'http://localhost'),path=url.pathname;
    if(path.startsWith('/internal/')){problem(res,404,'NOT_FOUND');return true;}
    if(config)await refreshBeforeRouting(req,res,config,path);
    if(await handleMediaGateway(req,res,url,config?.webOrigin))return true;
    if(path.startsWith('/api/auth/')){
      if(!config)return unavailable(res,'AUTH_UNAVAILABLE');
      await googleAuth(req,res,url,config);return true;
    }
    if(path==='/api/v1/chat'||path.startsWith('/api/v1/chat/')){
      if(!config)return unavailable(res,'RAG_DISABLED');
      await handleChat(req,res,config.webOrigin);return true;
    }
    if(/^\/api\/v1\/(notifications|notification-preferences)(\/|$)/.test(path)){
      if(!config)return unavailable(res,'NOTIFICATION_UNAVAILABLE');
      await handleNotifications(req,res,config.webOrigin);return true;
    }
    if(path.startsWith('/api/v1/progress/')){
      if(!config)return unavailable(res,'PROGRESS_UNAVAILABLE');
      await handleProgress(req,res,config.webOrigin);return true;
    }
    if(req.method==='GET'&&(path==='/api/v1/program-templates'||path==='/api/v1/program-categories')){
      if(!config)return unavailable(res,'CATALOG_UNAVAILABLE');
      await handleProgramTemplates(req,res,config.webOrigin);return true;
    }
    if(path==='/api/v1/exercises'||/^\/api\/v1\/workout-(plans|schedules|occurrences)(\/|$)/.test(path)){
      if(!config)return unavailable(res,'WORKOUT_UNAVAILABLE');
      await handleWorkout(req,res,config.webOrigin);return true;
    }
    if(path.startsWith('/api/v1/pose/')){
      if(!config)return unavailable(res,'AUTH_UNAVAILABLE');
      await handlePoseLive(req,res,config.webOrigin,pose);return true;
    }
    if(path.startsWith('/api/pose-studio/')){
      if(!studio)return unavailable(res,'POSE_UNAVAILABLE');
      await studio.http(req,res);return true;
    }
    if(ADMIN_API(path)||(req.method==='GET'&&path==='/api/v1/admin/media-uploads')){
      if(!config)return unavailable(res,'AUTH_UNAVAILABLE');
      await handleAdminUsers(req,res,config.webOrigin);return true;
    }
    if(path.startsWith('/api/v1/admin/')){
      if(!config)return unavailable(res,'CATALOG_UNAVAILABLE');
      await handleCatalogAdmin(req,res,config.webOrigin);return true;
    }
    if(path.startsWith('/api/v1/auth/')||path==='/api/v1/me'||path==='/api/v1/me/password'){
      await handleAuth(req,res,config);return true;
    }
    if(path==='/admin'||path.startsWith('/admin/')){
      // Admin pages are rendered by Web; the Gateway only lets admins through.
      try{
        const profile=await profileForSession(req.headers.cookie??'');
        if(!profile.roles.includes('ADMIN')){
          res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-frame-options':'DENY'});
          res.end(ADMIN_FORBIDDEN);return true;
        }
      }catch(error){
        if(error instanceof AuthError&&error.status===401){res.writeHead(303,{Location:'/dang-nhap?next=%2Fadmin','cache-control':'no-store'});res.end();return true;}
        problem(res,503,'AUTH_UNAVAILABLE');return true;
      }
    }
    return false;
  }

  // Pose live keeps its own upgrade path; Pose Studio shares the listener.
  // Any other upgrade is left to the caller (proxied to Web).
  function attach(server,fallback){
    const upgrade=(req,socket,head)=>studio?.isUpgrade(req.url)?studio.upgrade(req,socket,head):fallback(req,socket,head);
    const stopPose=pose?.live?attachPoseLiveBff(server,config.webOrigin,pose,{fallback:upgrade}):null;
    if(!stopPose)server.on('upgrade',upgrade);
    return ()=>{stopPose?.();studio?.close();};
  }

  return {http,attach};
}
