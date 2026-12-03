'use client';

import Link from 'next/link';
import { Button } from '../../components/ui/button';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="mx-auto max-w-lg rounded-2xl border border-border bg-card p-6 text-center shadow-card sm:p-8">
      <h1 className="text-xl font-semibold text-foreground">Chưa tải được dữ liệu tài khoản</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Kết nối tới máy chủ tạm thời gián đoạn. Bạn có thể thử tải lại hoặc quay về trang chủ.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={reset}>
          Thử lại
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">Về trang chủ</Link>
        </Button>
      </div>
    </section>
  );
}
