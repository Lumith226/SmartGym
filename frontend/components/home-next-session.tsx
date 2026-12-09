'use client';

import Link from 'next/link';
import { Temporal } from '@js-temporal/polyfill';
import { Play } from 'lucide-react';
import { useUpcoming } from '../app/app/overview-client';
import { splitPlanName } from '../app/workout/calendar';
import { addDays, localInstant } from '../app/workout/time';

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];

/** Next scheduled workout for a signed-in member; renders nothing without one. */
export function HomeNextSession({ zone, today }: { zone: string; today: string }) {
  const { data } = useUpcoming(localInstant(today + 'T00:00', zone).toString());
  const next = data?.items[0];
  if (!next) return null;
  const at = Temporal.Instant.from(next.startAt).toZonedDateTimeISO(zone);
  const date = at.toPlainDate().toString();
  const when = date === today ? 'Hôm nay' : date === addDays(today, 1) ? 'Ngày mai' : `${WEEKDAYS[at.dayOfWeek - 1]} ${at.day}/${at.month}`;
  const minutes = Math.round((Date.parse(next.endAt) - Date.parse(next.startAt)) / 60000);
  const name = splitPlanName(next.planName);
  const started = ['STARTED', 'PAUSED'].includes(next.session?.status ?? '');
  return (
    <section aria-label="Buổi tiếp theo" className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-primary bg-muted px-5 py-4 sm:px-8">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">Buổi tiếp theo · {when}, {at.toPlainTime().toString().slice(0, 5)}{minutes > 0 ? `, ${minutes} phút` : ''}</p>
        <h2 className="font-display text-3xl leading-tight font-bold text-foreground uppercase">{name.day.replace(/^(T[2-7]|CN): /, '')}</h2>
        {name.program && <p className="text-sm text-muted-foreground">Thuộc kế hoạch {name.program} · {next.plannedExercises.length} bài</p>}
      </div>
      <Link href={'/app/lich/buoi/' + next.id + (started || date === today ? '?tap=1' : '')}
        className="inline-flex h-11 items-center gap-2 bg-primary px-5 font-display text-xl text-primary-foreground uppercase no-underline hover:bg-primary/85">
        <Play size={16} className="fill-current" aria-hidden="true" />
        {started ? 'Tiếp tục buổi tập' : date === today ? 'Bắt đầu buổi tập' : 'Xem buổi tập'}
      </Link>
    </section>
  );
}
