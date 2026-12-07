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
    <div className="w-full pb-20">
      <div className="w-full border-b border-border bg-card/60 dark:bg-[#141413]">
        <header className="mx-auto flex max-w-[1240px] flex-wrap items-end justify-between gap-4 px-4 pt-8 pb-7 sm:px-6 lg:px-10">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{longDate(today)}</p>
            <h1 className="mt-1 font-display text-3xl font-black tracking-[-0.02em] text-foreground text-balance sm:text-4xl">
              Chào {profile.displayName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button asChild variant="outline" size="sm" className="h-11 gap-1.5 sm:h-9">
                <Link href="/admin">
                  <Settings size={15} aria-hidden="true" />
                  <span>Quản trị</span>
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="h-11 gap-1.5 sm:h-9">
              <Link href="/ke-hoach-tap">
                <Plus size={15} aria-hidden="true" />
                <span>Bắt đầu tập</span>
              </Link>
            </Button>
          </div>
        </header>
      </div>

      {/* ─── BAND 2: BOOSTCAMP BODY CONTAINER ─── */}
      <div className="mx-auto max-w-[1240px] px-4 pt-6 sm:px-6 lg:px-10">
        <OverviewClient zone={zone} today={today} now={now} isAdmin={isAdmin} poseLinks={poseLinks} />
      </div>
    </div>
  );
}
