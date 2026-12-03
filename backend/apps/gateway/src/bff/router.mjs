// Legacy BFF handlers still hosted by the Gateway; auth, refresh, Google and the /admin page
// guard moved to TypeScript in ../auth (T80). The remaining routes go in T81–T83.
import {loadAuthConfig,problem} from './identity-client.mjs';
import {handleCatalogAdmin} from './catalog-admin.mjs';
import {handleAdminUsers,handleProgramTemplates} from './admin-users.mjs';
import {handleWorkout} from './workout.mjs';
import {handleProgress} from './progress.mjs';
import {handleNotifications} from './notifications.mjs';
import {handleChat} from './chat.mjs';
import {handleMediaGateway} from './media-gateway.mjs';
import {attachPoseLiveBff,handlePoseLive,loadPoseLiveConfig} from './pose-live.mjs';
import {loadPoseStudio} from './pose-studio.mjs';
export {redactError} from './resilience.mjs';

const ADMIN_API=path=>path==='/api/v1/admin/overview-stats'||path==='/api/v1/admin/identity-audit'||
  path==='/api/v1/admin/users'||path.startsWith('/api/v1/admin/users/')||path.startsWith('/api/v1/admin/rag/')||
  path==='/api/v1/admin/program-templates'||path.startsWith('/api/v1/admin/program-templates/')||
  path==='/api/v1/admin/program-categories'||path.startsWith('/api/v1/admin/program-categories/');

/**
 * Builds the legacy handlers. `http` returns true when it answered the request;
 * false means the request belongs to Web and must be proxied unchanged.
 */
export async function createBff(){
  const enabled=process.env.BFF_AUTH_ENABLED==='true',config=enabled?await loadAuthConfig():null;
  const pose=config?await loadPoseLiveConfig():null;
  const studio=config?await loadPoseStudio(config.webOrigin):null;
  const unavailable=(res,code)=>{problem(res,503,code);return true;};

  async function http(req,res){
    if(!req.url?.startsWith('/')||req.url.startsWith('//')){problem(res,400,'BAD_REQUEST');return true;}
    const url=new URL(req.url,config?.webOrigin??'http://localhost'),path=url.pathname;
    if(await handleMediaGateway(req,res,url,config?.webOrigin))return true;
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
