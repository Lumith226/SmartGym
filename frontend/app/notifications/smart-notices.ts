'use client';
import {useCallback,useEffect,useState} from 'react';
import {workout,type Occurrence,type Page} from '../workout/api';
import {extractPrs} from '../progress/log-format';
import type {Log,Summary} from '../progress/types';

export type SmartKind='missed'|'streak'|'pr'|'weekly';
export type SmartNotice={id:string;kind:SmartKind;title:string;message:string;href:string;at:string};
export const SMART_LABELS:Record<SmartKind,{title:string;description:string}>={
  missed:{title:'Lỡ buổi tập',description:'Báo khi một buổi đã lên lịch qua giờ mà chưa có kết quả tập.'},
  streak:{title:'Chuỗi ngày tập',description:'Chúc mừng khi đạt mốc 3, 7, 14, 30 ngày và nhắc khi sắp mất chuỗi.'},
  pr:{title:'Kỷ lục cá nhân (PR)',description:'Báo khi một buổi tập phá kỷ lục của bạn.'},
  weekly:{title:'Tóm tắt tuần',description:'Mỗi tuần một lần: số buổi, tổng rep của 7 ngày qua và so với 7 ngày trước.'},
};
const PREFS_KEY='sg:smart-notice-prefs',DISMISSED_KEY='sg:smart-notice-dismissed',CHANGE='smartgym:smart-notices-changed';
const DEFAULT_PREFS:Record<SmartKind,boolean>={missed:true,streak:true,pr:true,weekly:true};
export function readPrefs():Record<SmartKind,boolean>{try{return{...DEFAULT_PREFS,...JSON.parse(localStorage.getItem(PREFS_KEY)||'{}')};}catch{return DEFAULT_PREFS;}}
export function writePrefs(prefs:Record<SmartKind,boolean>){localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));window.dispatchEvent(new Event(CHANGE));}
function readDismissed():string[]{try{return JSON.parse(localStorage.getItem(DISMISSED_KEY)||'[]');}catch{return [];}}
export function dismissSmart(ids:string[]){const next=[...new Set([...readDismissed(),...ids])].slice(-200);localStorage.setItem(DISMISSED_KEY,JSON.stringify(next));window.dispatchEvent(new Event(CHANGE));}

