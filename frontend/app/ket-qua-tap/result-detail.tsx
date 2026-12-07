'use client';

import Link from 'next/link';
import {
  AlertCircle,
  CalendarCheck2,
  ChevronLeft,
  Clock,
  Dumbbell,
  Layers,
  PenLine,
  Repeat,
  Trophy,
} from 'lucide-react';
import { Badge, ButtonLink, Loading, Notice } from '../../components/ui/page-kit';
import { message } from '../workout/api';
import { useResource } from '../workout/shared';
import {
  SOURCE,
  dayTimeLabel,
  durationLabel,
  extractPrs,
  formatNumber,
  logTotals,
  sessionTitle,
  userNotes,
} from '../progress/log-format';
import type { ActualSet, Log } from '../progress/types';
import { AiLogDetail } from './ai-log-detail';

/** An AI session opens its AI analysis; any other session opens a clean, readable summary with a link to edit. */
export function ResultDetail({ id, zone, saved }: { id: string; zone: string; saved: boolean }) {
  const { data: log, error, retry } = useResource<Log>('progress/logs/' + id);

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          href="/ket-qua-tap"
          className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-sm font-semibold text-muted-foreground no-underline hover:text-foreground"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Kết quả tập
        </Link>
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <AlertCircle size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <p role="alert" className="mt-3 font-semibold text-foreground">{message(error)}</p>
          <div className="mt-4">
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"
            >
              Thử tải lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!log) return <Loading>Đang tải kết quả...</Loading>;
  if (log.source === 'AI') return <AiLogDetail id={id} zone={zone} saved={saved} />;
  return <StandardLogDetail log={log} zone={zone} saved={saved} />;
}

function groupSets(sets: (ActualSet & { exerciseNameVi: string })[]) {
  const map = new Map<string, { exerciseId: string; name: string; sets: ActualSet[] }>();
  for (const s of [...sets].sort((a, b) => a.ordinal - b.ordinal)) {
    const g = map.get(s.exerciseId) ?? { exerciseId: s.exerciseId, name: s.exerciseNameVi, sets: [] };
    g.sets.push(s);
    map.set(s.exerciseId, g);
  }
  const order = [...new Set(sets.map(s => s.exerciseId))];
  return order.map(id => map.get(id)!);
}

type Planned = { exerciseId: string; exerciseNameVi: string; sets: number; targetReps?: number; targetDurationSeconds?: number };

/** Best single set: repetitions, or seconds for a timed exercise. */
function best(sets: ActualSet[]) {
  const reps = Math.max(0, ...sets.map(s => s.repetitions ?? 0));
  return reps ? { value: reps, unit: 'rep', timed: false } : { value: Math.max(0, ...sets.map(s => s.durationSeconds ?? 0)), unit: 'giây', timed: true };
}
const total = (sets: ActualSet[], timed: boolean) => sets.reduce((sum, s) => sum + ((timed ? s.durationSeconds : s.repetitions) ?? 0), 0);

