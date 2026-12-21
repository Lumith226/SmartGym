'use client';
import { useEffect, useState } from 'react';
import { workout, message } from '../workout/api';
import { addDays, todayIn } from '../workout/time';
import { ButtonLink, EmptyState, Loading, Notice, Panel, Segmented, StatCard } from '../../components/ui/page-kit';
import { cn } from '../../lib/utils';
import type { Summary } from './types';
import { WeightPanel } from './weight-panel';
import { HabitPanel } from './habit-panel';
import { ExerciseProgress } from './exercise-progress';

const PERIODS = [['7', '7 ngày'], ['30', '30 ngày'], ['90', '90 ngày'], ['365', '1 năm']] as const;
type Period = (typeof PERIODS)[number][0];
type Bucket = { key: string; label: string; workouts: number; repetitions: number; volumeKg: number };

const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const dm = (date: string) => date.slice(8, 10) + '/' + date.slice(5, 7);

/** Days for 7/30, weeks (from the first day) for 90 days, months for a year. */
function buckets(series: Summary['series'], period: Period): Bucket[] {
  const out = new Map<string, Bucket>();
  series.forEach((d, i) => {
    const key = period === '365' ? d.date.slice(0, 7) : period === '90' ? series[i - (i % 7)].date : d.date;
    const label = period === '365' ? 'T' + Number(d.date.slice(5, 7)) : dm(key);
    const b = out.get(key) ?? { key, label, workouts: 0, repetitions: 0, volumeKg: 0 };
    b.workouts += d.workoutCount; b.repetitions += d.repetitions; b.volumeKg += d.volumeKg;
    out.set(key, b);
  });
  return [...out.values()];
}

function Chart({ data, period }: { data: Summary; period: Period }) {
  const rows = buckets(data.series, period), peak = Math.max(1, ...rows.map(r => r.workouts));
  const unit = period === '365' ? 'tháng' : period === '90' ? 'tuần' : 'ngày';
  const every = rows.length > 16 ? Math.ceil(rows.length / 10) : 1;
  // A phone has room for about five labels.
  const everyPhone = rows.length > 8 ? Math.ceil(rows.length / 5) : 1;
  return (
    <figure className="m-0">
      <div className="flex h-40 items-end gap-1 px-3 sm:px-0" role="img" aria-label={`Số buổi tập theo ${unit}`}>
        {rows.map(r => (
          <div key={r.key} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[12px] text-foreground shadow group-hover:block">
              {r.label}: {r.workouts} buổi · {fmt(r.repetitions)} rep · {fmt(r.volumeKg)} kg
            </span>
            <span className={cn('w-full max-w-8 rounded-t', r.workouts ? 'bg-primary' : 'bg-muted')} style={{ height: r.workouts ? `${(r.workouts / peak) * 100}%` : 3 }} />
          </div>
        ))}
      </div>
      {/* Labels are centred under their bar but may be wider than it, so they sit in an absolute box instead of widening the row. */}
      <div className="mt-1.5 flex h-4 gap-1 px-3 sm:px-0">{rows.map((r, i) => <span key={r.key} className="relative min-w-0 flex-1 text-[12px] text-muted-foreground">{i % every === 0 && <span className={cn('absolute left-1/2 -translate-x-1/2 whitespace-nowrap', i % everyPhone !== 0 && 'max-sm:hidden')}>{r.label}</span>}</span>)}</div>
      <figcaption className="mt-2 text-xs text-muted-foreground">Số buổi theo {unit}; rê chuột lên cột để xem rep và khối lượng (rep × kg). Set chỉ có thời gian không cộng vào rep.</figcaption>
    </figure>
  );
}

/** Totals of a period compared with the period right before it, a chart, and the weight panel. */
export function ProgressOverview({ zone }: { zone: string }) {
  const [period, setPeriod] = useState<Period>('30');
  const [data, setData] = useState<{ now: Summary; before: Summary }>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const days = Number(period), today = todayIn(zone), from = addDays(today, 1 - days), prevTo = addDays(from, -1);
    const get = (f: string, t: string) => workout<Summary>('progress/summary?' + new URLSearchParams({ from: f, to: t, timeZone: zone })).then(r => r.data);
    let live = true;
    setData(undefined); setError(undefined);
    Promise.all([get(from, today), get(addDays(prevTo, 1 - days), prevTo)])
      .then(([now, before]) => { if (live) setData({ now, before }); })
      .catch(e => { if (live) setError(message(e)); });
    return () => { live = false; };
  }, [period, zone, attempt]);

  const active = (s: Summary) => s.series.filter(d => d.workoutCount > 0).length;
  const delta = (a: number, b: number) => ({ value: Math.round((a - b) * 10) / 10 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Khoảng thời gian" value={period} options={PERIODS} onChange={setPeriod} />
        <span className="text-xs text-muted-foreground">So với {PERIODS.find(p => p[0] === period)![1]} liền trước · {zone}</span>
      </div>
      {error && <Notice tone="error">{error} <button type="button" className="font-semibold underline" onClick={() => setAttempt(a => a + 1)}>Thử lại</button></Notice>}
      {!data && !error && <Loading>Đang tổng hợp tiến độ...</Loading>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Buổi tập" value={fmt(data.now.workoutCount)} delta={delta(data.now.workoutCount, data.before.workoutCount)} />
            <StatCard label="Ngày có tập" value={fmt(active(data.now))} unit={`/ ${data.now.series.length} ngày`} delta={delta(active(data.now), active(data.before))} />
            <StatCard label="Tổng rep" value={fmt(data.now.totalRepetitions)} delta={delta(data.now.totalRepetitions, data.before.totalRepetitions)} />
            {data.now.totalVolumeKg || data.before.totalVolumeKg
              ? <StatCard label="Khối lượng" value={fmt(data.now.totalVolumeKg)} unit="kg" hint="số lần × kg" delta={delta(data.now.totalVolumeKg, data.before.totalVolumeKg)} />
              : <StatCard label="Khối lượng" value="—" hint="Chưa có hiệp dùng tạ" />}
          </div>
          <Panel title="Tần suất tập">
            {data.now.workoutCount ? <Chart data={data.now} period={period} /> : (
              <EmptyState title="Chưa có buổi tập nào trong khoảng này" action={<ButtonLink href="/ke-hoach-tap" variant="primary">Bắt đầu tập</ButtonLink>}>
                Mỗi buổi tập xong (có hoặc không dùng AI) được tự động lưu và tổng hợp tại đây.
              </EmptyState>
            )}
          </Panel>
        </>
      )}
      <HabitPanel zone={zone} />
      <ExerciseProgress zone={zone} />
      <WeightPanel zone={zone} />
    </div>
  );
}
