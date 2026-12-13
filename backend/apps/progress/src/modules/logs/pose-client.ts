import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import type { InternalSigner } from '@smartgym/common';

/** Summary of a result that was imported from the Pose service; kept so logs imported earlier still read. */
export type ImportedPoseSummary={id:string;source:'LIVE'|'VIDEO';exerciseId:string;modelVersion:string;configVersion:string;repCount:number;repCountStatus:'AVAILABLE';formStatus:'ASSESSED'|'INSUFFICIENT_EVIDENCE'|'UNSUPPORTED';completedAt:string;expiresAt:string};

/** What Pose stored for one session: the summary plus the engine's answer for each completed rep. */
export type PoseSession={
  source:'LIVE'|'VIDEO';exerciseId:string;modelVersion?:string;repCount:number|null;formStatus:'ASSESSED'|'INSUFFICIENT_EVIDENCE'|'UNSUPPORTED';
  reps:{atSeconds:number;usable:boolean;errors:string[]}[];
  labels:{key:string;kind:'error'|'attribute'}[];
};
/** Resolves to undefined when Pose has no such result for the owner (missing, foreign or expired). Rejects when Pose cannot be reached. */
export type PoseClient=(id:string,owner:string)=>Promise<PoseSession|undefined>;

type Reply={status:number;body:unknown};

export async function loadPoseClient(signer:InternalSigner):Promise<PoseClient|undefined>{
  const origin=process.env.PROGRESS_POSE_ORIGIN;
  // Without a Pose origin Progress keeps what the browser sends (older deployments).
  if(!origin)return undefined;
  if(new URL(origin).origin!==origin||new URL(origin).protocol!=='https:')throw Error('Pose HTTPS origin required');
  const [key,cert,ca]=await Promise.all(['KEY','CERT','CA'].map(field=>{const path=process.env['PROGRESS_POSE_TLS_'+field+'_FILE'];if(!path)throw Error('Missing Pose certificate');return readFile(path,'utf8');}));
  const get=(path:string,owner:string)=>new Promise<Reply>((resolve,fail)=>{
    const bearer='Bearer '+signer.token('pose',{scope:['user','results.read'],actor:owner});
    const req=request(new URL(path,origin),{key,cert,ca,method:'GET',agent:false,signal:AbortSignal.timeout(5000),headers:{accept:'application/json',authorization:bearer}},res=>{
      const chunks:Buffer[]=[];let size=0;
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>4*1024*1024)req.destroy(Error('Pose response too large'));else chunks.push(chunk);});res.on('error',fail);
      res.on('end',()=>{try{resolve({status:res.statusCode??503,body:JSON.parse(Buffer.concat(chunks).toString())});}catch(error){fail(error);}});
    });req.on('error',fail);req.end();
  });
  return async(id,owner)=>{
    const base='/internal/v1/pose/results/'+id.toLowerCase();
    const [summary,video]=await Promise.all([get(base,owner),get(base+'/video',owner)]);
    if([summary.status,video.status].some(status=>status===404||status===410))return undefined;
    if(summary.status!==200||video.status!==200)throw Error('Pose unavailable');
    const s=summary.body as Record<string,any>,v=video.body as Record<string,any>;
    if(String(s?.id).toLowerCase()!==id.toLowerCase()||(s.source!=='LIVE'&&s.source!=='VIDEO'))throw Error('Pose result mismatch');
    const rows:any[]=Array.isArray(v?.rep_results)?v.rep_results.slice(0,500):[];
    const labels=new Map<string,'error'|'attribute'>();
    const reps=rows.slice(0,100).map(row=>{
      const errors:string[]=[];
      for(const label of Array.isArray(row?.label_results)?row.label_results:[]){
        if(!label?.detected||typeof label.key!=='string'||!/^[a-z0-9_]{1,80}$/.test(label.key))continue;
        const kind=label.kind==='error'?'error':'attribute';
        if(labels.size<40)labels.set(label.key,kind);
        if(kind==='error'&&errors.length<10)errors.push(label.key);
      }
      const end=Number(row?.rep_interval?.end);
      return {atSeconds:Math.max(0,Math.min(14400,Math.round(Number.isFinite(end)?end:0))),usable:row?.quality?.usable!==false,errors};
    });
    return {source:s.source,exerciseId:String(s.exerciseId),modelVersion:typeof s.modelVersion==='string'?s.modelVersion:undefined,
      repCount:Number.isInteger(s.repCount)?s.repCount:null,formStatus:s.formStatus,reps,labels:[...labels].map(([key,kind])=>({key,kind}))};
  };
}
