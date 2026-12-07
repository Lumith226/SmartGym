'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import { cn } from '../../lib/utils';
import type { Occurrence } from './api';
import { localValue } from './time';

export type EventLook = { title: string; tone: string; status: string; today: boolean };
type Describe = (item: Occurrence) => EventLook;

const HOUR = 72; // px per hour in the week grid
const WEEKDAY = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const minutesOf = (instant: string, zone: string) => {
  const t = localValue(instant, zone).slice(11, 16);
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
};
const hhmm = (instant: string, zone: string) => localValue(instant, zone).slice(11, 16);

/** Current local time of day in minutes, refreshed every minute. */
function useNowMinutes(zone: string) {
  const read = () => { const n = Temporal.Now.zonedDateTimeISO(zone); return n.hour * 60 + n.minute; };
  const [now, setNow] = useState(read);
  useEffect(() => { setNow(read()); const id = setInterval(() => setNow(read()), 60_000); return () => clearInterval(id); }, [zone]); // eslint-disable-line react-hooks/exhaustive-deps
  return now;
}

/** Google-Calendar-like week: hours down the side, one column per day, sessions placed at their time. */
export function TimeGrid({ days, byDay, zone, todayIso, describe, dayHref }: {
  days: string[]; byDay: Map<string, Occurrence[]>; zone: string; todayIso: string; describe: Describe; dayHref: (day: string) => string;
}) {
  const now = useNowMinutes(zone);
  const all = days.flatMap(d => byDay.get(d) ?? []);
  const startH = Math.max(0, Math.min(7, ...all.map(i => Math.floor(minutesOf(i.startAt, zone) / 60))));
  const endH = Math.min(24, Math.max(21, ...all.map(i => Math.ceil(Math.min(24 * 60, minutesOf(i.startAt, zone) + (Date.parse(i.endAt) - Date.parse(i.startAt)) / 60000) / 60))));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const height = hours.length * HOUR;
  const cols = 'grid grid-cols-[3.75rem_repeat(7,minmax(0,1fr))]';

  return (
    <div role="region" aria-label="Lưới lịch theo giờ" className="overflow-x-auto">
      <div className="min-w-[48rem]">
        <div className={cn(cols, 'border-b border-border bg-card')}>
          <div />
          {days.map((d, i) => {
            const today = d === todayIso;
            return (
              <Link key={d} href={dayHref(d)} className={cn('flex flex-col items-center gap-0.5 border-l border-border/60 py-2 no-underline', today && 'shadow-[inset_0_3px_0_#fcc100]')}>
                <span className="text-xs font-semibold text-muted-foreground">{WEEKDAY[i]}</span>
                <span className={cn('grid size-9 place-items-center rounded-full text-base font-bold tabular-nums', today ? 'bg-[#fcc100] text-black' : 'text-foreground')}>{Number(d.slice(8, 10))}</span>
              </Link>
            );
          })}
        </div>
        <div className={cn(cols, 'bg-card')}>
          <div className="relative" style={{ height }}>
            {hours.map((h, i) => i > 0 && (
              <span key={h} className="absolute -translate-y-1/2 pr-2 text-right text-xs tabular-nums text-muted-foreground" style={{ top: i * HOUR, right: 0 }}>{String(h).padStart(2, '0')}:00</span>
            ))}
          </div>
          {days.map(d => {
            const today = d === todayIso;
            return (
              <div key={d} className="relative border-l border-border/60" style={{ height, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR - 1}px, var(--border) ${HOUR - 1}px, var(--border) ${HOUR}px)` }}>
                {(byDay.get(d) ?? []).map(item => {
                  const look = describe(item);
                  const start = minutesOf(item.startAt, zone);
                  const length = Math.max(25, (Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
                  const top = (start - startH * 60) / 60 * HOUR;
                  return (
                    <Link key={item.id} href={'/app/lich/buoi/' + item.id} title={`${hhmm(item.startAt, zone)} · ${look.title} · ${look.status}`}
                      className={cn('absolute inset-x-1 overflow-hidden rounded-md border px-2 py-1.5 text-left text-xs leading-snug no-underline hover:z-10 hover:shadow-md', look.tone, look.today && 'ring-2 ring-[#fcc100]')}
                      style={{ top, height: Math.max(34, length / 60 * HOUR - 2) }}>
                      <span className="block font-bold tabular-nums">{hhmm(item.startAt, zone)} · {look.status}</span>
                      <span className="block truncate font-semibold">{look.title}</span>
                    </Link>
                  );
                })}
                {today && now >= startH * 60 && now <= endH * 60 && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: (now - startH * 60) / 60 * HOUR }}>
                    <span className="-ml-1 size-2 rounded-full bg-red-500" /><span className="h-px flex-1 bg-red-500" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Month overview: six weeks, sessions as compact chips; a day number opens that week. */
export function MonthGrid({ days, month, byDay, zone, todayIso, describe, dayHref }: {
  days: string[]; month: string; byDay: Map<string, Occurrence[]>; zone: string; todayIso: string; describe: Describe; dayHref: (day: string) => string;
}) {
  return (
    <div role="region" aria-label="Lịch theo tháng" className="overflow-x-auto">
      <div className="min-w-[40rem]">
        <div className="grid grid-cols-7 border-b border-border bg-card text-center text-xs font-semibold text-muted-foreground">
          {WEEKDAY.map(w => <div key={w} className="py-2">{w}</div>)}
        </div>
        <ul role="list" className="grid grid-cols-7 bg-card">
          {days.map(d => {
            const inMonth = d.slice(0, 7) === month;
            const today = d === todayIso;
            const list = byDay.get(d) ?? [];
            return (
              <li key={d} className={cn('min-h-28 min-w-0 border-b border-l border-border/60 p-1', !inMonth && 'bg-muted/30')}>
                <Link href={dayHref(d)} aria-label={`Xem tuần của ngày ${d}`}
                  className={cn('mb-1 grid size-7 place-items-center rounded-full text-sm font-bold tabular-nums no-underline', today ? 'bg-[#fcc100] text-black' : inMonth ? 'text-foreground' : 'text-muted-foreground')}>{Number(d.slice(8, 10))}</Link>
                <div className="space-y-0.5">
                  {list.slice(0, 3).map(item => {
                    const look = describe(item);
                    return (
                      <Link key={item.id} href={'/app/lich/buoi/' + item.id} title={`${look.title} · ${look.status}`}
                        className={cn('block truncate rounded px-1.5 py-1 text-xs font-semibold no-underline', look.tone)}>
                        {hhmm(item.startAt, zone)} {look.title}
                      </Link>
                    );
                  })}
                  {list.length > 3 && <Link href={dayHref(d)} className="block px-1 text-xs font-semibold text-muted-foreground no-underline hover:underline">+{list.length - 3} buổi nữa</Link>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
