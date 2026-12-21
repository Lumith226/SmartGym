'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,CalendarClock} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {workout,WorkoutError,type Occurrence,type Page} from '../workout/api';
import {useUnsaved} from '../workout/shared';
import {Button as KitButton,FIELD,Loading,Notice as Banner,Segmented} from '../../components/ui/page-kit';
import {cn} from '../../lib/utils';
import {useUiStore} from '../../lib/ui-store';
import { toast } from '../../lib/toast';
import {dismissSmart,readPrefs,writePrefs,SMART_LABELS,useSmartNotices,type SmartKind,type SmartNotice} from './smart-notices';
type Notice={id:string;kind:'WORKOUT_REMINDER';title:string;message:string;occurrenceId:string;createdAt:string;readAt:string|null};
type InboxPage={items:Notice[];unreadCount:number;nextCursor:string|null};
type Preferences={reminderInAppEnabled:boolean;reminderEmailEnabled:boolean;leadMinutes:number;version:number};
function errorText(error:unknown){
  if(error instanceof WorkoutError){if(error.status===401)return 'Phiên đã hết hiệu lực. Đăng nhập lại rồi thử lại; thay đổi chưa lưu được giữ tại đây.';
    if(error.code==='VERSION_MISMATCH')return 'Cấu hình đã thay đổi ở nơi khác. Thay đổi của bạn vẫn được giữ. Tải cấu hình mới để đối chiếu trước khi lưu lại.';
    if(error.code==='INVALID_CURSOR')return 'Danh sách thông báo đã thay đổi. Đóng rồi mở lại chuông.';
    if(error.status===422||error.status===400)return 'Kiểm tra kênh nhận và số phút báo trước từ 5 đến 1440.';}
  return 'Chưa kết nối được dịch vụ thông báo. Hãy thử lại. Nếu vừa lưu, tải cấu hình trên server để đối chiếu kết quả.';
}
function ErrorFeedback({error,retry}:{error:unknown;retry?:()=>void}){return <Banner tone="error"><span role="alert" aria-label="Lỗi thông báo">{errorText(error)}</span>
  {error instanceof WorkoutError&&error.status===401&&<> <a className="font-semibold underline" href="/dang-nhap">Đăng nhập lại</a></>}
  {retry&&<> <button type="button" className="font-semibold underline" onClick={retry}>Thử tải lại</button></>}</Banner>;}
