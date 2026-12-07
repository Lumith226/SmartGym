'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronRight, Loader2, Trash2 } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { byRunningThenName, MyProgramCard } from './my-program-card';
import { PlannerHeader } from './planner-header';
import { apiJson, programsApi, type WorkoutProgram } from './programs-api';
import { confirmDialog } from '../ui/confirm-dialog';
import { Button, ButtonLink, Notice, PAGE, SectionHeading } from './ui';

type StandalonePlan = { id: string; name: string; exercises: { exerciseId: string }[]; programId?: string };

/** /ke-hoach-tap/cua-toi: the user's programs (active or archived) and plans outside any program. */
export function MyProgramsView({ status, catalogExercises }: { status: 'ACTIVE' | 'ARCHIVED'; catalogExercises: ExerciseCard[] }) {
  const byId = React.useMemo(() => new Map(catalogExercises.map(e => [e.id, e])), [catalogExercises]);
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
    if (gone.size < list.length) setNotice(`Đã xóa ${gone.size}/${list.length} kế hoạch. Tải lại trang rồi thử xóa phần còn lại.`);
  }
  const toggle = (id: string) => setPicked(cur => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const pill = (on: boolean) => cn(
    'inline-flex h-7 items-center rounded-[4px] px-2.5 text-xs font-semibold no-underline transition-colors',
    on ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
  );

  return (
    <div className="w-full pb-20">
      <PlannerHeader
        active="mine"
        extraActions={<ButtonLink href="/app/lich"><CalendarDays size={15} aria-hidden="true" /> Lịch tập</ButtonLink>}
        rightSlot={
          <div role="group" aria-label="Trạng thái kế hoạch" className="inline-flex items-center gap-0.5 rounded-md border border-border bg-card p-0.5">
            <Link href="/ke-hoach-tap/cua-toi" aria-current={status === 'ACTIVE' ? 'page' : undefined} className={pill(status === 'ACTIVE')}>Đang dùng</Link>
            <Link href="/ke-hoach-tap/cua-toi?status=ARCHIVED" aria-current={status === 'ARCHIVED' ? 'page' : undefined} className={pill(status === 'ARCHIVED')}>Đã lưu trữ</Link>
          </div>
        }
      />

      <div className={`${PAGE} space-y-7 pt-5`}>
        {programs === null ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Đang tải...</p>
        ) : error ? (
          <Notice tone="error">Chưa tải được danh sách kế hoạch. Thử lại sau ít phút.</Notice>
        ) : programs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-card px-4 py-7 text-center">
            <p className="text-sm text-muted-foreground">{status === 'ACTIVE' ? 'Bạn chưa có kế hoạch nào.' : 'Chưa có kế hoạch nào được lưu trữ.'}</p>
            {status === 'ACTIVE' && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <ButtonLink href="/ke-hoach-tap">Chọn lộ trình mẫu</ButtonLink>
              </div>
            )}
          </div>
        ) : (
          <section aria-label="Kế hoạch theo tuần" className="space-y-4">
            <SectionHeading title={status === 'ACTIVE' ? 'Kế hoạch theo tuần' : 'Kế hoạch đã lưu trữ'} count={programs.length} />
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
            <div className="grid gap-2.5 lg:grid-cols-2">
              {programs.map(p => selecting ? (
                <label key={p.id} className="relative block cursor-pointer">
                  <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Chọn ${p.name}`}
                    className="absolute right-3 top-3 z-10 h-5 w-5 accent-[#fcc100]" />
                  <div className={cn('pointer-events-none rounded-[10px]', picked.has(p.id) && 'ring-2 ring-[#fcc100]')}><MyProgramCard program={p} byId={byId} /></div>
                </label>
              ) : <MyProgramCard key={p.id} program={p} byId={byId} />)}
            </div>
          </section>
        )}

        {plans.length > 0 && (
          <section aria-label="Buổi tập lẻ" className="space-y-4">
            <SectionHeading title="Buổi tập lẻ" count={plans.length} description="Buổi tập không thuộc kế hoạch tuần nào, ví dụ buổi tạo từ Lịch tập." />
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {plans.map(p => (
                <li key={p.id}>
                  <Link href={`/app/chuong-trinh/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm no-underline hover:bg-muted/40">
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
