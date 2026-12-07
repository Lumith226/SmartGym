'use client';

import * as React from 'react';
import Link from 'next/link';
import { PoseBadge } from '../../components/pose-badge';
import { Temporal } from '@js-temporal/polyfill';
import { Camera, Check, Droplets, MessageSquare, Play, Plus, X } from 'lucide-react';
import { type Occurrence, type Page, workout } from '../workout/api';
import { Feedback, useResource } from '../workout/shared';
import { addDays, localInstant } from '../workout/time';
import { splitPlanName } from '../workout/calendar';
import { numberLabel, sourceLabel, type Log, type Summary } from '../progress/types';

type OverviewClientProps = {
  zone: string;
  today: string;
  now: string;
  isAdmin: boolean;
  poseLinks: Record<string, string>;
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

function fullWeekday(isoDate: string): string {
  try {
    return ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][Temporal.PlainDate.from(isoDate).dayOfWeek - 1];
  } catch {
    return isoDate;
  }
}

function shortDayMonth(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

/** The next sessions from today on, however far ahead. The API serves 35 days a page set, and canceled ones fill pages too. */
function useUpcoming(from: string) {
  const [data, setData] = React.useState<Page<Occurrence>>();
  const [error, setError] = React.useState<unknown>();
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    const c = new AbortController();
    setData(undefined);
    setError(undefined);
    (async () => {
      const items: Occurrence[] = [];
      let start = Temporal.Instant.from(from);
      for (let window = 0; window < 6 && items.length < 5; window++) {
        const end = start.add({ hours: 35 * 24 });
        let cursor: string | null | undefined;
        do {
          const query = new URLSearchParams({ from: start.toString(), to: end.toString(), limit: '100', ...(cursor ? { cursor } : {}) });
          const page: { items: Occurrence[]; nextCursor?: string | null } = (await workout<{ items: Occurrence[]; nextCursor?: string | null }>('workout-occurrences?' + query, { signal: c.signal })).data;
          items.push(...page.items.filter(o => o.status === 'SCHEDULED' && !['COMPLETED', 'PARTIALLY_COMPLETED', 'SKIPPED'].includes(o.session?.status ?? '')));
          cursor = page.nextCursor;
        } while (cursor && items.length < 20);
        start = end;
      }
      if (!c.signal.aborted) setData({ items } as Page<Occurrence>);
    })().catch(e => { if (!c.signal.aborted) setError(e); });
    return () => c.abort();
  }, [from, attempt]);
  return { data, error, retry: () => setAttempt(x => x + 1) };
}