function signalChange(){window.dispatchEvent(new Event('smartgym:notifications-changed'));}
function useInbox(path:string){
  const [data,setData]=useState<InboxPage>(),[error,setError]=useState<unknown>(),[loading,setLoading]=useState(true);
  const controller=useRef<AbortController|undefined>(undefined),generation=useRef(0);
  const refresh=useCallback(async()=>{
    const serial=++generation.current;controller.current?.abort();const current=new AbortController();controller.current=current;setLoading(true);
    try{const value=await workout<InboxPage>(path,{signal:current.signal});if(serial===generation.current&&!current.signal.aborted){setData(value.data);setError(undefined);}}
    catch(e){if(serial===generation.current&&!current.signal.aborted){setError(e);if(e instanceof WorkoutError&&e.status===401)setData(undefined);}}
    finally{if(serial===generation.current&&!current.signal.aborted)setLoading(false);}
  },[path]);
  useEffect(()=>{setData(undefined);setError(undefined);void refresh();
    const visibleRefresh=()=>{if(document.visibilityState==='visible')void refresh();};
    window.addEventListener('focus',visibleRefresh);window.addEventListener('smartgym:notifications-changed',visibleRefresh);document.addEventListener('visibilitychange',visibleRefresh);
    const timer=setInterval(visibleRefresh,30000);return()=>{++generation.current;controller.current?.abort();clearInterval(timer);window.removeEventListener('focus',visibleRefresh);window.removeEventListener('smartgym:notifications-changed',visibleRefresh);document.removeEventListener('visibilitychange',visibleRefresh);};
  },[refresh]);
  return{data,error,loading,refresh,forget:()=>setData(undefined)};
}
/** Bell in the header: unread count and the list of reminders; hidden for visitors who are not signed in. */
export function NotificationBell(){
  const pathname=usePathname(),[count,setCount]=useState<number|null>(null),[soon,setSoon]=useState(false),smart=useSmartNotices(count!==null);
  const {activePanel,setActivePanel}=useUiStore(),open=activePanel==='notifications',setOpen=useCallback((v:boolean|((x:boolean)=>boolean))=>setActivePanel((typeof v==='function'?v(useUiStore.getState().activePanel==='notifications'):v)?'notifications':null),[setActivePanel]);
  const box=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{let stop=false,timer:ReturnType<typeof setInterval>|undefined;const c=new AbortController();
    const load=()=>{if(document.visibilityState!=='visible')return;workout<InboxPage>('notifications?limit=1&unreadOnly=true',{signal:c.signal})
      .then(r=>{if(!stop)setCount(r.data.unreadCount);
        const now=Date.now();return workout<Page<Occurrence>>('workout-occurrences?'+new URLSearchParams({from:new Date(now).toISOString(),to:new Date(now+86400000).toISOString(),limit:'5'}),{signal:c.signal})
          .then(o=>{if(!stop)setSoon(o.data.items.some(x=>x.status==='SCHEDULED'&&!x.session));}).catch(()=>{});}).catch(e=>{if(!stop&&e instanceof WorkoutError&&(e.status===401||e.status===403)){setCount(null);clearInterval(timer);}});};
    load();timer=setInterval(load,60000);window.addEventListener('smartgym:notifications-changed',load);
    return()=>{stop=true;c.abort();clearInterval(timer);window.removeEventListener('smartgym:notifications-changed',load);};},[pathname]);
  useEffect(()=>{if(useUiStore.getState().activePanel==='notifications')setActivePanel(null);},[pathname,setActivePanel]);
  useEffect(()=>{if(!open)return;
    const outside=(e:PointerEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);button.current?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[open]);
  if(count===null)return null;
  return <div ref={box}>
    <button ref={button} type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} aria-label={(count??0)+smart.length?`Thông báo, ${(count??0)+smart.length} chưa đọc`:'Thông báo'} title="Thông báo"
      className={cn(open&&'bg-muted text-foreground','relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground dark:text-zinc-300 dark:hover:bg-[#1f1f1f] dark:hover:text-white',open&&'bg-muted text-foreground')}>
      <Bell size={17} aria-hidden="true"/>
      {count===0&&smart.length===0&&soon&&<span className="absolute right-1.5 top-1.5 size-2.5 rounded-full border-2 border-background bg-primary" role="img" aria-label="Có buổi tập sắp tới"/>}
      {(count??0)+smart.length>0&&<span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#e0183a] px-1 text-[12px] font-bold leading-none text-white">{(count??0)+smart.length>99?'99+':(count??0)+smart.length}</span>}
    </button>
    {open&&<Inbox close={()=>setOpen(false)} smart={smart}/>}
  </div>;
}

