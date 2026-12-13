'use client';

import * as React from 'react';
import Link from 'next/link';
import { Images } from 'lucide-react';
import { cmsPanel } from '../../cms-design';

type Template = { id: string; title: string; focus?: string; lifecycle: string; coverImageUrl?: string | null; coverMediaId?: string | null; schedule?: unknown };

function firstImage(schedule: unknown, images: Record<string, string>) {
  if (!Array.isArray(schedule)) return undefined;
  for (const day of schedule) for (const exercise of (day as { exercises?: { exerciseId?: string }[] })?.exercises ?? []) {
    const url = exercise.exerciseId && images[exercise.exerciseId];
    if (url) return url;
  }
  return undefined;
}

export function ProgramCovers({ images }: { images: Record<string, string> }) {
  const [items, setItems] = React.useState<Template[]>();
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    void fetch('/api/v1/admin/program-templates', { credentials: 'same-origin', cache: 'no-store' })
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setItems(data.items ?? data))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p role="alert" className="text-sm text-destructive">Không tải được danh sách lộ trình.</p>;
  if (!items) return <p role="status" className="text-sm text-muted-foreground">Đang tải…</p>;
  return (
    <div className={cmsPanel + ' p-3'}>
      <ul aria-label="Ảnh bìa lộ trình" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {items.map(item => {
          const shown = item.coverImageUrl || firstImage(item.schedule, images);
          return (
          <li key={item.id} className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="grid aspect-[16/10] place-items-center bg-muted/40">
              {shown
                ? <img src={shown} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                : <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground"><Images aria-hidden="true" className="size-6" />Chưa có ảnh bìa</span>}
            </div>
            <div className="space-y-1 p-3 text-sm">
              <p className="truncate font-semibold">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.coverMediaId ? 'Từ thư viện Media' : item.coverImageUrl ? 'Đường dẫn ngoài' : shown ? 'Lấy ảnh bài tập đầu tiên' : 'Các bài trong lộ trình chưa có ảnh'}</p>
              <Link href={`/admin/lo-trinh-mau?sua=${encodeURIComponent(item.id)}`} className="text-xs font-medium text-primary hover:underline">Sửa lộ trình để đổi ảnh bìa</Link>
            </div>
          </li>
        ); })}
      </ul>
    </div>
  );
}
