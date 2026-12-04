'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpRight, CalendarDays, Check, ChevronRight, Dumbbell, Pencil, Play, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import type { ExerciseHistoryStats } from '../active-workout-session';
import { cn } from '../../lib/utils';
import { estimateMinutes, formatPrescription, imageOf, isRest, WEEK, type PlannerDay } from './schedule-utils';
import type { ProgramEditor } from './use-program-editor';
import { Button, ButtonLink } from './ui';

type Props = {
  days: PlannerDay[];
  todayDayIndex: number;
  focused: number;
  onFocus: (dayIndex: number) => void;
  /** Present when the days can be edited. */
  editor?: ProgramEditor;
  byId: Map<string, ExerciseCard>;
  catalogExercises: ExerciseCard[];
  historyMap: Record<string, ExerciseHistoryStats>;
  recentExerciseIds: Set<string>;
  onStart: (dayIndex: number) => void;
  feedback?: { text: string; href?: string; linkLabel?: string } | null;
  /** Shown on a rest day while the week is still empty. */
  emptyHint?: string;
};

const done = (day: PlannerDay, recent: Set<string>) => !isRest(day) && day.exercises.every(e => recent.has(e.exerciseId));

/** Seven day tabs starting from today, and the chosen day with its exercises. */
export function WeekView({ days, todayDayIndex, focused, onFocus, editor, byId, catalogExercises, historyMap, recentExerciseIds, onStart, feedback, emptyHint }: Props) {
  const next = days.map((_, offset) => days[(todayDayIndex + offset) % days.length]).find(d => !isRest(d));
  const day = days[focused] ?? days[0];
  const offset = (day.dayIndex - todayDayIndex + days.length) % days.length;
  const when = offset === 0 ? 'Hôm nay' : offset === 1 ? 'Ngày mai' : null;
  const training = days.filter(d => !isRest(d));

  return (
    <section aria-label="Lịch tập trong tuần" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><CalendarDays size={18} aria-hidden="true" /> Lịch tập trong tuần</h2>
        {editor && <ButtonLink href="#thu-vien-bai-tap" className="h-8 text-xs lg:hidden">Thêm bài tập</ButtonLink>}
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div role="group" aria-label="Chọn ngày trong tuần" className="grid grid-cols-4 divide-x divide-y divide-border sm:grid-cols-7 sm:divide-y-0">
          {days.map(d => {
            const selected = day.dayIndex === d.dayIndex;
            const rest = isRest(d);
            const finished = done(d, recentExerciseIds);
            const today = d.dayIndex === todayDayIndex;
            return (
              <button key={d.shortLabel} type="button" aria-pressed={selected} onClick={() => onFocus(d.dayIndex)}
                className={cn('relative flex min-w-0 cursor-pointer flex-col items-center gap-0.5 px-1 py-3 text-center transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#b58300]',
                  selected ? 'bg-[#fcc100]/15 shadow-[inset_0_-2px_0_#fcc100]' : 'hover:bg-muted')}>
                <span className="flex items-center gap-1 text-xs font-semibold text-foreground">
                  {finished && <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                  {d.shortLabel}
                </span>
                <span className="text-[11px] text-muted-foreground">{rest ? 'Nghỉ' : `${d.exercises.length} bài`}</span>
                {today && <span className="text-[10px] font-medium text-[#8a6500] dark:text-[#fcc100]">Hôm nay</span>}
              </button>
            );
          })}
        </div>
      </div>

      {isRest(day) ? (
        <div className="rounded-lg border border-dashed border-border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <DayLabel when={when} label={day.fullLabel} />
              <h3 className="text-lg font-bold text-foreground">{editor ? 'Chưa có bài tập' : 'Ngày nghỉ phục hồi'}</h3>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                {editor
                  ? (training.length === 0 && emptyHint) || `Chọn bài từ thư viện để thêm vào ${day.fullLabel}. Để trống nghĩa là ngày nghỉ.`
                  : 'Nghỉ giúp cơ bắp phục hồi và phát triển trước buổi tập tiếp theo.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {offset === 0 && next && (
                <Button variant="primary" className="h-9 text-xs" onClick={() => onStart(next.dayIndex)}>
                  <Play size={13} fill="currentColor" /> Tập sớm buổi {next.fullLabel}
                </Button>
              )}
              {!editor && (
                <ButtonLink href="/bai-tap?workoutType=STRETCHING" className="h-9 text-xs">
                  Xem bài giãn cơ <ArrowUpRight size={13} />
                </ButtonLink>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className={cn('overflow-hidden rounded-lg border bg-card', offset === 0 ? 'border-[#fcc100]' : 'border-border')}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/45 px-4 py-5 sm:px-5">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <DayLabel when={when} label={day.fullLabel} />
                <span className="tabular-nums text-xs text-muted-foreground">· {day.exercises.length} bài · ~{estimateMinutes(day.exercises)} phút</span>
                {done(day, recentExerciseIds) && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 tabular-nums text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                    <Check size={10} strokeWidth={3} /> Các bài có nhật ký trong 7 ngày
                  </span>
                )}
              </div>
              {editor ? (
                <input type="text" aria-label={`Tên buổi tập ${day.fullLabel}`} value={day.title} maxLength={50}
                  onChange={e => editor.updateDay(day.dayIndex, d => ({ ...d, title: e.target.value }))}
                  className="mt-1 h-9 w-full max-w-md rounded-lg border border-border bg-background px-3 text-sm font-bold text-foreground focus:border-[#fcc100] focus:outline-none" />
              ) : (
                <h3 className="text-base font-bold text-foreground sm:text-lg">{day.title}</h3>
              )}
            </div>
            {editor && (
              <select aria-label={`Dời buổi ${day.title} sang ngày khác`} value={day.dayIndex}
                onChange={e => { const to = Number(e.target.value); editor.moveDay(day.dayIndex, to); onFocus(to); }}
                className="h-9 rounded-lg border border-border bg-background px-2.5 tabular-nums text-xs font-semibold text-muted-foreground hover:text-foreground">
                {WEEK.map((w, i) => <option key={w.shortLabel} value={i}>{i === day.dayIndex ? `Đang ở ${w.shortLabel}` : `Dời → ${w.shortLabel}`}</option>)}
              </select>
            )}
          </div>

          <div className="flex justify-between border-b border-border px-4 py-2 text-xs font-semibold text-muted-foreground sm:px-5" aria-hidden="true">
            <span>Bài tập</span><span>Mục tiêu và thời gian nghỉ</span>
          </div>
          <ul className="divide-y divide-border/70">
            {day.exercises.map((item, idx) => (
              <ExerciseRow key={item.id} day={day} index={idx} editor={editor} byId={byId} catalogExercises={catalogExercises} history={historyMap[item.exerciseId]} />
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 border-t border-border bg-muted/20 px-5 py-4">
            <Button variant="primary" onClick={() => onStart(day.dayIndex)}>
              <Play size={15} fill="currentColor" /> Bắt đầu tập buổi này
            </Button>
            {feedback && (
              <p role="status" className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <span>{feedback.text}</span>
                {feedback.href && <Link href={feedback.href} className="font-bold underline">{feedback.linkLabel ?? 'Mở'}</Link>}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function DayLabel({ when, label }: { when: string | null; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      {when && <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-semibold', when === 'Hôm nay' ? 'bg-[#fcc100] text-black' : 'bg-muted text-foreground')}>{when}</span>}
      <span className="tabular-nums text-xs font-semibold text-[#8a6500] dark:text-[#fcc100]">{label}</span>
    </span>
  );
}

function ExerciseRow({ day, index, editor, byId, catalogExercises, history }: {
  day: PlannerDay; index: number; editor?: ProgramEditor; byId: Map<string, ExerciseCard>; catalogExercises: ExerciseCard[]; history?: ExerciseHistoryStats;
}) {
  const item = day.exercises[index];
  const [panel, setPanel] = React.useState<'params' | 'swap' | null>(null);
  const card = byId.get(item.exerciseId);
  const img = imageOf(card);
  const icon = 'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30';
  const num = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value) || min));
  // Same muscles first, then the same focus area: the closest replacements on top.
  const candidates = React.useMemo(() => {
    if (panel !== 'swap') return [];
    const muscles = new Set(card?.primaryMuscleIds ?? []);
    const score = (c: ExerciseCard) => (c.primaryMuscleIds ?? []).some(m => muscles.has(m)) ? 2 : c.focusArea && c.focusArea === card?.focusArea ? 1 : 0;
    return catalogExercises.filter(c => c.id !== item.exerciseId).sort((a, b) => score(b) - score(a));
  }, [panel, card, catalogExercises, item.exerciseId]);

  return (
    <li className="px-4 py-3 text-sm sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white">
            {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain p-0.5" /> : <Dumbbell size={18} className="text-[#8a6500]" />}
          </span>
          <div className="min-w-0">
            <Link href={'/bai-tap/' + item.slug} className="inline-flex max-w-full items-center gap-1 font-semibold text-foreground no-underline hover:text-[#8a6500] dark:hover:text-[#fcc100]">
              <span className="break-words">{item.nameVi}</span>
              <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
            </Link>
            {history && (
              <span className="block tabular-nums text-[11px] text-muted-foreground">
                Buổi trước: {history.lastDurationSeconds ? `${history.lastDurationSeconds}s` : `${history.lastWeightKg ?? 0}kg × ${history.lastReps ?? 0}`}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="text-right">
            <span className="block tabular-nums text-xs font-bold tabular-nums text-foreground">{formatPrescription(item)}</span>
            <span className="block tabular-nums text-[11px] tabular-nums text-muted-foreground">Nghỉ {item.restSeconds}s</span>
          </div>
        </div>
        {editor && (
            <div className="flex basis-full items-center justify-end gap-1">
              <button type="button" className={icon} disabled={index === 0} aria-label={`Đưa ${item.nameVi} lên trên`} onClick={() => editor.moveExercise(day.dayIndex, item.id, -1)}><ArrowUp size={14} /></button>
              <button type="button" className={icon} disabled={index === day.exercises.length - 1} aria-label={`Đưa ${item.nameVi} xuống dưới`} onClick={() => editor.moveExercise(day.dayIndex, item.id, 1)}><ArrowDown size={14} /></button>
              <button type="button" className={cn(icon, panel === 'params' && 'bg-muted text-foreground')} aria-label={`Chỉnh thông số ${item.nameVi}`} title="Chỉnh hiệp, số lần, nghỉ" onClick={() => setPanel(p => (p === 'params' ? null : 'params'))}><Pencil size={13} /></button>
              <button type="button" className={cn(icon, panel === 'swap' && 'bg-muted text-foreground')} aria-label={`Thay thế ${item.nameVi}`} title="Thay bằng bài tương đương" onClick={() => setPanel(p => (p === 'swap' ? null : 'swap'))}><ArrowLeftRight size={13} /></button>
              <button type="button" className={cn(icon, 'hover:bg-destructive/10 hover:text-destructive')} aria-label={`Xóa ${item.nameVi}`} onClick={() => editor.removeExercise(day.dayIndex, item.id)}><X size={14} /></button>
            </div>
        )}
      </div>

      {editor && panel === 'params' && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-4">
          <label className="text-[11px] font-semibold text-muted-foreground">Hiệp
            <input type="number" min={1} max={30} value={item.sets} onChange={e => editor.patchExercise(day.dayIndex, item.id, { sets: num(+e.target.value, 1, 30) })}
              className="mt-0.5 h-9 w-full rounded-md border border-border bg-background px-2 tabular-nums text-xs text-foreground" />
          </label>
          <label className="text-[11px] font-semibold text-muted-foreground">{item.targetDurationSeconds ? 'Giây' : 'Số lần'}
            <input type="number" min={1} max={item.targetDurationSeconds ? 3600 : 200} value={item.targetDurationSeconds ?? item.targetReps ?? 10}
              onChange={e => editor.patchExercise(day.dayIndex, item.id, item.targetDurationSeconds
                ? { targetDurationSeconds: num(+e.target.value, 1, 3600) } : { targetReps: num(+e.target.value, 1, 200) })}
              className="mt-0.5 h-9 w-full rounded-md border border-border bg-background px-2 tabular-nums text-xs text-foreground" />
          </label>
          <label className="text-[11px] font-semibold text-muted-foreground">Nghỉ (giây)
            <input type="number" min={0} max={600} value={item.restSeconds} onChange={e => editor.patchExercise(day.dayIndex, item.id, { restSeconds: Math.max(0, Math.min(600, Math.round(+e.target.value) || 0)) })}
              className="mt-0.5 h-9 w-full rounded-md border border-border bg-background px-2 tabular-nums text-xs text-foreground" />
          </label>
          <div className="flex items-end"><Button variant="primary" className="h-9 w-full text-xs" onClick={() => setPanel(null)}>Xong</Button></div>
        </div>
      )}

      {editor && panel === 'swap' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#fcc100]/50 bg-[#fcc100]/5 p-2.5">
          <span className="text-xs font-semibold text-foreground">Đổi sang bài tương đương:</span>
          <select defaultValue="" aria-label={`Bài thay cho ${item.nameVi}`}
            onChange={e => { const c = candidates.find(x => x.id === e.target.value); if (c) { editor.swapExercise(day.dayIndex, item.id, c); setPanel(null); } }}
            className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground">
            <option value="" disabled>-- Chọn bài thay thế --</option>
            {candidates.map(c => <option key={c.id} value={c.id}>{c.nameVi}</option>)}
          </select>
          <Button variant="ghost" className="h-9 px-3 text-xs" onClick={() => setPanel(null)}>Hủy</Button>
        </div>
      )}
    </li>
  );
}
