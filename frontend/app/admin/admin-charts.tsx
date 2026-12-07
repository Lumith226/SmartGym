'use client';

import * as React from 'react';
import { cn } from '../../lib/utils';
import { cmsPanel } from './cms-design';

interface Day { date: string; count: number }
type Bucket = { label: string; count: number };

const RANGES = [
  { key: '7d', label: '7 ngày', unit: 'day', size: 7 },
  { key: '30d', label: '30 ngày', unit: 'day', size: 30 },
  { key: '12w', label: '12 tuần', unit: 'week', size: 12 },
  { key: '12m', label: '12 tháng', unit: 'month', size: 12 },
] as const;
type Range = (typeof RANGES)[number];

const SERIES = [
  { title: 'Đăng ký mới', url: '/api/v1/admin/identity/stats' },
  { title: 'Nhật ký tập luyện', url: '/api/v1/admin/progress/stats' },
  { title: 'Phiên Phòng tập AI', url: '/api/v1/admin/pose/stats' },
];

const short = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

// Dates from the API are Vietnam calendar days; all arithmetic stays in UTC on those labels.
function bucketize(daily: Day[], range: Range): Bucket[] {
  const today = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) + 'T00:00:00Z');
  return Array.from({ length: range.size }, (_, index) => {
    const back = range.size - 1 - index;
    const start = new Date(today);
    const end = new Date(today);
    if (range.unit === 'month') {
      start.setUTCDate(1);
      start.setUTCMonth(start.getUTCMonth() - back);
      end.setTime(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    } else {
      const step = range.unit === 'week' ? 7 : 1;
      end.setUTCDate(end.getUTCDate() - back * step);
      start.setTime(end.getTime() - (step - 1) * 86_400_000);
    }
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    const label = range.unit === 'month' ? from.slice(5, 7) + '/' + from.slice(0, 4) : range.unit === 'week' ? short(from) + '–' + short(to) : short(from);
    return { label, count: daily.reduce((sum, day) => (day.date >= from && day.date <= to ? sum + day.count : sum), 0) };
  });
}

function BarChart({ title, url, range }: { title: string; url: string; range: Range }) {
  const [daily, setDaily] = React.useState<Day[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [active, setActive] = React.useState<number | null>(null);
  React.useEffect(() => {
    fetch(url, { credentials: 'same-origin', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then(json => (Array.isArray(json.daily) ? setDaily(json.daily) : setFailed(true)))
      .catch(() => setFailed(true));
  }, [url]);

  const buckets = daily ? bucketize(daily, range) : [];
  const max = Math.max(1, ...buckets.map(b => b.count));
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const shown = active === null ? null : buckets[active];

  return (
    <section className={cmsPanel + ' p-4'} aria-label={title}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-2xl font-semibold">{daily ? (shown ? shown.count : total) : '—'}</p>
      <p className="text-xs text-muted-foreground">{shown ? shown.label : `Tổng trong ${range.label} gần nhất`}</p>
      {failed ? <p role="alert" className="mt-3 grid h-32 place-items-center text-sm text-destructive">Không tải được số liệu.</p> : (
        <>
          <div className="mt-3 text-[10px] text-muted-foreground">{max}</div>
          <div className="flex h-32 items-end gap-0.5 border-b border-t border-border" onMouseLeave={() => setActive(null)}>
            {buckets.map((bucket, index) => (
              <button key={bucket.label} type="button" aria-label={`${bucket.label}: ${bucket.count}`}
                onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                className="flex h-full min-w-0 flex-1 items-end justify-center">
                <span className={cn('w-full max-w-6 rounded-t bg-primary', active !== null && active !== index && 'opacity-40')}
                  style={{ height: bucket.count ? `${Math.max(3, (bucket.count / max) * 100)}%` : 0 }} />
              </button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{buckets[0]?.label}</span><span>{buckets[buckets.length - 1]?.label}</span>
          </div>
        </>
      )}
    </section>
  );
}

export function AdminCharts() {
  const [range, setRange] = React.useState<Range>(RANGES[1]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">Xu hướng</h2>
        {RANGES.map(option => (
          <button key={option.key} type="button" aria-pressed={option.key === range.key} onClick={() => setRange(option)}
            className={cn('h-8 rounded-md border border-border px-3 text-xs', option.key === range.key ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
            {option.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {SERIES.map(series => <BarChart key={series.url} {...series} range={range} />)}
      </div>
    </div>
  );
}
