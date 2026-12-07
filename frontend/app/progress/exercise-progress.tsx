'use client';
import { useEffect, useMemo, useState } from 'react';
import { workout, message, type Page } from '../workout/api';
import { addDays, todayIn } from '../workout/time';
import { localInstant } from '../workout/time';
import { EmptyState, Loading, Notice, Panel } from '../../components/ui/page-kit';
import type { Log } from './types';

const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const dm = (iso: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: zone, day: '2-digit', month: '2-digit' }).format(new Date(iso));
const dmy = (iso: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));

type Point = { at: string; reps: number; weightKg: number; seconds: number; volumeKg: number; score: number };
type Stat = { name: string; points: Point[]; bestReps: Point; bestWeight?: Point; bestVolume?: Point; bestSeconds?: Point; usesWeight: boolean; timeOnly: boolean };

/** One point per workout per exercise; the best set of that day is what charts and records use. */
function byExercise(logs: Log[]): Stat[] {
  const map = new Map<string, Point[]>();
  for (const log of logs) {
    const per = new Map<string, Point>();
    for (const s of log.sets) {
      const reps = s.repetitions ?? 0, kg = s.weightKg ?? 0, sec = s.durationSeconds ?? 0;
      if (!reps && !sec) continue;
      const p = per.get(s.exerciseNameVi) ?? { at: log.performedAt, reps: 0, weightKg: 0, seconds: 0, volumeKg: 0, score: 0 };
      p.reps = Math.max(p.reps, reps); p.weightKg = Math.max(p.weightKg, kg); p.seconds = Math.max(p.seconds, sec);
      if (reps && kg) p.volumeKg += reps * kg;
      per.set(s.exerciseNameVi, p);
    }
    per.forEach((p, name) => { p.score = p.weightKg || p.reps || p.seconds; map.set(name, [...(map.get(name) ?? []), p]); });
  }
  const best = (pts: Point[], f: (p: Point) => number) => pts.reduce<Point | undefined>((a, p) => (f(p) > 0 && (!a || f(p) > f(a)) ? p : a), undefined);
  return [...map.entries()].map(([name, pts]) => {
    const points = [...pts].sort((a, b) => a.at.localeCompare(b.at));
    const usesWeight = points.some(p => p.weightKg > 0);
    return { name, points, usesWeight, timeOnly: points.every(p => !p.reps), bestReps: best(points, p => p.reps) ?? points[0], bestWeight: best(points, p => p.weightKg), bestVolume: best(points, p => p.volumeKg), bestSeconds: best(points, p => p.seconds) };
  }).sort((a, b) => b.points.length - a.points.length);
}

async function loadYear(zone: string, signal: AbortSignal) {
  const today = todayIn(zone), q = new URLSearchParams({ limit: '100', from: localInstant(addDays(today, -364) + 'T00:00', zone).toString(), to: localInstant(addDays(today, 1) + 'T00:00', zone).toString() });
  const out: Log[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 6; i++) {
    if (cursor) q.set('cursor', cursor);
    const r: { data: Page<Log> } = await workout<Page<Log>>('progress/logs?' + q, { signal });
    out.push(...r.data.items); cursor = r.data.nextCursor;
    if (!cursor) break;
  }
  return out;
}

function Trend({ stat, zone }: { stat: Stat; zone: string }) {
  const metric = stat.usesWeight ? 'weightKg' : stat.timeOnly ? 'seconds' : 'reps';
  const unit = stat.usesWeight ? 'kg' : stat.timeOnly ? 'giây' : 'rep';
  const pts = stat.points.slice(-24), peak = Math.max(1, ...pts.map(p => p[metric]));
  const first = pts[0][metric], last = pts[pts.length - 1][metric];
  return (
    <figure className="m-0">
      <div className="flex h-36 items-end gap-1" role="img" aria-label={`${stat.name}: ${unit} tốt nhất mỗi buổi`}>
        {pts.map((p, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[11px] text-foreground shadow group-hover:block">
              {dm(p.at, zone)}: {fmt(p[metric])} {unit}{stat.usesWeight && p.reps ? ` × ${p.reps} rep` : ''}
            </span>
            <span className="w-full max-w-8 rounded-t bg-[#fcc100]" style={{ height: `${Math.max(4, (p[metric] / peak) * 100)}%` }} />
          </div>
        ))}
      </div>
      <figcaption className="mt-2 text-xs text-muted-foreground">
        {unit === 'kg' ? 'Mức tạ' : unit === 'rep' ? 'Số rep' : 'Thời gian'} cao nhất mỗi buổi, {pts.length} buổi gần nhất ({dm(pts[0].at, zone)} – {dm(pts[pts.length - 1].at, zone)}).
        {pts.length > 1 && <> Thay đổi: <b className="text-foreground">{last - first >= 0 ? '+' : ''}{fmt(last - first)} {unit}</b>.</>}
      </figcaption>
    </figure>
  );
}

