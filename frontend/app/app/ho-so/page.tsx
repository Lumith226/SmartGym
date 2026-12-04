import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Mail, UserRound } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { requireProfile, AuthUnavailable } from '../../auth/session';
import { ProfileForm, LogoutButton } from '../../auth/forms';
import { ChangePasswordForm } from './change-password-form';

export const metadata = { title: 'Hồ sơ — SmartGym' };

export default async function ProfilePage() {
  const profile = await requireProfile('/app/ho-so');
  if (!profile) return <AuthUnavailable retry="/app/ho-so" />;

  return (
    <div className="mx-auto grid max-w-[1120px] gap-6">
      <header className="grid justify-items-start gap-3 border-b-2 border-border pb-5">
        <Link href="/app" className="inline-flex min-h-10 items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Về tổng quan
        </Link>
        <div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">Hồ sơ của bạn</h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">Quản lý thông tin tài khoản và bảo mật SmartGym.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="min-w-0 border-t-4 border-t-[#fcc100] p-5 sm:p-6">
          <span className="grid size-12 place-items-center bg-muted text-foreground">
            <UserRound className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 break-words font-display text-xl font-extrabold uppercase tracking-tight">{profile.displayName}</h2>
          <div className="mt-4 grid gap-2 border-t border-border pt-4 text-sm">
            <p className="flex min-w-0 items-start gap-2 text-muted-foreground">
              <Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="wrap-anywhere">{profile.email}</span>
            </p>
            {profile.emailVerified && (
              <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
                Email đã xác minh
              </p>
            )}
            <p className="text-muted-foreground">Múi giờ: <span className="font-medium text-foreground">{profile.timeZone.replace(/_/g, ' ')}</span></p>
          </div>
          <div className="mt-5 border-t border-border pt-4"><LogoutButton /></div>
        </Card>

        <div className="grid gap-5">
          <Card className="min-w-0 p-5 sm:p-6">
            <h2 className="font-display text-lg font-extrabold uppercase tracking-tight">Thông tin cá nhân</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Cập nhật tên hiển thị và múi giờ dùng cho lịch tập.</p>
            <ProfileForm displayName={profile.displayName} timeZone={profile.timeZone} />
          </Card>

          <Card className="min-w-0 p-5 sm:p-6">
            <h2 className="font-display text-lg font-extrabold uppercase tracking-tight">Đổi mật khẩu</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Sau khi đổi, bạn vẫn đăng nhập trên thiết bị này; các thiết bị khác sẽ phải đăng nhập lại.</p>
            <ChangePasswordForm />
          </Card>
        </div>
      </div>
    </div>
  );
}