export function OverviewClient({ zone, today, now, isAdmin, poseLinks }: OverviewClientProps) {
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

  const upcomingRes = useUpcoming(localInstant(today + 'T00:00', zone).toString());
  const plansRes = useResource<Page<{ id: string; name: string }>>('workout-plans?status=ACTIVE&limit=5');

  const [bodyGoal, setBodyGoal] = React.useState<{
    sex: string; age: number; heightCm: number; weightKg: number;
    bmi: number; tdee: number; targetCalories: number; waterMl: number;
    goal: 'cut' | 'maintain' | 'bulk'; recommendedTemplateId: string; advisory?: 'MINOR' | 'UNDERWEIGHT' | null;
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
  const upcoming = upcomingRes.data?.items ?? [];
  const savedPlansCount = plansRes.data?.items?.length ?? 0;
  const next = upcoming[0];
  const nextName = splitPlanName(next?.planName);
  const nextMinutes = next ? Math.round((Date.parse(next.endAt) - Date.parse(next.startAt)) / 60000) : 0;

  const step1Done = Boolean(bodyGoal);
  const step2Done = savedPlansCount > 0 || upcoming.length > 0;
  const step3Done = logs.length > 0 || (summary?.workoutCount ?? 0) > 0;
  const completedSteps = [step1Done, step2Done, step3Done].filter(Boolean).length;
  const showOnboarding = goalLoaded && !onboardingDismissed && completedSteps < 3;
  const showGoalError = goalLoaded && goalError && !bodyGoal;

  const goalLabelVi =
    bodyGoal?.goal === 'cut' ? 'Giảm mỡ' : bodyGoal?.goal === 'bulk' ? 'Tăng cơ' : 'Duy trì';

  const series = summary?.series ?? [];

  const [clock, setClock] = React.useState<number | null>(null);
  React.useEffect(() => {
    setClock(Date.now());
    const t = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const localDate = (instant: string) => {
    try { return Temporal.Instant.from(instant).toZonedDateTimeISO(zone).toPlainDate().toString(); } catch { return ''; }
  };
  const localTime = (instant: string) => {
    try { return Temporal.Instant.from(instant).toZonedDateTimeISO(zone).toPlainTime().toString().slice(0, 5); } catch { return ''; }
  };
  const nextDate = next ? localDate(next.startAt) : '';
  const nextWhen = !next ? '' : nextDate === today ? 'Hôm nay' : nextDate === addDays(today, 1) ? 'Ngày mai' : `${fullWeekday(nextDate)} ${shortDayMonth(nextDate)}`;
  const countdown = (() => {
    if (!next || clock === null) return '';
    const minutes = Math.round((Date.parse(next.startAt) - clock) / 60000);
    if (minutes <= 0) return 'Đến giờ tập';
    if (minutes < 60) return `Còn ${minutes} phút`;
    const h = Math.floor(minutes / 60), m = minutes % 60;
    if (h < 24) return m ? `Còn ${h} giờ ${m} phút` : `Còn ${h} giờ`;
    return `Còn ${Math.round(h / 24)} ngày`;
  })();

  const rhythm = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 3);
    const done = series.find(d => d.date === date)?.workoutCount ?? 0;
    const planned = upcoming.filter(o => localDate(o.startAt) === date).length;
    return { date, done, planned, isToday: date === today, isPast: date < today };
  });

  const macroTotal = bodyGoal ? bodyGoal.macros.proteinGrams * 4 + bodyGoal.macros.carbsGrams * 4 + bodyGoal.macros.fatGrams * 9 : 0;
  const macroParts = bodyGoal ? [
    { key: 'Đạm', grams: bodyGoal.macros.proteinGrams, kcal: bodyGoal.macros.proteinGrams * 4, tone: 'bg-[#fcc100]' },
    { key: 'Tinh bột', grams: bodyGoal.macros.carbsGrams, kcal: bodyGoal.macros.carbsGrams * 4, tone: 'bg-foreground/70' },
    { key: 'Chất béo', grams: bodyGoal.macros.fatGrams, kcal: bodyGoal.macros.fatGrams * 9, tone: 'bg-foreground/30' },
  ] : [];

  const laterSessions = upcoming.slice(next ? 1 : 0, 5);
  const linkCls = 'inline-flex min-h-11 items-center text-sm font-semibold text-[#8a6500] underline-offset-4 hover:underline dark:text-[#fcc100] sm:min-h-0';

  return (
    <div className="space-y-6">
      {showGoalError && (
        <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <p className="text-destructive">Chưa tải được mục tiêu cơ thể. Các dữ liệu khác vẫn dùng được.</p>
          <button type="button" className="min-h-11 rounded-md border border-border px-3 text-xs font-semibold hover:bg-muted sm:min-h-8" onClick={() => window.location.reload()}>Thử lại</button>
        </section>
      )}

      {showOnboarding && (
        <section aria-label="Các bước bắt đầu" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 sm:px-5">
          <ol className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {([['Chỉ số và mục tiêu', step1Done], ['Lập lịch tuần', step2Done], ['Tập buổi đầu', step3Done]] as const).map(([text, ok], i) => (
              <li key={text} className={ok ? 'inline-flex items-center gap-1.5 text-muted-foreground line-through decoration-muted-foreground/40' : 'inline-flex items-center gap-1.5 font-semibold text-foreground'}>
                <span className={ok ? 'flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'flex h-5 w-5 items-center justify-center rounded-full bg-[#fcc100] text-[11px] font-bold text-black'}>
                  {ok ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                {text}
              </li>
            ))}
          </ol>
          <div className="flex items-center gap-1">
            <Link
              href={!step1Done ? '/cong-cu' : !step2Done ? (bodyGoal ? `/ke-hoach-tap/${encodeURIComponent(bodyGoal.recommendedTemplateId)}` : '/ke-hoach-tap') : '/ke-hoach-tap'}
              className="inline-flex h-11 items-center rounded-md bg-[#fcc100] px-4 text-sm font-bold text-black no-underline hover:bg-[#ffd429] sm:h-9"
            >
              {!step1Done ? 'Tính chỉ số' : !step2Done ? 'Chọn kế hoạch' : 'Bắt đầu tập'}
            </Link>
            <button
              type="button"
              onClick={() => { setOnboardingDismissed(true); try { window.localStorage.setItem('smartgym_onboarding_dismissed', '1'); } catch {} }}
              aria-label="Ẩn các bước bắt đầu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:h-9 sm:w-9"
            >
              <X size={16} />
            </button>
          </div>
        </section>
      )}

      {/* Buổi tiếp theo — the one loud element on this page */}
      <section aria-labelledby="next-session-title" className="relative overflow-hidden rounded-xl border border-border bg-card">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-[#fcc100]" />
        {upcomingRes.error ? (
          <div className="p-6 pl-8"><Feedback error={upcomingRes.error} retry={upcomingRes.retry} /></div>
        ) : !upcomingRes.data ? (
          <div className="space-y-3 p-6 pl-8">
            <div className="h-4 w-32 animate-pulse rounded bg-muted" />
            <div className="h-10 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-24 animate-pulse rounded bg-muted" />
          </div>
        ) : next ? (
          <div className="grid gap-6 p-6 pl-8 sm:p-8 sm:pl-10 lg:grid-cols-[1fr_auto] lg:items-end">
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">Buổi tiếp theo</span>
                <span>{nextWhen}, {localTime(next.startAt)}{nextMinutes > 0 ? `, ${nextMinutes} phút` : ''}</span>
                {countdown && <span className="rounded-full bg-[#fcc100]/15 px-2.5 py-0.5 text-xs font-semibold text-[#8a6500] dark:text-[#fcc100]">{countdown}</span>}
              </p>
              <h2 id="next-session-title" className="mt-3 font-display text-3xl font-black leading-[1.08] tracking-[-0.02em] text-foreground text-balance sm:text-[44px]">
                {nextName.day.replace(/^(T[2-7]|CN): /, '')}
              </h2>
              {nextName.program && <p className="mt-2 text-sm text-muted-foreground">Thuộc kế hoạch {nextName.program}</p>}
              {next.plannedExercises.length > 0 && (
                <ol className="mt-6 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
                  {next.plannedExercises.slice(0, 6).map((ex, i) => (
                    <li key={ex.exerciseId + i} className="flex items-baseline gap-3 text-sm">
                      <span className="w-5 shrink-0 font-display text-base font-black tabular-nums text-[#8a6500] dark:text-[#fcc100]">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">{ex.exerciseNameVi}</span>
                      {Object.hasOwn(poseLinks, ex.exerciseId) && <PoseBadge />}
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {ex.sets} × {ex.targetReps ? `${ex.targetReps}` : ex.targetDurationSeconds ? `${ex.targetDurationSeconds}s` : '—'}
                      </span>
                    </li>
                  ))}
                  {next.plannedExercises.length > 6 && (
                    <li className="text-sm text-muted-foreground">và {next.plannedExercises.length - 6} bài nữa</li>
                  )}
                </ol>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
              <Link
                href={'/app/lich/buoi/' + next.id + (['STARTED', 'PAUSED'].includes(next.session?.status ?? '') || nextDate === today ? '?tap=1' : '')}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-[#fcc100] px-6 text-sm font-bold text-black no-underline transition-colors hover:bg-[#ffd429] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fcc100]"
              >
                <Play size={16} className="fill-current" aria-hidden="true" />
                {['STARTED', 'PAUSED'].includes(next.session?.status ?? '') ? 'Tiếp tục buổi tập' : nextDate === today ? 'Bắt đầu buổi tập' : 'Xem buổi tập'}
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 p-6 pl-8 sm:flex-row sm:items-center sm:justify-between sm:p-8 sm:pl-10">
            <div>
              <p className="text-sm font-semibold text-foreground">Buổi tiếp theo</p>
              <h2 id="next-session-title" className="mt-2 font-display text-2xl font-black tracking-[-0.02em] text-foreground sm:text-3xl">Bạn chưa có buổi tập nào sắp tới</h2>
              <p className="mt-2 max-w-prose text-sm text-muted-foreground">Chọn một kế hoạch rồi đặt lịch, SmartGym sẽ nhắc bạn trước giờ tập.</p>
            </div>
            <Link href="/ke-hoach-tap" className="inline-flex h-12 shrink-0 items-center justify-center rounded-md bg-[#fcc100] px-6 text-sm font-bold text-black no-underline hover:bg-[#ffd429]">
              Chọn kế hoạch tập
            </Link>
          </div>
        )}
      </section>

      {/* Nhịp tuần + số liệu */}
      <section aria-labelledby="rhythm-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rhythm-title" className="font-display text-lg font-bold text-foreground">Nhịp tuần</h2>
          <Link href="/app/tien-do" className={linkCls}>Xem tiến độ</Link>
        </div>
        {summaryRes.error ? (
          <div className="mt-4"><Feedback error={summaryRes.error} retry={summaryRes.retry} /></div>
        ) : (
          <>
            <ol className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
              {rhythm.map(day => {
                const state = day.done > 0 ? 'done' : day.planned > 0 ? 'planned' : day.isPast ? 'missed' : 'rest';
                const desc = state === 'done' ? `đã tập ${day.done} buổi` : state === 'planned' ? `có ${day.planned} buổi đã lên lịch` : 'không có buổi tập';
                return (
                  <li
                    key={day.date}
                    aria-label={`${fullWeekday(day.date)} ${shortDayMonth(day.date)}: ${desc}`}
                    className={
                      'flex flex-col items-center gap-2 rounded-lg px-1 py-3 text-center ' +
                      (day.isToday ? 'bg-foreground text-background' : 'bg-muted/50 text-foreground')
                    }
                  >
                    <span className={'text-[11px] font-semibold ' + (day.isToday ? 'text-background/70' : 'text-muted-foreground')}>
                      {day.isToday ? <><span className="sm:hidden">Nay</span><span className="hidden sm:inline">Hôm nay</span></> : shortWeekday(day.date)}
                    </span>
                    <span className="font-display text-lg font-black tabular-nums leading-none">{day.date.slice(8)}</span>
                    <span
                      aria-hidden="true"
                      className={
                        'flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ' +
                        (state === 'done' ? 'bg-[#fcc100] text-black'
                          : state === 'planned' ? 'border-2 border-dashed border-[#fcc100] text-[#8a6500] dark:text-[#fcc100]'
                          : 'text-transparent')
                      }
                    >
                      {state === 'done' ? (day.done > 1 ? day.done : <Check size={12} strokeWidth={3} />) : state === 'planned' ? day.planned : '·'}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#fcc100]" />Đã tập</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-dashed border-[#fcc100]" />Đã lên lịch</span>
            </div>

            <dl className="mt-6 grid grid-cols-3 divide-x divide-border border-t border-border pt-5">
              {[
                ['Buổi đã tập', summary ? numberLabel(summary.workoutCount) : '—', '7 ngày qua'],
                ['Tổng số rep', summary ? numberLabel(summary.totalRepetitions) : '—', '7 ngày qua'],
                ['Khối lượng', summary && summary.totalVolumeKg > 0 ? numberLabel(summary.totalVolumeKg) + ' kg' : '—', summary && summary.totalVolumeKg === 0 ? 'Chưa có bài dùng tạ' : 'rep × kg'],
              ].map(([k, v, hint], i) => (
                <div key={k} className={i === 0 ? 'pr-3' : 'px-3 sm:px-5'}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="mt-1 font-display text-2xl font-black tabular-nums text-foreground sm:text-3xl">{v}</dd>
                  <dd className="mt-0.5 text-xs text-muted-foreground">{hint}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Nhật ký gần đây */}
        <section aria-labelledby="logs-title" className="rounded-xl border border-border bg-card p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="logs-title" className="font-display text-lg font-bold text-foreground">Đã tập gần đây</h2>
            <Link href="/ket-qua-tap" className={linkCls}>Tất cả kết quả tập</Link>
          </div>
          {logsRes.error ? (
            <div className="mt-4"><Feedback error={logsRes.error} retry={logsRes.retry} /></div>
          ) : !logsRes.data ? (
            <div className="mt-4 space-y-2.5"><div className="h-14 animate-pulse rounded bg-muted" /><div className="h-14 animate-pulse rounded bg-muted" /></div>
          ) : logs.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-border p-5">
              <p className="text-sm font-medium text-foreground">Chưa có buổi tập nào được ghi lại</p>
              <p className="mt-1 text-sm text-muted-foreground">Tập trong Phòng tập AI hoặc tập theo một kế hoạch để bắt đầu theo dõi tiến độ.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/app/tap-ai" className="inline-flex h-11 items-center gap-1.5 rounded-md bg-[#fcc100] px-4 text-sm font-semibold text-black no-underline hover:bg-[#ffd429] sm:h-9"><Camera size={15} aria-hidden="true" />Vào Phòng tập AI</Link>
                <Link href="/ke-hoach-tap" className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-4 text-sm font-semibold text-foreground no-underline hover:bg-muted sm:h-9"><Plus size={15} aria-hidden="true" />Bắt đầu theo kế hoạch</Link>
              </div>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {logs.map(log => {
                const exercises = [...new Set(log.sets.map(s => s.exerciseNameVi))];
                const d = localDate(log.performedAt);
                return (
                  <li key={log.id}>
                    <Link href={'/ket-qua-tap/' + log.id} className="group flex min-h-14 items-center gap-4 py-3 no-underline">
                      <div className="flex w-12 shrink-0 flex-col items-center rounded-md bg-muted/60 py-1.5">
                        <span className="font-display text-lg font-black leading-none tabular-nums text-foreground">{d.slice(8)}</span>
                        <span className="mt-0.5 text-[10px] text-muted-foreground">th {Number(d.slice(5, 7))}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground group-hover:underline">{exercises.length > 0 ? exercises.join(', ') : 'Buổi tập'}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{localTime(log.performedAt)}, {log.sets.length} set, {sourceLabel[log.source].toLowerCase()}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-6 lg:col-span-5">
          {/* Dinh dưỡng */}
          {bodyGoal && bodyGoal.advisory !== 'MINOR' && (
            <section aria-labelledby="nutrition-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="nutrition-title" className="font-display text-lg font-bold text-foreground">Năng lượng mỗi ngày</h2>
                <Link href="/cong-cu" className={linkCls}>Cập nhật chỉ số</Link>
              </div>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-4xl font-black tabular-nums text-foreground">{numberLabel(bodyGoal.targetCalories)}</span>
                <span className="text-sm text-muted-foreground">kcal, mục tiêu {goalLabelVi.toLowerCase()}</span>
              </p>
              <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                {macroParts.map(p => <span key={p.key} className={p.tone} style={{ width: `${(p.kcal / Math.max(1, macroTotal)) * 100}%` }} />)}
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                {macroParts.map(p => (
                  <div key={p.key}>
                    <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={'h-2 w-2 rounded-full ' + p.tone} />{p.key}</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-foreground">{p.grams} g</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Droplets size={15} aria-hidden="true" />Nước: <strong className="font-semibold text-foreground">{numberLabel(bodyGoal.waterMl)} ml</strong></span>
                <Link href="/cong-cu" className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-3.5 text-sm font-semibold text-foreground no-underline hover:bg-muted sm:h-9">
                  <MessageSquare size={14} aria-hidden="true" />Chi tiết dinh dưỡng
                </Link>
              </div>
            </section>
          )}

          {/* Lịch sắp tới */}
          <section aria-labelledby="later-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="later-title" className="font-display text-lg font-bold text-foreground">Sau đó</h2>
              <Link href="/app/lich" className={linkCls}>Mở lịch</Link>
            </div>
            {!upcomingRes.data ? (
              <div className="mt-4 h-12 animate-pulse rounded bg-muted" />
            ) : laterSessions.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Không có buổi nào khác sắp tới.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {laterSessions.map(item => {
                  const d = localDate(item.startAt);
                  return (
                    <li key={item.id}>
                      <Link href={'/app/lich/buoi/' + item.id} className="group flex min-h-12 items-center gap-3 py-2.5 no-underline">
                        <span className="w-20 shrink-0 text-xs text-muted-foreground">
                          <span className="block font-semibold text-foreground">{d === today ? 'Hôm nay' : d === addDays(today, 1) ? 'Ngày mai' : shortWeekday(d) + ' ' + shortDayMonth(d)}</span>
                          {localTime(item.startAt)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground group-hover:underline">{splitPlanName(item.planName).day.replace(/^(T[2-7]|CN): /, '')}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{item.plannedExercises.length} bài</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
