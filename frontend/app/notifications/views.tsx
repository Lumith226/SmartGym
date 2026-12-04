'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,CalendarClock,Check} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {Button} from '../../components/ui/button';
import {workout,WorkoutError} from '../workout/api';
import {useUnsaved} from '../workout/shared';
import {Button as KitButton,EmptyState,FIELD,Loading,Notice as Banner,Segmented} from '../../components/ui/page-kit';
import {cn} from '../../lib/utils';
type Notice={id:string;kind:'WORKOUT_REMINDER';title:string;message:string;occurrenceId:string;createdAt:string;readAt:string|null};
type InboxPage={items:Notice[];unreadCount:number;nextCursor:string|null};
type Preferences={reminderInAppEnabled:boolean;reminderEmailEnabled:boolean;leadMinutes:number;version:number};
function errorText(error:unknown){
  if(error instanceof WorkoutError){if(error.status===401)return 'Phiên đã hết hiệu lực. Đăng nhập lại rồi thử lại; thay đổi chưa lưu được giữ tại đây.';
    if(error.code==='VERSION_MISMATCH')return 'Cấu hình đã thay đổi ở nơi khác. Thay đổi của bạn vẫn được giữ. Tải cấu hình mới để đối chiếu trước khi lưu lại.';
    if(error.code==='INVALID_CURSOR')return 'Trang thông báo không còn phù hợp với bộ lọc. Hãy quay về trang đầu.';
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
export function NotificationBadge(){
  const {data,error}=useInbox('notifications?limit=1&unreadOnly=true');
  const count = data && !error ? data.unreadCount : undefined;
  return <div className="grid justify-items-start gap-2">
    <Button asChild variant="secondary">
      <Link href="/app/thong-bao" aria-label={count === undefined ? 'Thông báo' : 'Thông báo, '+count+' chưa đọc'}>
        <Bell className="size-4" aria-hidden="true" />
        Thông báo
        {count !== undefined && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{count}</span>}
      </Link>
    </Button>
    {!!error && <p role="status" className="text-xs text-muted-foreground">Chưa tải được số thông báo.</p>}
  </div>;
}
/** Bell in the header with the unread count; hidden for visitors who are not signed in. */
export function NotificationBell(){
  const pathname=usePathname(),[count,setCount]=useState<number|null>(null);
  useEffect(()=>{let stop=false,timer:ReturnType<typeof setInterval>|undefined;const c=new AbortController();
    const load=()=>{if(document.visibilityState!=='visible')return;workout<InboxPage>('notifications?limit=1&unreadOnly=true',{signal:c.signal})
      .then(r=>{if(!stop)setCount(r.data.unreadCount);}).catch(e=>{if(!stop&&e instanceof WorkoutError&&(e.status===401||e.status===403)){setCount(null);clearInterval(timer);}});};
    load();timer=setInterval(load,60000);window.addEventListener('smartgym:notifications-changed',load);
    return()=>{stop=true;c.abort();clearInterval(timer);window.removeEventListener('smartgym:notifications-changed',load);};},[pathname]);
  if(count===null)return null;
  return <Link href="/app/thong-bao" aria-label={count?`Thông báo, ${count} chưa đọc`:'Thông báo'} title="Thông báo"
    className="relative inline-flex h-10 w-10 items-center justify-center rounded-[4px] text-muted-foreground no-underline transition-colors hover:bg-muted hover:text-foreground dark:text-zinc-300 dark:hover:bg-[#1f1f1f] dark:hover:text-white">
    <Bell size={17} aria-hidden="true"/>
    {count>0&&<span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#e0183a] px-1 text-[10px] font-bold leading-none text-white">{count>99?'99+':count}</span>}
  </Link>;
}

export function Inbox({unreadOnly=false,cursor,zone}:{unreadOnly?:boolean;cursor?:string;zone:string}){
  const query=new URLSearchParams({unreadOnly:String(unreadOnly),limit:'10',...(cursor?{cursor}:{})});
  const {data,error,loading,refresh,forget}=useInbox('notifications?'+query),[pending,setPending]=useState<string[]>([]),[readError,setReadError]=useState<unknown>(),[read,setRead]=useState<string[]>([]);
  const mounted=useRef(true),writes=useRef(new Map<string,AbortController>());useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;for(const c of writes.current.values())c.abort();writes.current.clear();};},[]);
  const date=(value:string)=>new Intl.DateTimeFormat('vi-VN',{timeZone:zone,weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
  async function mark(id:string){if(writes.current.has(id))return;const c=new AbortController();writes.current.set(id,c);setPending(p=>[...p,id]);setReadError(undefined);
    try{await workout('notifications/'+id+'/read',{method:'PUT',signal:c.signal});if(mounted.current&&!c.signal.aborted){setRead(r=>[...r,id]);signalChange();}}
    catch(e){if(mounted.current&&!c.signal.aborted){setReadError(e);if(e instanceof WorkoutError&&e.status===401)forget();}}finally{writes.current.delete(id);if(mounted.current)setPending(p=>p.filter(x=>x!==id));}}
  const unread=data?Math.max(0,data.unreadCount-read.filter(id=>data.items.some(i=>i.id===id&&!i.readAt)).length):0;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Lọc hộp thông báo" className="inline-flex gap-1.5">
        {([['all','Tất cả','/app/thong-bao'],['unread','Chưa đọc','/app/thong-bao?unreadOnly=true']] as const).map(([key,text,href])=>{const on=(key==='unread')===unreadOnly;return <Link key={key} href={href} aria-current={on?'page':undefined}
          className={cn('inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-semibold no-underline transition-colors',on?'border-[#fcc100] bg-[#fcc100] text-black':'border-border bg-card text-muted-foreground hover:text-foreground')}>{text}{key==='unread'&&data?` (${unread})`:''}</Link>;})}
      </nav>
      <KitButton variant="ghost" className="h-8 px-3 text-xs" onClick={()=>void refresh()} disabled={loading}>{loading?'Đang tải...':'Làm mới'}</KitButton>
    </div>
    {!!error&&<ErrorFeedback error={error} retry={()=>void refresh()}/>}{!!readError&&<ErrorFeedback error={readError}/>}
    {!data&&!error&&<Loading>Đang tải thông báo...</Loading>}
    {data&&!data.items.length&&<EmptyState title={unreadOnly?'Không còn thông báo chưa đọc':'Chưa có thông báo'} action={<Link href="/app/lich" className="text-sm font-semibold text-[#8a6500] hover:underline dark:text-[#fcc100]">Mở lịch tập</Link>}>
      Nhắc buổi tập sắp diễn ra sẽ xuất hiện ở đây theo thời gian báo trước bạn chọn.</EmptyState>}
    {data&&data.items.length>0&&<ul className="m-0 list-none space-y-2 p-0" aria-label="Danh sách thông báo">{data.items.map(item=>{const isRead=Boolean(item.readAt)||read.includes(item.id);return <li key={item.id}>
      <article aria-labelledby={'notice-'+item.id} className={cn('flex gap-3 rounded-lg border p-4',isRead?'border-border bg-card':'border-[#fcc100]/50 bg-[#fcc100]/5')}>
        <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-md',isRead?'bg-muted text-muted-foreground':'bg-[#fcc100]/20 text-[#8a6500] dark:text-[#fcc100]')}><CalendarClock size={18}/></span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={'notice-'+item.id} className="text-sm font-bold text-foreground">{!isRead&&<span className="mr-1.5 inline-block size-2 rounded-full bg-[#e0183a] align-middle" aria-label="Chưa đọc"/>}{item.title}</h2>
            <time dateTime={item.createdAt} className="text-xs text-muted-foreground">{date(item.createdAt)}</time>
          </div>
          <p className="text-sm text-muted-foreground">{item.message}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
            <Link href={'/app/lich/buoi/'+item.occurrenceId} onClick={()=>{if(!isRead)void mark(item.id);}} className="text-[#8a6500] hover:underline dark:text-[#fcc100]">Xem buổi tập</Link>
            {!isRead&&<button type="button" disabled={pending.includes(item.id)} onClick={()=>void mark(item.id)} aria-label={'Đánh dấu đã đọc: '+item.title}
              className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-50"><Check size={13}/>{pending.includes(item.id)?'Đang đánh dấu...':'Đã đọc'}</button>}
          </div>
        </div>
      </article></li>;})}</ul>}
    {(cursor||data?.nextCursor)&&<nav aria-label="Phân trang thông báo" className="flex gap-4 text-xs font-semibold">
      {cursor&&<Link href={'/app/thong-bao'+(unreadOnly?'?unreadOnly=true':'')} className="text-muted-foreground hover:underline">← Trang đầu</Link>}
      {data?.nextCursor&&<Link href={'/app/thong-bao?'+new URLSearchParams({unreadOnly:String(unreadOnly),cursor:data.nextCursor})} className="hover:underline">Cũ hơn</Link>}</nav>}
    <p className="text-xs text-muted-foreground">Giờ hiển thị theo {zone}. Thông báo giữ nội dung lúc gửi; mở buổi tập để xem giờ mới nhất.</p>
  </div>;
}

const LEADS=[['15','15 phút'],['30','30 phút'],['60','1 giờ'],['120','2 giờ'],['1440','1 ngày'],['custom','Tùy chỉnh']] as const;
function Toggle({checked,onChange,title,description}:{checked:boolean;onChange:(v:boolean)=>void;title:string;description:string}){
  return <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
    <span><span className="block text-sm font-semibold text-foreground">{title}</span><span className="block text-xs text-muted-foreground">{description}</span></span>
    <span className="relative mt-0.5 inline-flex shrink-0"><input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={e=>onChange(e.target.checked)}/>
      <span className="h-6 w-11 rounded-full bg-muted transition-colors peer-checked:bg-[#fcc100] peer-focus-visible:ring-2 peer-focus-visible:ring-[#fcc100]/50"/>
      <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"/></span>
  </label>;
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
    try{const {version,...body}=values;const result=await workout<Preferences>('notification-preferences',{method:'PUT',match:etag,body,signal:c.signal});if(alive.current&&!c.signal.aborted){setValues(result.data);setSaved(result.data);setEtag(result.etag);setSuccess('Đã lưu tùy chọn nhắc lịch.');signalChange();}}
    catch(e){if(alive.current&&!c.signal.aborted)setError(e);}finally{if(alive.current&&!c.signal.aborted)setPending(false);}}
  const [customLead,setCustomLead]=useState(false);
  const preset=!customLead&&values&&LEADS.some(([v])=>Number(v)===values.leadMinutes)?String(values.leadMinutes):'custom';
  return <div className="space-y-4">{!!error&&<ErrorFeedback error={error} retry={!values?()=>void load():undefined}/>}{!values&&!error&&<Loading>Đang tải tùy chọn nhắc lịch...</Loading>}
    {values&&<form aria-label="Tùy chọn nhắc lịch" className="space-y-5" onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={pending} className="m-0 space-y-5 border-0 p-0">
      <section className="rounded-lg border border-border bg-card px-4">
        <h2 className="border-b border-border py-3 text-sm font-bold text-foreground">Kênh nhận nhắc buổi tập</h2>
        <div className="divide-y divide-border">
          <Toggle checked={values.reminderInAppEnabled} onChange={v=>setValues({...values,reminderInAppEnabled:v})} title="Trong ứng dụng" description="Hiện ở chuông thông báo và hộp thông báo."/>
          <Toggle checked={values.reminderEmailEnabled} onChange={v=>setValues({...values,reminderEmailEnabled:v})} title="Qua email" description="Gửi tới email của tài khoản. Email xác minh và đặt lại mật khẩu luôn được gửi."/>
        </div>
      </section>
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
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
