import { requireProfile, AuthUnavailable } from '../../auth/session';
import { Calendar } from '../../workout/calendar';
import { range, todayIn, validZone } from '../../workout/time';
import { ButtonLink, PAGE } from '../../../components/ui/page-kit';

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
    <div className={`${PAGE} workout pb-12 pt-6 sm:pt-8`}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Lịch tập</h1>
        <nav aria-label="Điều hướng lịch tập" className="flex flex-wrap gap-1">
          <ButtonLink variant="ghost" href="/ke-hoach-tap">Kế hoạch tập</ButtonLink>
          <ButtonLink variant="ghost" href="/app/thong-bao">Thông báo</ButtonLink>
        </nav>
      </header>
      <Calendar
        zone={zone}
        date={date}
        view={query.view === 'agenda' ? 'agenda' : 'week'}
        cursor={cursor(query.cursor)}
        scheduleCursor={cursor(query.scheduleCursor)}
        planId={uuid(query.planId)}
        scheduleId={uuid(query.scheduleId)}
      />
    </div>
  );
}
