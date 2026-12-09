import { requireProfile, AuthUnavailable } from '../../auth/session';
import { Calendar } from '../../workout/calendar';
import { range, todayIn, validZone } from '../../workout/time';

export const metadata = { title: 'Lịch tập — SmartGym' };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireProfile('/app/lich');
  if (!profile) return <AuthUnavailable retry="/app/lich" />;
  const query = await searchParams;
  const zone =
    typeof query.zone === 'string' && validZone(query.zone)
      ? query.zone
      : validZone(profile.timeZone)
        ? profile.timeZone
        : 'Asia/Bangkok';
  const today = todayIn(zone);
  let date =
    typeof query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : today;
  try {
    range(date, zone);
  } catch {
    date = today;
  }
  const cursor = (v: unknown) =>
    typeof v === 'string' && /^[A-Za-z0-9_-]{1,1024}$/.test(v) ? v : undefined;
  const uuid = (v: unknown) =>
    typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)
      ? v
      : undefined;

  return (
    <div className="workout w-full p-3">
      <Calendar
        zone={zone}
        date={date}
        view={query.view === 'agenda' ? 'agenda' : query.view === 'month' ? 'month' : 'week'}
        cursor={cursor(query.cursor)}
        scheduleCursor={cursor(query.scheduleCursor)}
        planId={uuid(query.planId)}
        scheduleId={uuid(query.scheduleId)}
      />
    </div>
  );
}
