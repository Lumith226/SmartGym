'use client';

import Link from 'next/link';
import { CalendarDays, Camera, Check, Compass, Dumbbell } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import type { ExerciseHistoryStats } from '../active-workout-session';
import { PoseBadge } from '../pose-badge';
import { planName } from './poster';
import { averageMinutes, estimateMinutes, formatPrescription, imageOf, isRest, type PlannerDay, type ProgramTemplateDto } from './schedule-utils';

export interface ProgramInfo { title: string; focus?: string; subtitle?: ReactNode; level?: string; equipmentSummary?: string | null }

/** Read-only page of a program (Catalog template or the user's own): poster, description, week index, the chosen day. */
export function TemplateView({ muscleLabels = {}, template, back = { href: '/ke-hoach-tap', label: 'Kế hoạch mẫu' }, days, weeks, todayDayIndex, completedDays, byId, poseLinks, historyMap, running, schedule, progress, actions, children }: {
  muscleLabels?: Record<string, string>;
  template: ProgramInfo;
  back?: { href: string; label: string };
  days: PlannerDay[];
  weeks: number;
  todayDayIndex: number;
  completedDays: Set<number>;
  byId: Map<string, ExerciseCard>;
  poseLinks: Record<string, string>;
  historyMap: Record<string, ExerciseHistoryStats>;
  running: boolean;
  schedule?: ReactNode;
  progress?: { done: number; total: number };
  actions: ReactNode;
  /** Notices from the page. */
  children?: ReactNode;
}) {
  const training = days.filter(d => !isRest(d));
  const supported = new Set(training.flatMap(d => d.exercises).filter(e => Object.hasOwn(poseLinks, e.exerciseId)).map(e => e.exerciseId)).size;
  const minutes = averageMinutes(days);
  const equipment = template.equipmentSummary;
  const home = /không cần|bodyweight|tại nhà/i.test(equipment ?? '');
  // Share of the week's sets by primary muscle.
  const sets = new Map<string, number>();
  for (const item of training.flatMap(d => d.exercises)) for (const m of byId.get(item.exerciseId)?.primaryMuscleIds ?? []) sets.set(m, (sets.get(m) ?? 0) + item.sets);
  const total = [...sets.values()].reduce((a, b) => a + b, 0);
  const muscles = [...sets].sort((a, b) => b[1] - a[1]).slice(0, 5);
  // Today if it trains, otherwise the next training day; the visitor's pick wins.
  const [picked, setPicked] = useState<number | null>(null);
  const start = Math.max(todayDayIndex, 0);
  const upcoming = [...days.slice(start), ...days].find(d => !isRest(d));
  const day = days.find(d => d.dayIndex === picked) ?? upcoming ?? days[0];
  const HEADING = 'mt-10 mb-4 text-center text-xl font-normal text-muted-foreground';
  const ROW = 'flex items-center justify-center gap-2 border-t border-border py-4 font-display text-lg text-foreground uppercase no-underline hover:text-primary-ink';

  return (
    <div className="w-full p-2.5 pb-16">
      <nav aria-label="Đường dẫn" className="mb-2 text-xs text-muted-foreground">
        <Link href={back.href} className="text-muted-foreground no-underline hover:text-foreground">{back.label}</Link> <span aria-hidden="true">›</span> {template.title}
      </nav>
      <header className="bg-muted px-3 pt-10 pb-3 text-center sm:pt-14">
        <h1 aria-label={template.title} className="text-5xl leading-[1.2] font-bold text-balance sm:text-8xl">{planName(template.title)}</h1>
        {running && <p className="font-display text-lg text-primary-ink uppercase">Đang sử dụng</p>}
        <dl className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ['Trình độ', template.level || '—'],
            ['Buổi mỗi tuần', training.length],
            ['Dụng cụ', equipment ? (home ? 'Không cần' : 'Cần') : '—'],
            ['Thời lượng', `${weeks} tuần`],
            ['Mục tiêu', template.focus || 'Tự chọn'],
            ['Mỗi buổi', minutes ? `${minutes} phút` : '—'],
          ] as [string, ReactNode][]).map(([label, value]) => (
            <div key={label} className="flex flex-col justify-center border border-border px-2 py-3">
              <dt className="font-display text-sm text-muted-foreground uppercase">{label}</dt>
              <dd className="font-display text-2xl leading-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      {children && <div className="px-3 pt-3">{children}</div>}
      <table className="w-full table-fixed border-collapse text-center">
        <thead><tr className="border-b border-border text-sm font-bold uppercase"><th scope="col" className="w-1/3 py-3 sm:w-1/5">Ngày</th><th scope="col" className="border-l border-border py-3">Buổi tập</th></tr></thead>
        <tbody aria-label="Chọn ngày trong tuần">
          {days.map(d => (
            <tr key={d.shortLabel} className={cn('even:bg-muted/60', d.dayIndex === day.dayIndex && 'shadow-[inset_4px_0_0_#e62d2d]')}>
              <th scope="row" className={cn('py-3 font-normal', d.dayIndex === todayDayIndex && 'text-primary-ink')}>{d.fullLabel}</th>
              <td className="border-l border-border">
                <button type="button" aria-pressed={d.dayIndex === day.dayIndex} onClick={() => setPicked(d.dayIndex)}
                  className={cn('flex w-full cursor-pointer items-center justify-center gap-2 px-2 py-3 hover:text-primary-ink', isRest(d) ? 'text-muted-foreground' : 'font-bold')}>
                  {isRest(d) ? 'Ngày nghỉ' : d.title}
                  {completedDays.has(d.dayIndex) && <><Check size={15} aria-hidden="true" /><span className="sr-only">Đã tập</span></>}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap justify-center gap-2 bg-muted px-3 py-4">{actions}</div>
      <div className="w-full">
        <div className="mt-8 leading-relaxed">
          <h2 className="border-b border-border pb-2 text-xl">Tổng quan</h2>
          {template.subtitle && <p className="mt-3">{template.subtitle}</p>}
          {equipment && <p className="mt-2"><b>Dụng cụ:</b> {equipment}</p>}
          {schedule && <p className="mt-2"><b>Lịch:</b> {schedule}</p>}
          <p className="mt-2"><b>Tuần:</b> {progress && progress.total > 0 ? `${progress.done}/${progress.total} buổi đã tập` : `${training.length} buổi tập, ${7 - training.length} ngày nghỉ`}</p>
        </div>
        <h2 className={HEADING}>Bài tập {day.fullLabel} · bấm vào bảng để đổi ngày</h2>
        {supported > 0 && (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Camera size={16} aria-hidden="true" /> <span><strong className="text-foreground">{supported} bài</strong> trong kế hoạch tập được cùng Phòng tập AI.</span>
          </p>
        )}

        <section aria-live="polite" className="mt-4 overflow-hidden rounded-md border border-border bg-card">
          {isRest(day) ? <p className="p-8 text-center text-sm text-muted-foreground">{day.fullLabel} là ngày nghỉ, không có bài tập.</p> : (
            <>
              <header className="bg-muted/60 px-4 py-3">
                <h3 className="font-bold text-foreground">{day.title}</h3>
                <p className="text-xs text-muted-foreground">{day.fullLabel} · {day.exercises.length} bài · khoảng {estimateMinutes(day.exercises)} phút</p>
              </header>
              <ol>
                {day.exercises.map((item, index) => {
                  const image = imageOf(byId.get(item.exerciseId));
                  const last = historyMap[item.exerciseId];
                  return (
                    <li key={item.id} className="border-t border-border">
                      <Link href={'/bai-tap/' + item.slug} className="flex items-center gap-3 px-4 py-2.5 text-foreground no-underline hover:bg-muted/40">
                        <span className="w-4 text-sm font-bold text-primary-ink">{index + 1}</span>
                        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded bg-white dark:bg-neutral-200">
                          {image ? <img src={image} alt="" loading="lazy" className="size-full object-contain dark:brightness-90" /> : <Dumbbell size={22} className="text-neutral-500" aria-hidden="true" />}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                          <span className="text-sm font-semibold">{item.nameVi}</span>
                          {last && <span className="text-xs text-muted-foreground">Buổi trước: {last.lastDurationSeconds ? `${last.lastDurationSeconds}s` : `${last.lastWeightKg ?? 0}kg × ${last.lastReps ?? 0}`}</span>}
                          {Object.hasOwn(poseLinks, item.exerciseId) && <PoseBadge />}
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-bold tabular-nums">{formatPrescription(item)}</span>
                          <span className="block text-xs text-muted-foreground">nghỉ {item.restSeconds}s</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
        {muscles.length > 0 && (
          <>
            <h2 className={HEADING}>Nhóm cơ chính</h2>
            <ul>
              {muscles.map(([id, count]) => (
                <li key={id} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 py-1.5 text-sm text-foreground">
                  <span>{muscleLabels[id] ?? id}</span>
                  <span className="h-1 bg-muted"><span className="block h-full bg-primary" style={{ width: `${(count / muscles[0][1]) * 100}%` }} /></span>
                  <strong className="text-right tabular-nums">{Math.round((count / total) * 100)}%</strong>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="mt-10 border-b border-border">
          <Link href="/app/lich" className={ROW}><CalendarDays size={18} aria-hidden="true" /> Lịch tập của tôi</Link>
          <Link href="/ke-hoach-tap" className={ROW}><Compass size={18} aria-hidden="true" /> Kế hoạch khác</Link>
        </div>
      </div>
    </div>
  );
}
