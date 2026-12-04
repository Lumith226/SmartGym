'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, ChevronRight, Loader2, Plus } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { byRunningThenName, MyProgramCard } from './my-program-card';
import { apiJson, programsApi, type WorkoutProgram } from './programs-api';
import { ButtonLink, Notice, PAGE, SectionHeading } from './ui';

type StandalonePlan = { id: string; name: string; exercises: { exerciseId: string }[]; programId?: string };

/** /ke-hoach-tap/cua-toi: the user's programs (active or archived) and plans outside any program. */
export function MyProgramsView({ status, catalogExercises }: { status: 'ACTIVE' | 'ARCHIVED'; catalogExercises: ExerciseCard[] }) {
  const byId = React.useMemo(() => new Map(catalogExercises.map(e => [e.id, e])), [catalogExercises]);
  const [programs, setPrograms] = React.useState<WorkoutProgram[] | null>(null);
  const [plans, setPlans] = React.useState<StandalonePlan[]>([]);
  const [error, setError] = React.useState(false);
  React.useEffect(() => {
    let current = true;
    setPrograms(null); setError(false); setPlans([]);
    void programsApi.list(status).then(res => { if (!current) return; if (res.ok) setPrograms([...(res.data?.items ?? [])].sort(byRunningThenName)); else { setError(true); setPrograms([]); } });
    // Single sessions saved before programs existed, or created from the calendar.
    void apiJson<{ items: StandalonePlan[] }>(`/api/v1/workout-plans?status=${status}&limit=50`)
      .then(res => { if (current) setPlans(res.ok ? (res.data?.items ?? []).filter(p => !p.programId) : []); });
    return () => { current = false; };
  }, [status]);
  const tab = (on: boolean) => cn('inline-flex h-10 items-center border-b-2 px-3 text-sm font-semibold no-underline transition-colors',
    on ? 'border-[#e6ad00] text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground');

  return (
    <div className="w-full pb-20">
      <header className={`${PAGE} space-y-4 pt-6`}>
        <Link href="/ke-hoach-tap" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8a6500] no-underline hover:underline dark:text-[#fcc100]">
          <ArrowLeft size={14} aria-hidden="true" /> Thư viện lộ trình
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Kế hoạch của tôi</h1>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/app/lich"><CalendarDays size={15} aria-hidden="true" /> Lịch tập</ButtonLink>
            <ButtonLink variant="primary" href="/ke-hoach-tap/tu-tao"><Plus size={15} /> Tự tạo kế hoạch</ButtonLink>
          </div>
        </div>
        <nav aria-label="Trạng thái kế hoạch" className="flex gap-2 border-b border-border">
          <Link href="/ke-hoach-tap/cua-toi" aria-current={status === 'ACTIVE' ? 'page' : undefined} className={tab(status === 'ACTIVE')}>Đang dùng</Link>
          <Link href="/ke-hoach-tap/cua-toi?status=ARCHIVED" aria-current={status === 'ARCHIVED' ? 'page' : undefined} className={tab(status === 'ARCHIVED')}>Đã lưu trữ</Link>
        </nav>
      </header>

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
            <div className="grid gap-2 xl:grid-cols-2">
              {programs.map(p => <MyProgramCard key={p.id} program={p} byId={byId} />)}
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
