import Link from 'next/link';
import { Plus, Settings } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { requireProfile, AuthUnavailable } from '../auth/session';
import { todayIn, validZone } from '../workout/time';
import { OverviewClient } from './overview-client';
import { readExercisePoseLinks } from '../exercise-pose';

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return `${WEEKDAYS[wd]}, ${d} tháng ${m}`;
}

export const metadata = { title: 'Tổng quan — SmartGym' };

export default async function Account() {
  const profile = await requireProfile('/app');
  if (!profile) return <AuthUnavailable retry="/app" />;

  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  const today = todayIn(zone);
  const now = new Date().toISOString();
  const isAdmin = profile.roles.includes('ADMIN');
  const poseLinks: Record<string, string> = await readExercisePoseLinks().catch(() => ({}));

  return (
    <div className="w-full pb-6">
      <header className="flex flex-wrap items-end justify-between gap-3 bg-muted px-4 pt-8 pb-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{longDate(today)}</p>
          <h1 className="font-display text-4xl leading-tight font-bold text-foreground uppercase sm:text-5xl">Chào {profile.displayName}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button asChild variant="outline" size="sm" className="h-11 gap-1.5 sm:h-9">
              <Link href="/admin"><Settings size={15} aria-hidden="true" /><span>Quản trị</span></Link>
            </Button>
          )}
          <Button asChild size="sm" className="h-11 gap-1.5 sm:h-9">
            <Link href="/ke-hoach-tap"><Plus size={15} aria-hidden="true" /><span>Bắt đầu tập</span></Link>
          </Button>
        </div>
      </header>
      <div className="p-3">
        <OverviewClient zone={zone} today={today} now={now} isAdmin={isAdmin} poseLinks={poseLinks} />
      </div>
    </div>
  );
}