const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Ho_Chi_Minh';
const ymd=(d:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const addDay=(date:string,n:number)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const hm=(d:Date)=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit'}).format(d);
const MILESTONES=[30,14,7,3];

async function missed():Promise<SmartNotice[]>{
  const now=Date.now();
  const r=await workout<Page<Occurrence>>('workout-occurrences?'+new URLSearchParams({from:new Date(now-3*86400000).toISOString(),to:new Date(now).toISOString(),limit:'20'}));
  return r.data.items.filter(o=>o.status==='SCHEDULED'&&!o.session&&Date.parse(o.endAt)<now).map(o=>{
    const start=new Date(o.startAt),today=ymd(new Date())===ymd(start);
    return{id:'missed:'+o.id,kind:'missed' as const,title:'Bạn đã lỡ buổi '+(o.planName??'tập'),
      message:(today?'Hôm nay':new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit'}).format(start))+' lúc '+hm(start)+'. Mở buổi để tập bù hoặc dời lịch.',href:'/app/lich/buoi/'+o.id,at:o.endAt};});
}
async function streak():Promise<SmartNotice[]>{
  const today=ymd(new Date());
  const r=await workout<Summary>('progress/summary?'+new URLSearchParams({from:addDay(today,-60),to:today,timeZone:zone()}));
  const days=new Set(r.data.series.filter(d=>d.workoutCount>0).map(d=>d.date));
  const doneToday=days.has(today);let current=0,cursor=doneToday?today:addDay(today,-1);
  while(days.has(cursor)){current++;cursor=addDay(cursor,-1);}
  const out:SmartNotice[]=[],startKey=addDay(cursor,1),now=new Date().toISOString();
  const mile=MILESTONES.find(m=>current>=m);
  if(mile)out.push({id:`streak:${mile}:${startKey}`,kind:'streak',title:`Chuỗi ${current} ngày tập liên tiếp`,message:`Bạn đã đạt mốc ${mile} ngày. Giữ nhịp này nhé!`,href:'/tien-do',at:now});
  if(!doneToday&&current>=2&&new Date().getHours()>=16)out.push({id:'streak:risk:'+today,kind:'streak',title:`Chuỗi ${current} ngày sắp mất`,message:'Hôm nay bạn chưa tập. Một buổi ngắn cũng giữ được chuỗi.',href:'/app',at:now});
  return out;
}
async function prs():Promise<SmartNotice[]>{
  const now=Date.now();
  const r=await workout<Page<Log>>('progress/logs?'+new URLSearchParams({from:new Date(now-7*86400000).toISOString(),to:new Date(now+60000).toISOString(),limit:'30'}));
  return r.data.items.flatMap(log=>{const list=extractPrs((log as {notes?:string}).notes);if(!list.length)return [];
    return[{id:'pr:'+log.id,kind:'pr' as const,title:'Kỷ lục mới!',message:list.slice(0,2).join(' · ')+(list.length>2?` và ${list.length-2} kỷ lục khác`:''),href:'/ket-qua-tap/'+log.id,at:(log as {performedAt:string}).performedAt}];});
}
async function weekly():Promise<SmartNotice[]>{
  const today=ymd(new Date()),dow=(new Date(today+'T00:00:00Z').getUTCDay()+6)%7,monday=addDay(today,-dow);
  const from=addDay(today,-6),prevFrom=addDay(today,-13),prevTo=addDay(today,-7);
  const r=await workout<Summary>('progress/summary?'+new URLSearchParams({from:prevFrom,to:today,timeZone:zone()}));
  const sum=(a:string,b:string)=>r.data.series.filter(d=>d.date>=a&&d.date<=b).reduce((t,d)=>({n:t.n+d.workoutCount,rep:t.rep+d.repetitions}),{n:0,rep:0});
  const cur=sum(from,today),old=sum(prevFrom,prevTo);
  if(!cur.n)return [];
  const diff=cur.n-old.n,cmp=old.n===0?'7 ngày trước đó bạn chưa tập buổi nào.':diff>0?`Nhiều hơn 7 ngày trước ${diff} buổi.`:diff<0?`Ít hơn 7 ngày trước ${-diff} buổi.`:'Bằng 7 ngày trước.';
  return[{id:'weekly:'+monday,kind:'weekly',title:'Tóm tắt 7 ngày qua',message:`${cur.n} buổi, ${cur.rep} rep. ${cmp}`,href:'/tien-do',at:new Date().toISOString()}];
}
/** Derived notices (missed session, streak, PR): computed from existing services, not stored; dismissals and switches live in this browser. */
export function useSmartNotices(active:boolean){
  const [items,setItems]=useState<SmartNotice[]>([]);
  const refresh=useCallback(async()=>{
    if(typeof document==='undefined'||document.visibilityState!=='visible')return;
    const prefs=readPrefs(),dismissed=new Set(readDismissed());
    const jobs:[SmartKind,()=>Promise<SmartNotice[]>][]=[['missed',missed],['streak',streak],['pr',prs],['weekly',weekly]];
    const results=await Promise.all(jobs.map(([k,f])=>prefs[k]?f().catch(()=>[] as SmartNotice[]):Promise.resolve([] as SmartNotice[])));
    setItems(results.flat().filter(n=>!dismissed.has(n.id)).sort((a,b)=>b.at.localeCompare(a.at)));
  },[]);
  useEffect(()=>{if(!active)return;void refresh();const t=setInterval(()=>void refresh(),120000);
    window.addEventListener(CHANGE,refresh);window.addEventListener('smartgym:notifications-changed',refresh);window.addEventListener('focus',refresh);
    return()=>{clearInterval(t);window.removeEventListener(CHANGE,refresh);window.removeEventListener('smartgym:notifications-changed',refresh);window.removeEventListener('focus',refresh);};},[active,refresh]);
  return items;
}
