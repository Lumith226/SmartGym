import Link from 'next/link';
import { Camera, Plus, Settings, UserRound } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { requireProfile, AuthUnavailable } from '../auth/session';
import { NotificationBadge } from '../notifications/views';
import { todayIn, validZone } from '../workout/time';
import { OverviewClient } from './overview-client';

export const metadata = { title: 'Tổng quan — SmartGym' };

export default async function Account() {
  const profile = await requireProfile('/app');
  if (!profile) return <AuthUnavailable retry="/app" />;

  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  const today = todayIn(zone);
  const now = new Date().toISOString();
  const isAdmin = profile.roles.includes('ADMIN');

  return (
    <div className="w-full pb-20">
      {/* ─── BAND 1: BOOSTCAMP #1A1A1A TOP HERO ─── */}
      <div className="w-full border-b border-border bg-card/80 dark:bg-[#1a1a1a]">
        <header className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 pt-8 pb-8 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-10">
          <div className="min-w-0">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
              KHÔNG GIAN TẬP LUYỆN · {today}
            </span>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Xin chào, {profile.displayName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <NotificationBadge />
            {isAdmin && (
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link href="/admin">
                  <Settings size={14} aria-hidden="true" />
                  <span>Quản trị</span>
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/app/ho-so">
                <UserRound size={14} aria-hidden="true" />
                <span>Hồ sơ</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/app/nhat-ky/moi">
                <Plus size={14} aria-hidden="true" />
                <span>Ghi buổi tập</span>
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5 bg-[#fcc100] text-black hover:bg-[#ffd429]">
              <Link href="/app/tap-ai">
                <Camera size={14} aria-hidden="true" />
                <span>Phòng tập AI</span>
              </Link>
            </Button>
          </div>
        </header>
      </div>

      {/* ─── BAND 2: BOOSTCAMP BODY CONTAINER ─── */}
      <div className="mx-auto max-w-[1240px] px-4 pt-8 sm:px-6 lg:px-10">
        <OverviewClient zone={zone} today={today} now={now} isAdmin={isAdmin} />
      </div>
    </div>
  );
}
