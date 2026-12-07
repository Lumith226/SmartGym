'use client';
import { useEffect, useState } from 'react';
import { workout, message, type Page, type Rule } from '../workout/api';
import { addDays, todayIn } from '../workout/time';
import { Loading, Notice, Panel, StatCard } from '../../components/ui/page-kit';
import type { Summary } from './types';

const dow = (date: string) => (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0

/** Streaks come from the daily series; the weekly goal is the number of weekly slots in the user's active schedules. */
function habit(series: Summary['series'], today: string, goal: number) {
  const days = new Set(series.filter(d => d.workoutCount > 0).map(d => d.date));
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) { current++; cursor = addDays(cursor, -1); }
  let best = 0, run = 0;
  for (const d of series) { run = days.has(d.date) ? run + 1 : 0; best = Math.max(best, run); }
  const monday = addDays(today, -dow(today));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const done = week.filter(d => days.has(d)).length;
  return { current, best, week, days, done, goal, today };
}

async function rulesGoal() {
  let goal = 0, cursor: string | null = null;
  for (let i = 0; i < 3; i++) {
    const r: { data: Page<Rule> } = await workout<Page<Rule>>('workout-schedules?limit=20' + (cursor ? '&cursor=' + cursor : ''));
    for (const rule of r.data.items) if (rule.status === 'ACTIVE' && rule.recurrence === 'WEEKLY') goal += rule.weekdays?.length ?? 0;
    cursor = r.data.nextCursor;
    if (!cursor) break;
  }
  return goal;
}

const LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function HabitPanel({ zone }: { zone: string }) {
  const [data, setData] = useState<ReturnType<typeof habit>>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const today = todayIn(zone);
    let live = true;
    setData(undefined); setError(undefined);
    Promise.all([
      workout<Summary>('progress/summary?' + new URLSearchParams({ from: addDays(today, -364), to: today, timeZone: zone })).then(r => r.data),
      rulesGoal().catch(() => 0),
    ]).then(([s, goal]) => { if (live) setData(habit(s.series, today, goal)); })
      .catch(e => { if (live) setError(message(e)); });
    return () => { live = false; };
  }, [zone, attempt]);

  return (
    <Panel title="Thói quen tập">
      {error && <Notice tone="error">{error} <button type="button" className="font-semibold underline" onClick={() => setAttempt(a => a + 1)}>Thử lại</button></Notice>}
      {!data && !error && <Loading>Đang tính chuỗi ngày tập...</Loading>}
      {data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Chuỗi hiện tại" value={String(data.current)} unit="ngày" hint={data.current ? 'Tập liên tiếp, tính đến hôm nay' : 'Tập hôm nay để bắt đầu chuỗi mới'} />
            <StatCard label="Chuỗi dài nhất" value={String(data.best)} unit="ngày" hint="Trong 12 tháng gần nhất" />
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between text-sm">
              <span className="font-semibold">Tuần này</span>
              <span className="text-muted-foreground">
                {data.goal ? <>{data.done}/{data.goal} buổi theo lịch{data.done >= data.goal ? ' · đạt mục tiêu 🎉' : ''}</> : <>{data.done} ngày đã tập · chưa có lịch tuần để đặt mục tiêu</>}
              </span>
            </div>
            <div className="flex gap-1.5" role="img" aria-label={`Ngày đã tập trong tuần: ${data.done}`}>
              {data.week.map((d, i) => (
                <div key={d} className="flex flex-1 flex-col items-center gap-1">
                  <span className={`h-8 w-full rounded-md ${data.days.has(d) ? 'bg-[#fcc100]' : 'bg-muted'} ${d === data.today ? 'ring-2 ring-foreground/40' : ''}`} />
                  <span className="text-[10px] text-muted-foreground">{LABELS[i]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
