import Link from 'next/link';
import { AccountForm } from '../../auth/forms';
import { safeReturnPath } from '../../auth/navigation';

export const metadata = { title: 'Tạo tài khoản — SmartGym' };

export default async function Register({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeReturnPath((await searchParams).next);
  const loginHref = '/dang-nhap?next=' + encodeURIComponent(next);
  return (
    <div className="space-y-6">
      {/* Switcher Tab Đăng nhập / Tạo tài khoản */}
      <div className="grid grid-cols-2 rounded-xl border border-border bg-muted/60 p-1">
        <Link
          href={loginHref}
          className="flex items-center justify-center rounded-lg py-2 text-xs font-medium text-muted-foreground hover:text-foreground no-underline transition-colors"
        >
          Đăng nhập
        </Link>
        <Link
          href={'/dang-ky?next=' + encodeURIComponent(next)}
          aria-current="page"
          className="flex items-center justify-center rounded-lg bg-card py-2 text-xs font-semibold text-foreground shadow-xs no-underline"
        >
          Tạo tài khoản
        </Link>
      </div>

      <div className="space-y-1">
        <h1 className="m-0 text-3xl font-bold tracking-tight text-foreground">
          Đăng ký tài khoản
        </h1>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          Tạo tài khoản để khám phá bài tập, lưu kế hoạch và theo dõi tiến độ của bạn.
        </p>
      </div>

      <AccountForm kind="register" next={next} />

      <p className="m-0 text-center text-xs text-muted-foreground pt-2">
        Đã có tài khoản?{' '}
        <Link
          href={loginHref}
          className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
        >
          Đăng nhập ngay
        </Link>
      </p>
    </div>
  );
}
