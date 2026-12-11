'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronRight, Loader2, Plus, Trash2 } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { byRunningThenName, MyProgramCard } from './my-program-card';
import { apiJson, programsApi, type WorkoutProgram } from './programs-api';
import { confirmDialog } from '../ui/confirm-dialog';
import { toast } from '../../lib/toast';
import { Button, ButtonLink, Notice, SectionHeading } from '../ui/page-kit';

type StandalonePlan = { id: string; name: string; exercises: { exerciseId: string }[]; programId?: string };

/** /ke-hoach-tap/cua-toi: the user's programs (active or archived) and plans outside any program. */
export function MyProgramsView({ status }: { status: 'ACTIVE' | 'ARCHIVED'; catalogExercises?: ExerciseCard[] }) {
  const [programs, setPrograms] = React.useState<WorkoutProgram[] | null>(null);
  const [plans, setPlans] = React.useState<StandalonePlan[]>([]);
  const [error, setError] = React.useState(false);
  const [selecting, setSelecting] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [deleting, setDeleting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  React.useEffect(() => {
    let current = true;
    setPrograms(null); setError(false); setPlans([]);
    void programsApi.list(status).then(res => { if (!current) return; if (res.ok) setPrograms([...(res.data?.items ?? [])].filter(p => status === 'ACTIVE' || !p.sourceTemplateId).sort(byRunningThenName)); else { setError(true); setPrograms([]); } });
    // Single sessions saved before programs existed, or created from the calendar.
    void apiJson<{ items: StandalonePlan[] }>(`/api/v1/workout-plans?status=${status}&limit=50`)
      .then(res => { if (current) setPlans(res.ok ? (res.data?.items ?? []).filter(p => !p.programId) : []); });
    return () => { current = false; };
  }, [status]);
  async function remove(list: WorkoutProgram[]) {
    if (!list.length || deleting) return;
    const ok = await confirmDialog({
      title: list.length === 1 ? `Xóa “${list[0].name}”?` : `Xóa ${list.length} kế hoạch đã lưu trữ?`,
      description: 'Kế hoạch sẽ biến mất khỏi danh sách và không khôi phục lại được. Kết quả các buổi đã tập vẫn được giữ.',
      confirmLabel: 'Xóa', cancelLabel: 'Hủy', variant: 'destructive',
    });
    if (!ok) return;
    setDeleting(true); setNotice(null);
    const gone = new Set<string>();
    for (const p of list) { if ((await programsApi.archive(p)).ok) gone.add(p.id); }
    setPrograms(cur => (cur ?? []).filter(p => !gone.has(p.id)));
    setPicked(new Set()); setSelecting(false); setDeleting(false);
    if (gone.size === list.length) toast.success(`Đã xóa ${gone.size} kế hoạch.`);
    if (gone.size < list.length) setNotice(`Đã xóa ${gone.size}/${list.length} kế hoạch. Tải lại trang rồi thử xóa phần còn lại.`);
  }
  const toggle = (id: string) => setPicked(cur => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const tab = (on: boolean) => cn('block py-2 text-sm no-underline', on ? 'font-bold text-primary-ink' : 'text-foreground hover:text-primary-ink');
  const running = status === 'ACTIVE' ? programs?.find(p => p.schedule) : undefined;

  return (
    <div className="grid w-full content-start items-start gap-3 p-3 lg:grid-cols-[17rem_1fr]">
      <aside className="bg-muted p-4">
        <nav aria-label="Đường dẫn" className="text-xs text-muted-foreground"><Link href="/ke-hoach-tap" className="text-muted-foreground no-underline hover:text-foreground">Kế hoạch mẫu</Link> <span aria-hidden="true">›</span></nav>
        <h1 className="text-2xl font-bold text-foreground">Kế hoạch của tôi</h1>
        <p className="text-sm text-muted-foreground"><b className="text-lg text-foreground tabular-nums">{programs?.length ?? 0}</b> kế hoạch</p>
        <div role="group" aria-label="Trạng thái kế hoạch" className="mt-3 divide-y divide-border border-y border-border">
          <Link href="/ke-hoach-tap/cua-toi" aria-current={status === 'ACTIVE' ? 'page' : undefined} className={tab(status === 'ACTIVE')}>Đang dùng</Link>
          <Link href="/ke-hoach-tap/cua-toi?status=ARCHIVED" aria-current={status === 'ARCHIVED' ? 'page' : undefined} className={tab(status === 'ARCHIVED')}>Đã lưu trữ</Link>
        </div>
        <div className="mt-3 grid gap-2">
          <ButtonLink variant="primary" href="/ke-hoach-tap/tu-tao"><Plus size={15} aria-hidden="true" /> Tự tạo kế hoạch</ButtonLink>
          <ButtonLink href="/app/lich"><CalendarDays size={15} aria-hidden="true" /> Lịch tập</ButtonLink>
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        {running && (
          <section aria-label="Kế hoạch đang tập" className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-primary bg-muted p-4">
            <div className="min-w-0">
              <p className="text-xs font-bold text-primary-ink uppercase">Đang tập</p>
              <h2 className="truncate text-2xl font-bold text-foreground">{running.name}</h2>
              <p className="text-sm text-muted-foreground">{running.durationWeeks} tuần · {running.days.length} buổi/tuần</p>
            </div>
            <ButtonLink href={`/ke-hoach-tap/cua-toi/${encodeURIComponent(running.id)}`}>Mở kế hoạch</ButtonLink>
          </section>
        )}
        {programs === null ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Đang tải...</p>
        ) : error ? (
          <Notice tone="error">Chưa tải được danh sách kế hoạch. Thử lại sau ít phút.</Notice>
        ) : programs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-card px-4 py-7 text-center">
            <p className="text-sm text-muted-foreground">{status === 'ACTIVE' ? 'Bạn chưa có kế hoạch nào.' : 'Chưa có kế hoạch nào được lưu trữ.'}</p>
            {status === 'ACTIVE' && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <ButtonLink href="/ke-hoach-tap">Chọn kế hoạch mẫu</ButtonLink>
              </div>
            )}
          </div>
        ) : (
          <section aria-label="Kế hoạch theo tuần" className="space-y-4">
            {status === 'ARCHIVED' && <SectionHeading title="Kế hoạch đã lưu trữ" count={programs.length} />}
            {status === 'ARCHIVED' && (
              <div className="flex flex-wrap items-center gap-2">
                {selecting ? <>
                  <Button className="h-9 text-xs" onClick={() => setPicked(picked.size === programs.length ? new Set() : new Set(programs.map(p => p.id)))}>
                    {picked.size === programs.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </Button>
                  <Button variant="primary" className="h-9 text-xs" disabled={!picked.size || deleting} onClick={() => void remove(programs.filter(p => picked.has(p.id)))}>
                    {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Xóa đã chọn ({picked.size})
                  </Button>
                  <Button variant="ghost" className="h-9 text-xs" disabled={deleting} onClick={() => { setSelecting(false); setPicked(new Set()); }}>Hủy</Button>
                </> : <>
                  <Button className="h-9 text-xs" onClick={() => setSelecting(true)}>Chọn để xóa</Button>
                  <Button variant="ghost" className="h-9 text-xs" disabled={deleting} onClick={() => void remove(programs)}><Trash2 size={14} /> Xóa tất cả</Button>
                </>}
              </div>
            )}
            {notice && <Notice tone="error" className="text-xs">{notice}</Notice>}
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
              {programs.map(p => selecting ? (
                <label key={p.id} className="relative block cursor-pointer">
                  <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Chọn ${p.name}`}
                    className="absolute right-3 top-3 z-10 h-5 w-5 accent-primary" />
                  <div className={cn('pointer-events-none', picked.has(p.id) && 'ring-2 ring-primary')}><MyProgramCard program={p} /></div>
                </label>
              ) : <MyProgramCard key={p.id} program={p} />)}
            </div>
          </section>
        )}

        {plans.length > 0 && (
          <section aria-label="Buổi tập lẻ" className="space-y-4">
            <SectionHeading title="Buổi tập lẻ" count={plans.length} description="Buổi tập không thuộc kế hoạch tuần nào, ví dụ buổi tạo từ Lịch tập." />
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {plans.map(p => (
                <li key={p.id}>
                  <Link href={`/ke-hoach-tap/buoi/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm no-underline hover:bg-muted/40">
                    <span className="truncate font-semibold text-foreground">{p.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-2 tabular-nums text-xs text-muted-foreground">{p.exercises.length} bài <ChevronRight size={14} aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