/** `earlier` is newest first. */
function compareText(exerciseId: string, sets: ActualSet[], earlier: Log[]) {
  const previous = earlier.find(l => l.sets.some(s => s.exerciseId === exerciseId));
  if (!previous || !sets.length) return '';
  const { unit, timed } = best(sets);
  const diff = total(sets, timed) - total(previous.sets.filter(s => s.exerciseId === exerciseId), timed);
  return diff ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)} ${unit} so với lần trước` : 'Bằng lần trước';
}

function recordText(exerciseId: string, sets: ActualSet[], earlier: Log[]) {
  const before = earlier.flatMap(l => l.sets).filter(s => s.exerciseId === exerciseId);
  const weight = Math.max(0, ...sets.map(s => s.weightKg ?? 0)), oldWeight = Math.max(0, ...before.map(s => s.weightKg ?? 0));
  if (before.length && weight > oldWeight) return `: ${weight} kg, trước đó ${oldWeight} kg`;
  const now = best(sets), old = best(before);
  return before.length && now.value > old.value ? `: ${now.value} ${now.unit}, trước đó ${old.value}` : '';
}

function StandardLogDetail({ log, zone, saved }: { log: Log; zone: string; saved: boolean }) {
  const t = logTotals(log);
  const source = SOURCE[log.source];
  const title = sessionTitle(log.notes);
  const notes = userNotes(log.notes);
  const prs = extractPrs(log.notes);
  const groups = groupSets(log.sets);
  // The plan of a scheduled session, to show what was left out and each target.
  const { data: occurrence } = useResource<{ plannedExercises: Planned[] }>(log.occurrenceId ? 'workout-occurrences/' + log.occurrenceId : '');
  const planned = occurrence?.plannedExercises ?? [];
  // Earlier sessions, for "compared with last time" and records.
  const { data: history } = useResource<{ items: Log[] }>('progress/logs?' + new URLSearchParams({ to: log.performedAt, limit: '100' }));
  const earlier = (history?.items ?? []).filter(item => item.id !== log.id);
  const names = new Map<string, string>([...planned.map(p => [p.exerciseId, p.exerciseNameVi] as const), ...groups.map(g => [g.exerciseId, g.name] as const)]);
  const order = [...new Set([...planned.map(p => p.exerciseId), ...groups.map(g => g.exerciseId)])];
  const rows = order.map(id => ({ exerciseId: id, name: names.get(id)!, sets: groups.find(g => g.exerciseId === id)?.sets ?? [], plan: planned.find(p => p.exerciseId === id) }));
  const plannedSets = planned.reduce((sum, p) => sum + p.sets, 0);
  const weighted = log.sets.some(s => (s.weightKg ?? 0) > 0);
  const efforts = new Set(log.sets.map(s => s.rpe));
  const effort = efforts.size === 1 ? log.sets[0]?.rpe : undefined;
  const duration = durationLabel(log.durationSeconds);

  const heading =
    title ||
    (groups.length === 1
      ? groups[0].name
      : groups.length > 1
        ? `${groups[0].name} & ${groups.length - 1} bài khác`
        : 'Buổi tập đã ghi');

  const SourceIcon = log.source === 'OCCURRENCE' ? CalendarCheck2 : PenLine;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/ket-qua-tap"
          className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-sm font-semibold text-muted-foreground no-underline transition-colors hover:text-foreground"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Kết quả tập
        </Link>
      </div>

      {saved && <Notice tone="success">Đã lưu buổi tập.</Notice>}

      {/* Hero Summary Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card" aria-label="Tóm tắt buổi tập">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={source.tone}>
              <span className="inline-flex items-center gap-1">
                <SourceIcon size={12} aria-hidden="true" />
                {source.label}
              </span>
            </Badge>
            <span className="text-xs text-muted-foreground">{dayTimeLabel(log.performedAt, zone)}</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{heading}</h1>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-border border-t border-border bg-muted/25 sm:flex sm:divide-y-0 [&>*]:flex-1">
          <div className="p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Layers size={13} aria-hidden="true" />
              Tổng hiệp
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">{formatNumber(t.sets)}{plannedSets ? '/' + plannedSets : ''}</div>
          </div>
          <div className="p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Repeat size={13} aria-hidden="true" />
              Tổng rep
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
              {t.reps ? formatNumber(t.reps) : '—'}
            </div>
          </div>
          {weighted && (
          <div className="p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Dumbbell size={13} aria-hidden="true" />
              Khối lượng
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
              {t.volumeKg ? `${formatNumber(t.volumeKg)} kg` : '—'}
            </div>
          </div>
          )}
          <div className="p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Clock size={13} aria-hidden="true" />
              Thời lượng
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">{duration || '—'}</div>
          </div>
        </div>
        {effort !== undefined && (
          <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">Cảm nhận cả buổi: <strong className="text-foreground">{effort <= 4 ? 'Nhẹ' : effort <= 6 ? 'Vừa sức' : effort <= 8 ? 'Nặng' : 'Hết sức'}</strong></p>
        )}
      </section>

      {/* Personal Records Highlight */}
      {prs.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:p-5" aria-label="Kỷ lục mới">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-300">
            <Trophy size={16} aria-hidden="true" />
            Kỷ lục cá nhân mới
          </div>
          <ul className="mt-2 space-y-1 text-sm text-foreground">
            {prs.flatMap(pr => pr.split(', ')).map(name => {
              const group = groups.find(g => g.name === name);
              return <li key={name}>• {name}{group ? recordText(group.exerciseId, group.sets, earlier) : ''}</li>;
            })}
          </ul>
        </section>
      )}

      {/* Exercises & Sets Table */}
      <section className="space-y-3" aria-label="Chi tiết các bài tập">
        <h2 className="text-sm font-bold text-foreground">Chi tiết bài tập ({rows.length})</h2>
        {rows.map((group, idx) => {
          const mixedEffort = effort === undefined && group.sets.some(s => s.rpe !== undefined);
          const compare = compareText(group.exerciseId, group.sets, earlier);
          const target = group.plan?.targetReps ?? group.plan?.targetDurationSeconds;
          return (
            <div key={group.exerciseId} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-foreground/10 text-xs font-bold tabular-nums text-foreground">{idx + 1}</span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-foreground">{group.name}</h3>
                    {compare && <p className="text-xs text-muted-foreground">{compare}</p>}
                  </div>
                </div>
                <span className={'shrink-0 text-xs font-semibold tabular-nums ' + (group.sets.length ? 'text-muted-foreground' : 'text-destructive')}>
                  {!group.sets.length ? `Đã bỏ qua (${group.plan?.sets} hiệp)` : group.plan ? `${group.sets.length}/${group.plan.sets} hiệp` : `${group.sets.length} hiệp`}
                </span>
              </div>
              {group.sets.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border/60 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-2">Hiệp</th>
                        <th className="px-4 py-2">Rep</th>
                        {weighted && <th className="px-4 py-2">Mức tạ</th>}
                        <th className="px-4 py-2">Thời gian</th>
                        {mixedEffort && <th className="px-4 py-2">RPE</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 tabular-nums">
                      {group.sets.map((s, sIdx) => (
                        <tr key={s.ordinal}>
                          <td className="px-4 py-2.5 font-semibold text-muted-foreground">#{sIdx + 1}</td>
                          <td className="px-4 py-2.5 font-semibold text-foreground">{s.repetitions !== undefined ? s.repetitions + (target && group.plan?.targetReps ? '/' + target : '') : '—'}</td>
                          {weighted && <td className="px-4 py-2.5 text-foreground">{s.weightKg ? `${formatNumber(s.weightKg)} kg` : '—'}</td>}
                          <td className="px-4 py-2.5 text-muted-foreground">{s.durationSeconds ? (s.durationSeconds < 60 ? s.durationSeconds + ' giây' : durationLabel(s.durationSeconds)) + (group.plan?.targetDurationSeconds ? ' / ' + group.plan.targetDurationSeconds + ' giây' : '') : '—'}</td>
                          {mixedEffort && <td className="px-4 py-2.5 text-muted-foreground">{s.rpe ?? '—'}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </section>

      {notes && (
        <section className="rounded-2xl border border-border bg-card p-5" aria-label="Ghi chú cá nhân">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ghi chú của bạn</h2>
          <p className="mt-1.5 whitespace-pre-line text-sm text-foreground">{notes}</p>
        </section>
      )}

      {!!log.aiResults?.length && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5" aria-label="Nhận xét từ Phòng tập AI">
          <h2 className="text-base font-bold text-foreground">Nhận xét từ Phòng tập AI</h2>
          <ul className="space-y-3">
            {log.aiResults.map(({ exerciseId, ordinal, summary }) => (
              <li key={exerciseId + ':' + ordinal} className="rounded-lg border border-border p-3 text-sm text-foreground">
                <p className="font-semibold">{log.sets.find(s => s.exerciseId === exerciseId)?.exerciseNameVi ?? 'Bài tập'} · hiệp {ordinal}: camera đếm {summary.repCount} lần</p>
                <p className="text-muted-foreground">{summary.formStatus === 'ASSESSED' ? summary.feedbackVi ?? 'Đã đánh giá tư thế.' : summary.formStatus === 'UNSUPPORTED' ? 'Bài này chỉ đếm số lần, chưa đánh giá tư thế.' : 'Chưa đủ hình ảnh để đánh giá tư thế.'}</p>
                {!!summary.labels?.length && <p className="text-muted-foreground">Ghi nhận: {summary.labels.map(l => l.nameVi).join(', ')}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
