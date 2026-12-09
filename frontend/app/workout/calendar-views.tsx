'use client';

import Link from 'next/link';
import { cn } from '../../lib/utils';
import type { Occurrence } from './api';
import { localValue } from './time';

export type EventLook = { title: string; tone: string; status: string; today: boolean };
type Describe = (item: Occurrence) => EventLook;

const WEEKDAY = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hhmm = (instant: string, zone: string) => localValue(instant, zone).slice(11, 16);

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
                  className={cn('mb-1 grid size-7 place-items-center rounded-full text-sm font-bold tabular-nums no-underline', today ? 'bg-primary text-primary-foreground' : inMonth ? 'text-foreground' : 'text-muted-foreground')}>{Number(d.slice(8, 10))}</Link>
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