function Inbox({close,smart}:{close:()=>void;smart:SmartNotice[]}){
  const {data,error,refresh,forget}=useInbox('notifications?limit=10');
  const [older,setOlder]=useState<Notice[]>([]),[next,setNext]=useState<string|null|undefined>(undefined),[busy,setBusy]=useState(false);
  const [read,setRead]=useState<string[]>([]),[actionError,setActionError]=useState<unknown>();
  const items=data?[...data.items,...older.filter(o=>!data.items.some(i=>i.id===o.id))]:[];
  const isRead=(item:Notice)=>Boolean(item.readAt)||read.includes(item.id);
  const cursor=next===undefined?data?.nextCursor:next;
  const unread=items.filter(item=>!isRead(item));
  const date=(value:string)=>new Intl.DateTimeFormat('vi-VN',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
  function fail(e:unknown){setActionError(e);if(e instanceof WorkoutError&&e.status===401)forget();}
  async function mark(ids:string[]){setActionError(undefined);
    try{for(const id of ids){await workout('notifications/'+id+'/read',{method:'PUT'});setRead(r=>[...r,id]);}}
    catch(e){fail(e);}finally{signalChange();}}
  async function loadOlder(){if(busy||!cursor)return;setBusy(true);setActionError(undefined);
    try{const result=await workout<InboxPage>('notifications?'+new URLSearchParams({limit:'10',cursor}));setOlder(o=>[...o,...result.data.items]);setNext(result.data.nextCursor);}
    catch(e){fail(e);}finally{setBusy(false);}}
  // "Mark all" covers every unread notice, including the ones not loaded yet.
  async function markAll(){if(busy)return;setBusy(true);setActionError(undefined);
    try{const ids:string[]=[];let after:string|null=null;
      for(let page=0;page<10;page++){const result:{data:InboxPage}=await workout<InboxPage>('notifications?'+new URLSearchParams({limit:'50',unreadOnly:'true',...(after?{cursor:after}:{})}));
        ids.push(...result.data.items.map(i=>i.id));after=result.data.nextCursor;if(!after)break;}
      await mark(ids);}
    catch(e){fail(e);}finally{setBusy(false);}}
  const [upcoming,setUpcoming]=useState<Occurrence[]>();
  useEffect(()=>{const c=new AbortController(),now=Date.now();
    workout<Page<Occurrence>>('workout-occurrences?'+new URLSearchParams({from:new Date(now).toISOString(),to:new Date(now+3*86400000).toISOString(),limit:'5'}),{signal:c.signal})
      .then(r=>setUpcoming(r.data.items.filter(o=>o.status==='SCHEDULED'&&!o.session))).catch(()=>setUpcoming([]));
    return()=>c.abort();},[]);
  const when=(value:string)=>{const d=new Date(value),t=new Date(),tm=new Date(t.getTime()+86400000),hm=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit'}).format(d);
    const day=d.toDateString()===t.toDateString()?'Hôm nay':d.toDateString()===tm.toDateString()?'Ngày mai':new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit'}).format(d);return day+' · '+hm;};
  const link='text-xs font-semibold text-primary-ink hover:underline dark:text-primary-ink';
  return <div role="dialog" aria-label="Thông báo" className="fixed inset-x-3 top-[70px] z-50 flex max-h-[calc(100dvh-80px)] flex-col overflow-hidden border border-border bg-card text-left shadow-lg sm:inset-x-auto sm:right-[max(0.75rem,calc((100%-var(--content-max))/2))] sm:w-96">
    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
      <h2 className="m-0 text-sm font-bold text-foreground">Thông báo</h2>
      {data&&unread.length>0&&<button type="button" disabled={busy} onClick={()=>void markAll()} className={cn(link,'cursor-pointer disabled:opacity-50')}>Đánh dấu đã đọc hết</button>}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto">
      {!!(error||actionError)&&<div className="p-3"><ErrorFeedback error={actionError??error} retry={()=>{setActionError(undefined);void refresh();}}/></div>}
      {!data&&!error&&<div className="p-3"><Loading>Đang tải thông báo...</Loading></div>}
      {smart.length>0&&<section aria-label="Gợi ý cho bạn"><div className="flex items-center justify-between bg-muted px-4 py-2"><h3 className="m-0 font-display text-base text-muted-foreground uppercase">Dành cho bạn</h3>
        <button type="button" onClick={()=>dismissSmart(smart.map(n=>n.id))} className={cn(link,'cursor-pointer')}>Bỏ qua hết</button></div>
        <ul className="m-0 list-none divide-y divide-border p-0">{smart.map(n=><li key={n.id} className="flex items-stretch hover:bg-muted"><Link href={n.href} onClick={()=>{dismissSmart([n.id]);close();}} className="flex min-w-0 flex-1 gap-3 px-4 py-3 no-underline">
          <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center text-base',n.kind==='missed'?'bg-amber-500/15':n.kind==='pr'?'bg-primary/15':n.kind==='weekly'?'bg-sky-500/15':'bg-emerald-500/15')} aria-hidden="true">{n.kind==='missed'?'⏰':n.kind==='pr'?'🏆':n.kind==='weekly'?'📊':'🔥'}</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-foreground">{n.title}</span><span className="block text-xs text-muted-foreground">{n.message}</span></span></Link>
          <button type="button" aria-label="Bỏ qua thông báo này" onClick={()=>dismissSmart([n.id])} className="cursor-pointer px-3 text-muted-foreground hover:text-foreground">×</button></li>)}</ul></section>}
      {!!upcoming?.length&&<section aria-label="Buổi tập sắp tới"><h3 className="m-0 bg-muted px-4 py-2 font-display text-base text-muted-foreground uppercase">Buổi tập sắp tới</h3>
        <ul className="m-0 list-none divide-y divide-border p-0">{upcoming.map(o=><li key={o.id}><Link href={'/app/lich/buoi/'+o.id} onClick={close} className="flex gap-3 px-4 py-3 no-underline transition-colors hover:bg-muted">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center bg-primary/15 text-primary-ink dark:text-primary-ink"><CalendarClock size={16} aria-hidden="true"/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-foreground">{o.planName??'Buổi tập'}</span><span className="block text-xs text-muted-foreground">{when(o.startAt)}</span></span></Link></li>)}</ul></section>}
      {data&&!items.length&&!smart.length&&upcoming&&!upcoming.length&&<p className="m-0 px-4 py-6 text-center text-sm text-muted-foreground">Chưa có buổi tập nào sắp tới trong 3 ngày. Thêm lịch ở mục Lịch tập để nhận nhắc.</p>}
      {data&&!items.length&&!!upcoming?.length&&<p className="m-0 px-4 py-3 text-center text-xs text-muted-foreground">Nhắc trước giờ tập sẽ xuất hiện ở đây.</p>}
      {items.length>0&&<ul className="m-0 list-none divide-y divide-border p-0" aria-label="Danh sách thông báo">{items.map(item=>{const seen=isRead(item);return <li key={item.id}>
        <Link href={'/app/lich/buoi/'+item.occurrenceId} onClick={()=>{if(!seen)void mark([item.id]);close();}} className={cn('flex gap-3 px-4 py-3 no-underline transition-colors hover:bg-muted',!seen&&'bg-primary/5')}>
          <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-none',seen?'bg-muted text-muted-foreground':'bg-primary/20 text-primary-ink dark:text-primary-ink')}><CalendarClock size={16} aria-hidden="true"/></span>
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-sm font-bold text-foreground">{!seen&&<span className="mr-1.5 inline-block size-2 rounded-full bg-[#e0183a] align-middle" role="img" aria-label="Chưa đọc"/>}{item.title}</span>
            <span className="block text-xs text-muted-foreground">{item.message}</span>
            <time dateTime={item.createdAt} className="block text-[12px] text-muted-foreground">{date(item.createdAt)}</time>
          </span>
        </Link></li>;})}</ul>}
      {cursor&&<button type="button" disabled={busy} onClick={()=>void loadOlder()} className="w-full cursor-pointer border-t border-border py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">{busy?'Đang tải...':'Xem cũ hơn'}</button>}
    </div>
    <div className="border-t border-border px-4 py-2.5"><Link href="/app/cai-dat/thong-bao" onClick={close} className={link}>Cài đặt nhắc lịch</Link></div>
  </div>;
}

const LEADS=[['15','15 phút'],['30','30 phút'],['60','1 giờ'],['120','2 giờ'],['1440','1 ngày'],['custom','Tùy chỉnh']] as const;
function Toggle({checked,onChange,title,description}:{checked:boolean;onChange:(v:boolean)=>void;title:string;description:string}){
  return <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
    <span><span className="block text-sm font-semibold text-foreground">{title}</span><span className="block text-xs text-muted-foreground">{description}</span></span>
    <span className="relative mt-0.5 inline-flex shrink-0"><input type="checkbox" role="switch" aria-label={title} title={description} className="peer sr-only" checked={checked} onChange={e=>onChange(e.target.checked)}/>
      <span className="h-6 w-11 rounded-full bg-muted transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50"/>
      <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"/></span>
  </label>;
}
function SmartToggles(){
  const [prefs,setPrefs]=useState<Record<SmartKind,boolean>>({missed:true,streak:true,pr:true,weekly:true});
  useEffect(()=>setPrefs(readPrefs()),[]);
  const set=(k:SmartKind,v:boolean)=>{const n={...prefs,[k]:v};setPrefs(n);writePrefs(n);};
  return <section className="rounded-none border border-border bg-card px-4"><h2 className="border-b border-border py-3 text-sm font-bold text-foreground">Gợi ý trên chuông</h2>
    <div className="divide-y divide-border">{(Object.keys(SMART_LABELS) as SmartKind[]).map(k=><Toggle key={k} checked={prefs[k]} onChange={v=>set(k,v)} title={SMART_LABELS[k].title} description={SMART_LABELS[k].description}/>)}</div>
    <p className="pb-3 text-xs text-muted-foreground">Lưu ngay trên trình duyệt này, không cần bấm Lưu.</p></section>;
}
export function PreferencesForm(){
  const [values,setValues]=useState<Preferences>(),[saved,setSaved]=useState<Preferences>(),[etag,setEtag]=useState<string|null>(null),[error,setError]=useState<unknown>(),[pending,setPending]=useState(false),[success,setSuccess]=useState('');
  const alive=useRef(true),controller=useRef<AbortController|undefined>(undefined);
  const dirty=!!values&&!!saved&&JSON.stringify(values)!==JSON.stringify(saved);useUnsaved(dirty);
  const load=useCallback(async()=>{controller.current?.abort();const c=new AbortController();controller.current=c;setPending(true);setError(undefined);setSuccess('');try{
    const result=await workout<Preferences>('notification-preferences',{signal:c.signal});if(!c.signal.aborted&&alive.current){setValues(result.data);setSaved(result.data);setEtag(result.etag);}
  }catch(e){if(!c.signal.aborted&&alive.current)setError(e);}finally{if(!c.signal.aborted&&alive.current)setPending(false);}},[]);
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;controller.current?.abort();};},[load]);
  async function save(){if(pending||!values||!etag)return;setPending(true);setError(undefined);setSuccess('');const c=new AbortController();controller.current=c;
    try{const {version,...body}=values;const result=await workout<Preferences>('notification-preferences',{method:'PUT',match:etag,body,signal:c.signal});if(alive.current&&!c.signal.aborted){setValues(result.data);setSaved(result.data);setEtag(result.etag);setSuccess('Đã lưu tùy chọn nhắc lịch.');toast.success('Đã lưu tùy chọn nhắc lịch.');signalChange();}}
    catch(e){if(alive.current&&!c.signal.aborted)setError(e);}finally{if(alive.current&&!c.signal.aborted)setPending(false);}}
  const [customLead,setCustomLead]=useState(false);
  const preset=!customLead&&values&&LEADS.some(([v])=>Number(v)===values.leadMinutes)?String(values.leadMinutes):'custom';
  return <div className="space-y-4">{!!error&&<ErrorFeedback error={error} retry={!values?()=>void load():undefined}/>}{!values&&!error&&<Loading>Đang tải tùy chọn nhắc lịch...</Loading>}
    {values&&<form aria-label="Tùy chọn nhắc lịch" className="space-y-5" onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={pending} className="m-0 space-y-5 border-0 p-0">
      <section className="rounded-none border border-border bg-card px-4">
        <h2 className="border-b border-border py-3 text-sm font-bold text-foreground">Kênh nhận nhắc buổi tập</h2>
        <div className="divide-y divide-border">
          <Toggle checked={values.reminderInAppEnabled} onChange={v=>setValues({...values,reminderInAppEnabled:v})} title="Trong ứng dụng" description="Hiện ở chuông thông báo."/>
          <Toggle checked={values.reminderEmailEnabled} onChange={v=>setValues({...values,reminderEmailEnabled:v})} title="Qua email" description="Gửi tới email của tài khoản. Email xác minh và đặt lại mật khẩu luôn được gửi."/>
        </div>
      </section>
      <SmartToggles/>
      <section className="space-y-3 rounded-none border border-border bg-card p-4">
        <h2 className="text-sm font-bold text-foreground">Báo trước buổi tập</h2>
        <Segmented<string> label="Thời gian báo trước" value={preset} options={LEADS} onChange={v=>{setCustomLead(v==='custom');if(v!=='custom')setValues({...values,leadMinutes:Number(v)});}}/>
        {preset==='custom'&&<label className="flex items-center gap-2 text-sm"><input aria-label="Số phút báo trước" className={cn(FIELD,'w-28')} required type="number" min="5" max="1440" step="1"
          value={Number.isNaN(values.leadMinutes)?'':values.leadMinutes} onChange={e=>setValues({...values,leadMinutes:e.target.value===''?NaN:Number(e.target.value)})}/><span className="text-muted-foreground">phút (5–1440)</span></label>}
        <p className="text-xs text-muted-foreground">Áp dụng cho các buổi sắp tới. Buổi đã hoàn thành sẽ không bị nhắc.</p>
      </section>
      {success&&<Banner tone="success">{success}</Banner>}
      <div className="flex flex-wrap gap-2"><KitButton type="submit" variant="primary" disabled={!dirty}>{pending?'Đang lưu...':'Lưu tùy chọn'}</KitButton>
        {dirty&&<KitButton type="button" variant="ghost" onClick={()=>saved&&setValues(saved)}>Bỏ thay đổi</KitButton>}</div>
    </fieldset></form>}</div>;
}