/** The AI gives a form status and error labels, not a numeric score, so show how often form was assessed and the most common errors. */
function AiForm({ logs }: { logs: Log[] }) {
  const ai = logs.map(l => l.aiSummary).filter((a): a is NonNullable<Log['aiSummary']> => !!a);
  if (!ai.length) return null;
  const assessed = ai.filter(a => a.formStatus === 'ASSESSED');
  const errors = new Map<string, number>();
  for (const a of assessed) for (const l of a.labels ?? []) if (l.kind === 'error') errors.set(l.nameVi, (errors.get(l.nameVi) ?? 0) + 1);
  const top = [...errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const clean = assessed.filter(a => !(a.labels ?? []).some(l => l.kind === 'error')).length;
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <h3 className="m-0 text-sm font-semibold">Form khi tập với AI</h3>
      <p className="m-0 text-sm text-muted-foreground">
        {ai.length} buổi có AI, {assessed.length} buổi đủ dữ liệu để đánh giá form{assessed.length ? `, ${clean} buổi không có lỗi nào được ghi nhận` : ''}.
      </p>
      {top.length > 0 && (
        <ul className="m-0 list-none space-y-1 p-0 text-sm">
          {top.map(([name, n]) => <li key={name} className="flex justify-between gap-3"><span>{name}</span><span className="text-muted-foreground">{n} buổi</span></li>)}
        </ul>
      )}
    </div>
  );
}

/** Per-exercise records (PR) and a trend chart, computed from the last 12 months of results. */
export function ExerciseProgress({ zone }: { zone: string }) {
  const [logs, setLogs] = useState<Log[]>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string>();

  useEffect(() => {
    const c = new AbortController();
    setLogs(undefined); setError(undefined);
    loadYear(zone, c.signal).then(r => { if (!c.signal.aborted) setLogs(r); }).catch(e => { if (!c.signal.aborted) setError(message(e)); });
    return () => c.abort();
  }, [zone, attempt]);

  const stats = useMemo(() => (logs ? byExercise(logs) : []), [logs]);
  const stat = stats.find(s => s.name === picked) ?? stats[0];

  return (
    <Panel title="Tiến bộ theo bài tập">
      {error && <Notice tone="error">{error} <button type="button" className="font-semibold underline" onClick={() => setAttempt(a => a + 1)}>Thử lại</button></Notice>}
      {!logs && !error && <Loading>Đang tính kỷ lục...</Loading>}
      {logs && !stat && <EmptyState title="Chưa có dữ liệu theo bài">Tập vài buổi có ghi rep, tạ hoặc thời gian để xem kỷ lục và xu hướng từng bài.</EmptyState>}
      {stat && (
        <div className="space-y-5">
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Bài tập</span>
            <select className="h-9 rounded-md border border-border bg-background px-2" value={stat.name} onChange={e => setPicked(e.target.value)}>
              {stats.map(s => <option key={s.name} value={s.name}>{s.name} ({s.points.length} buổi)</option>)}
            </select>
          </label>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([
              stat.bestWeight && ['Tạ nặng nhất', `${fmt(stat.bestWeight.weightKg)} kg`, stat.bestWeight],
              stat.bestReps.reps > 0 && ['Nhiều rep nhất', `${fmt(stat.bestReps.reps)} rep`, stat.bestReps],
              stat.bestVolume && ['Khối lượng 1 buổi', `${fmt(stat.bestVolume.volumeKg)} kg`, stat.bestVolume],
              stat.bestSeconds && ['Giữ lâu nhất', `${fmt(stat.bestSeconds.seconds)} giây`, stat.bestSeconds],
            ].filter(Boolean) as [string, string, Point][]).map(([label, value, p]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="m-0 text-lg font-bold">{value}</dd>
                <dd className="m-0 text-[11px] text-muted-foreground">{dmy(p.at, zone)}</dd>
              </div>
            ))}
          </dl>
          <Trend stat={stat} zone={zone} />
          <AiForm logs={logs!} />
        </div>
      )}
    </Panel>
  );
}
