// Legacy BFF handlers still hosted by the Gateway; auth, refresh, Google and the /admin page
// guard moved to TypeScript in ../auth (T80). The remaining routes go in T81–T83.
import {loadAuthConfig,problem} from './identity-client.mjs';
import {handleAdminUsers,handleProgramTemplates} from './admin-users.mjs';
import {handleChat} from './chat.mjs';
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
    if(path==='/api/v1/chat'||path.startsWith('/api/v1/chat/')){
      if(!config)return unavailable(res,'RAG_DISABLED');
      await handleChat(req,res,config.webOrigin);return true;
    }
    if(req.method==='GET'&&(path==='/api/v1/program-templates'||path==='/api/v1/program-categories')){
      if(!config)return unavailable(res,'CATALOG_UNAVAILABLE');
      await handleProgramTemplates(req,res,config.webOrigin);return true;
    }
    if(path.startsWith('/api/v1/pose/')){
      if(!config)return unavailable(res,'AUTH_UNAVAILABLE');
      await handlePoseLive(req,res,config.webOrigin,pose);return true;
    }
    if(ADMIN_API(path)||(req.method==='GET'&&path==='/api/v1/admin/media-uploads')){
      if(!config)return unavailable(res,'AUTH_UNAVAILABLE');
      await handleAdminUsers(req,res,config.webOrigin);return true;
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
