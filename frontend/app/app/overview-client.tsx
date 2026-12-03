'use client';

import * as React from 'react';
import Link from 'next/link';
import { Temporal } from '@js-temporal/polyfill';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Camera,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  MessageSquare,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { type Occurrence, type Page } from '../workout/api';
import { Feedback, useResource } from '../workout/shared';
import { addDays, label, localInstant } from '../workout/time';
import { numberLabel, sourceLabel, type Log, type Summary } from '../progress/types';

type OverviewClientProps = {
  zone: string;
  today: string;
  now: string;
  isAdmin: boolean;
};

function shortWeekday(isoDate: string): string {
  try {
    const date = Temporal.PlainDate.from(isoDate);
    const names = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    return names[date.dayOfWeek - 1] ?? isoDate.slice(5);
  } catch {
    return isoDate.slice(5);
  }
}

function shortDayMonth(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

export function OverviewClient({ zone, today, now, isAdmin }: OverviewClientProps) {
  const weekStart = addDays(today, -6);

  const summaryRes = useResource<Summary>(
    'progress/summary?' + new URLSearchParams({ from: weekStart, to: today, timeZone: zone }),
  );

  let logsQuery = new URLSearchParams({ limit: '5' });
  try {
    logsQuery.set('from', localInstant(addDays(today, -29) + 'T00:00', zone).toString());
    logsQuery.set('to', localInstant(addDays(today, 1) + 'T00:00', zone).toString());
  } catch {
    logsQuery.set('from', 'invalid');
  }
  const logsRes = useResource<Page<Log>>('progress/logs?' + logsQuery);

  const upcomingParams = new URLSearchParams({
    from: now,
    to: Temporal.Instant.from(now).add({ hours: 168 }).toString(),
    limit: '20',
  });
  const upcomingRes = useResource<Page<Occurrence>>('workout-occurrences?' + upcomingParams);
  const plansRes = useResource<Page<{ id: string; name: string }>>('workout-plans?status=ACTIVE&limit=5');

  const [bodyGoal, setBodyGoal] = React.useState<{
    sex: string; age: number; heightCm: number; weightKg: number;
    bmi: number; tdee: number; targetCalories: number; waterMl: number;
    goal: 'cut' | 'maintain' | 'bulk'; recommendedTemplateId: string;
    macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
  } | null>(null);
  const [goalLoaded, setGoalLoaded] = React.useState(false);
  const [goalError, setGoalError] = React.useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = React.useState(false);

  React.useEffect(() => {
    const controller = new AbortController();
    let skipped = false;
    try {
      skipped = window.localStorage.getItem('smartgym_onboarding_skipped') === '1';
      if (skipped || window.localStorage.getItem('smartgym_onboarding_dismissed') === '1') {
        setOnboardingDismissed(true);
      }
    } catch {}
    fetch('/api/v1/progress/metrics/goal', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (controller.signal.aborted) return;
        if (data?.goal && typeof data.goal.bmi === 'number') {
          setBodyGoal(data.goal);
          return;
        }
        if (!isAdmin && !skipped) window.location.replace('/app/bat-dau');
      })
      .catch(() => { if (!controller.signal.aborted) setGoalError(true); })
      .finally(() => { if (!controller.signal.aborted) setGoalLoaded(true); });
    return () => controller.abort();
  }, [isAdmin]);

  const summary = summaryRes.data;
  const logs = logsRes.data?.items ?? [];
  const upcoming = (upcomingRes.data?.items ?? []).filter(d => d.status === 'SCHEDULED');
  const savedPlansCount = plansRes.data?.items?.length ?? 0;

  const step1Done = Boolean(bodyGoal);
  const step2Done = savedPlansCount > 0 || upcoming.length > 0;
  const step3Done = logs.length > 0 || (summary?.workoutCount ?? 0) > 0;
  const completedSteps = [step1Done, step2Done, step3Done].filter(Boolean).length;
  const showOnboarding = goalLoaded && !onboardingDismissed && completedSteps < 3;
  const showGoalError = goalLoaded && goalError && !bodyGoal;

  const goalLabelVi =
    bodyGoal?.goal === 'cut' ? 'Giảm mỡ' : bodyGoal?.goal === 'bulk' ? 'Tăng cơ' : 'Duy trì';
  const aiConsultHref = bodyGoal
    ? '/hoi-dap?' +
      new URLSearchParams({
        prompt: `Hồ sơ cơ thể của tôi: ${bodyGoal.sex === 'male' ? 'Nam' : 'Nữ'}, ${bodyGoal.age} tuổi, ${bodyGoal.heightCm}cm, ${bodyGoal.weightKg}kg (BMI ${bodyGoal.bmi}, TDEE ${bodyGoal.tdee} kcal, mục tiêu ${goalLabelVi} ${bodyGoal.targetCalories} kcal — ${bodyGoal.macros.proteinGrams}g đạm / ${bodyGoal.macros.carbsGrams}g carb / ${bodyGoal.macros.fatGrams}g béo).\nHãy gợi ý thực đơn 1 ngày và lời khuyên tập luyện phù hợp nhất cho tôi.`,
      }).toString()
    : '/hoi-dap';

  const series = summary?.series ?? [];
  const maxWorkouts = Math.max(1, ...series.map(d => d.workoutCount));

  return (
    <div className="space-y-8">
      {showGoalError && (
        <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <p className="text-destructive">Chưa tải được mục tiêu cơ thể. Các dữ liệu khác vẫn có thể sử dụng.</p>
          <button type="button" className="rounded-[4px] border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted" onClick={() => window.location.reload()}>Thử lại</button>
        </section>
      )}
      {/* ─── 0A. COMPACT ONBOARDING PROGRESS BAR ─── */}
      {showOnboarding && (
        <section
          aria-label="Tiến trình bắt đầu nhanh"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#fcc100]/45 bg-card px-4 py-3 sm:px-5"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 rounded bg-[#fcc100]/15 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#9c7200] dark:text-[#fcc100]">
              <Sparkles size={12} /> {completedSteps}/3 bước khởi đầu
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-muted-foreground">
              <span className={step1Done ? 'inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium' : 'inline-flex items-center gap-1 text-foreground font-semibold'}>
                {step1Done && <Check size={12} strokeWidth={3} />} 1. Chỉ số &amp; Mục tiêu
              </span>
              <span>·</span>
              <span className={step2Done ? 'inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium' : !step1Done ? '' : 'text-foreground font-semibold'}>
                {step2Done && <Check size={12} strokeWidth={3} />} 2. Lập lịch tuần
              </span>
              <span>·</span>
              <span className={step3Done ? 'inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium' : step1Done && step2Done ? 'text-foreground font-semibold' : ''}>
                {step3Done && <Check size={12} strokeWidth={3} />} 3. Tập buổi đầu
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={
                !step1Done
                  ? '/cong-cu'
                  : !step2Done
                    ? (bodyGoal ? `/ke-hoach-tap/${encodeURIComponent(bodyGoal.recommendedTemplateId)}` : '/ke-hoach-tap')
                    : '/ke-hoach-tap'
              }
              className="inline-flex h-8 items-center gap-1 rounded-[4px] bg-[#fcc100] px-3 text-xs font-bold text-black no-underline hover:bg-[#ffd429]"
            >
              <span>{!step1Done ? 'Tính chỉ số ngay' : !step2Done ? 'Chọn kế hoạch' : 'Bắt đầu tập'}</span>
              <ArrowRight size={12} />
            </Link>
            <button
              type="button"
              onClick={() => {
                setOnboardingDismissed(true);
                try { window.localStorage.setItem('smartgym_onboarding_dismissed', '1'); } catch {}
              }}
              aria-label="Ẩn thanh tiến trình"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X size={14} />
            </button>
          </div>
        </section>
      )}

      {/* ─── 0B. MỤC TIÊU DINH DƯỠNG & CƠ THỂ ĐÃ LƯU (TỪ CÔNG CỤ) ─── */}
      {bodyGoal && (
        <section
          aria-label="Mục tiêu cơ thể và dinh dưỡng hôm nay"
          className="rounded-[4px] border border-border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                  MỤC TIÊU: {goalLabelVi.toUpperCase()}
                </span>
                <p className="mt-0.5 text-base font-bold text-foreground">
                  {numberLabel(bodyGoal.targetCalories)} kcal / ngày{' '}
                  <span className="font-mono text-xs font-normal text-muted-foreground">
                    (TDEE {numberLabel(bodyGoal.tdee)})
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-foreground">
                <span>Đạm: <strong>{bodyGoal.macros.proteinGrams}g</strong></span>
                <span>Carb: <strong>{bodyGoal.macros.carbsGrams}g</strong></span>
                <span>Béo: <strong>{bodyGoal.macros.fatGrams}g</strong></span>
                <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                  <Droplets size={13} /> <strong>{bodyGoal.waterMl}ml</strong>
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={aiConsultHref}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#fcc100] px-3 text-xs font-bold text-black no-underline hover:bg-[#ffd429]"
              >
                <MessageSquare size={12} />
                <span>Hỏi AI thực đơn</span>
              </Link>
              <Link
                href="/cong-cu"
                className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-border px-3 text-xs font-semibold text-foreground no-underline hover:bg-muted"
              >
                <span>Cập nhật chỉ số</span>
              </Link>
            </div>
          </div>
        </section>
      )}
      {/* ─── 1. BOOSTCAMP 4-CELL HAIRLINE KPI GRID ─── */}
      <section aria-label="Chỉ số 7 ngày qua" className="space-y-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Chỉ số 7 ngày qua ({shortDayMonth(weekStart)} – {shortDayMonth(today)})
        </h2>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[4px] border border-border bg-border lg:grid-cols-4">
          <div className="bg-card px-5 py-4">
            <div className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Buổi tập (7 ngày)</span>
              <Activity size={14} className="text-[#fcc100]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
              {summary ? numberLabel(summary.workoutCount) : '—'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Hoàn thành trong tuần</p>
          </div>

          <div className="bg-card px-5 py-4">
            <div className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Tổng số Rep</span>
              <Flame size={14} className="text-[#f97316]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
              {summary ? numberLabel(summary.totalRepetitions) : '—'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Tích lũy trong tuần</p>
          </div>

          <div className="bg-card px-5 py-4">
            <div className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Khối lượng (rep × kg)</span>
              <Dumbbell size={14} className="text-[#fcc100]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
              {summary ? numberLabel(summary.totalVolumeKg) : '—'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Tổng tải trọng ghi nhận</p>
          </div>

          <div className="bg-card px-5 py-4">
            <div className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Lịch 7 ngày tới</span>
              <CalendarDays size={14} className="text-[#fcc100]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
              {upcomingRes.data ? numberLabel(upcoming.length) : '—'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {upcoming.length > 0 ? 'Buổi tập đã lên lịch' : 'Chưa có buổi sắp tới'}
            </p>
          </div>
        </div>
      </section>

      {/* ─── 2. MAIN ASYMMETRIC WORKSPACE (7/5 SPLIT) ─── */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Weekly Activity Chart + Recent Workouts */}
        <div className="space-y-6 lg:col-span-7">
          {/* Weekly Activity Bar Chart */}
          <section aria-label="Nhịp tập 7 ngày gần đây" className="rounded-[10px] border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Nhịp tập 7 ngày gần đây</h2>
                <p className="text-xs text-muted-foreground">
                  Số buổi tập hoàn thành mỗi ngày
                </p>
              </div>
              <Link
                href="/app/tien-do"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
              >
                <span>Chi tiết tiến độ</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            {summaryRes.error ? (
              <div className="mt-4">
                <Feedback error={summaryRes.error} retry={summaryRes.retry} />
              </div>
            ) : !summary ? (
              <div className="mt-6 grid h-36 grid-cols-7 items-end gap-3">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                ))}
              </div>
            ) : (
              <div className="mt-6 grid h-36 grid-cols-7 items-end gap-2 sm:gap-3">
                {series.map(day => {
                  const pct = day.workoutCount > 0 ? Math.max(18, Math.round((day.workoutCount / maxWorkouts) * 100)) : 8;
                  const isToday = day.date === today;
                  return (
                    <div key={day.date} className="flex h-full flex-col items-center justify-end gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {day.workoutCount > 0 ? day.workoutCount : ''}
                      </span>
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          title={`${day.date}: ${day.workoutCount} buổi, ${day.repetitions} rep`}
                          style={{ height: `${pct}%` }}
                          className={
                            day.workoutCount > 0
                              ? 'w-full max-w-[36px] rounded-t bg-[#f97316] transition-all'
                              : 'w-full max-w-[36px] rounded-t bg-muted'
                          }
                        />
                      </div>
                      <span
                        className={
                          isToday
                            ? 'font-mono text-[11px] font-bold text-primary'
                            : 'font-mono text-[11px] text-muted-foreground'
                        }
                      >
                        {shortWeekday(day.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Workout Logs */}
          <section aria-label="Nhật ký tập gần đây" className="rounded-[10px] border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Nhật ký tập gần đây</h2>
                <p className="text-xs text-muted-foreground">Các buổi tập ghi nhận trong 30 ngày qua</p>
              </div>
              <Link
                href="/app/nhat-ky"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
              >
                <span>Tất cả nhật ký</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            {logsRes.error ? (
              <div className="mt-4">
                <Feedback error={logsRes.error} retry={logsRes.retry} />
              </div>
            ) : !logsRes.data ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-14 animate-pulse rounded bg-muted" />
                <div className="h-14 animate-pulse rounded bg-muted" />
              </div>
            ) : logs.length === 0 ? (
              <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-lg border border-dashed border-border bg-muted/30 p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-foreground">Chưa có buổi tập nào được ghi lại</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Tập với AI Pose hoặc tự ghi nhanh để bắt đầu theo dõi tiến độ tuần.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link
                    href="/app/tap-ai"
                    className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#fcc100] px-3.5 text-xs font-semibold text-black no-underline hover:bg-[#ffd429]"
                  >
                    <Camera size={14} aria-hidden="true" />
                    <span>Tập AI Pose</span>
                  </Link>
                  <Link
                    href="/app/nhat-ky/moi"
                    className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground no-underline hover:border-foreground"
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Ghi buổi tập</span>
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {logs.map(log => {
                  const exercises = [...new Set(log.sets.map(s => s.exerciseNameVi))];
                  return (
                    <li key={log.id} className="py-3 first:pt-0 last:pb-0">
                      <Link
                        href={'/app/nhat-ky/' + log.id}
                        className="group flex items-center justify-between gap-4 no-underline"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground group-hover:text-primary">
                              {label(log.performedAt, zone)}
                            </span>
                            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                              {sourceLabel[log.source]}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {exercises.length > 0 ? exercises.join(' · ') : `${log.sets.length} set`}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {log.sets.length} set →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Upcoming Sessions + Compact Quick Actions */}
        <div className="space-y-6 lg:col-span-5">
          {/* Upcoming Sessions */}
          <section aria-label="Lịch tập sắp tới" className="rounded-[10px] border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Lịch tập sắp tới</h2>
                <p className="text-xs text-muted-foreground">Trong 7 ngày tiếp theo</p>
              </div>
              <Link
                href="/app/lich"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
              >
                <span>Mở lịch</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            {upcomingRes.error ? (
              <div className="mt-4">
                <Feedback error={upcomingRes.error} retry={upcomingRes.retry} />
              </div>
            ) : !upcomingRes.data ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-12 animate-pulse rounded bg-muted" />
                <div className="h-12 animate-pulse rounded bg-muted" />
              </div>
            ) : upcoming.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-border bg-muted/30 p-5">
                <p className="text-sm font-medium text-foreground">Chưa có buổi tập nào được lên lịch</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Chọn giáo án 7 ngày hoặc tạo lịch tập cá nhân để duy trì nhịp độ.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href="/ke-hoach-tap"
                    className="inline-flex h-8 items-center gap-1 rounded-[4px] bg-[#fcc100] px-3.5 text-xs font-bold text-black no-underline hover:bg-[#ffd429]"
                  >
                    <span>Chọn kế hoạch tập</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {upcoming.slice(0, 6).map(item => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={'/app/lich/buoi/' + item.id}
                      className="group flex items-center justify-between gap-3 no-underline"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary">
                          {label(item.startAt, zone)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.plannedExercises.length} bài tập theo kế hoạch
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-primary">Xem →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
