'use client';

import Link from 'next/link';
import { Button } from '../../components/ui/button';

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="mx-auto my-12 max-w-lg rounded-2xl border border-border bg-card p-6 text-center shadow-card sm:p-8">
      <h1 className="text-xl font-semibold text-foreground">Không thể tải phân hệ quản trị</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Đã có lỗi xảy ra khi tải dữ liệu CMS. Vui lòng thử lại hoặc quay về tổng quan quản trị.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={reset}>
          Thử lại
        </Button>
        <Button asChild variant="secondary">
          <Link href="/admin">Về tổng quan CMS</Link>
        </Button>
      </div>
    </section>
  );
}
