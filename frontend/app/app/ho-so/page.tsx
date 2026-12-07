import { BadgeCheck, Mail, UserRound } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { PAGE, PageHeader } from '../../../components/ui/page-kit';
import { requireProfile, AuthUnavailable } from '../../auth/session';
import { ProfileForm, LogoutButton } from '../../auth/forms';
import { ChangePasswordForm } from './change-password-form';
import { DeleteAccountForm } from './delete-account-form';
import { VerifyEmailPrompt } from './verify-email-banner';

export const metadata = { title: 'Hồ sơ — SmartGym' };

// Same page header and card headings as the other account pages (Tiến độ, Thông báo).
export default async function ProfilePage() {
  const profile = await requireProfile('/app/ho-so');
  if (!profile) return <AuthUnavailable retry="/app/ho-so" />;

  return (
    <div className="pb-12">
      <PageHeader back={{ href: '/app', label: 'Tài khoản' }} title="Hồ sơ"
        description="Quản lý thông tin tài khoản và bảo mật SmartGym." />

      <div className={`${PAGE} grid items-start gap-5 pt-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]`}>
        <Card className="min-w-0 p-5 sm:p-6">
          <span className="grid size-12 place-items-center rounded-full bg-muted text-foreground">
            <UserRound className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 break-words text-xl font-bold tracking-tight">{profile.displayName}</h2>
          <div className="mt-4 grid gap-2 border-t border-border pt-4 text-sm">
            <p className="flex min-w-0 items-start gap-2 text-muted-foreground">
              <Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="wrap-anywhere">{profile.email}</span>
            </p>
            {profile.emailVerified ? (
              <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
                Email đã xác minh
              </p>
            ) : (
              <VerifyEmailPrompt email={profile.email} />
            )}
            <p className="text-muted-foreground">Múi giờ: <span className="font-medium text-foreground">{profile.timeZone.replace(/_/g, ' ')}</span></p>
          </div>
          <div className="mt-5 border-t border-border pt-4"><LogoutButton /></div>
        </Card>

        <div className="grid gap-5">
          <Card className="min-w-0 p-5 sm:p-6">
            <h2 className="text-lg font-bold tracking-tight">Thông tin cá nhân</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Cập nhật tên hiển thị và múi giờ dùng cho lịch tập.</p>
            <ProfileForm displayName={profile.displayName} timeZone={profile.timeZone} />
          </Card>

          <Card className="min-w-0 p-5 sm:p-6">
            <h2 className="text-lg font-bold tracking-tight">Đổi mật khẩu</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Sau khi đổi, bạn vẫn đăng nhập trên thiết bị này; các thiết bị khác sẽ phải đăng nhập lại.</p>
            <ChangePasswordForm />
          </Card>

          <Card className="min-w-0 border-destructive/30 p-5 sm:p-6">
            <h2 className="text-lg font-bold tracking-tight">Xóa tài khoản</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Xóa tài khoản và toàn bộ dữ liệu tập luyện của bạn khỏi SmartGym.</p>
            <DeleteAccountForm email={profile.email} />
          </Card>
        </div>
      </div>
    </div>
  );
}
