'use client';

import * as React from 'react';
import { cms, type Page } from '../cms';
import { cn } from '../../../lib/utils';
import { AddExerciseMedia } from '../add-exercise-media';

type Media = { id: string; data: Record<string, unknown> };

function Tile({ media, selected, onPick }: { media: Media; selected: boolean; onPick: () => void }) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const [url, setUrl] = React.useState('');
  const upload = String(media.data.uploadId ?? '');
  React.useEffect(() => {
    const node = ref.current;
    if (!node || !upload) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void cms<{ url: string }>('/media-uploads/' + encodeURIComponent(upload) + '/preview', { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) setUrl(result.data.url); }).catch(() => {});
    }, { rootMargin: '80px' });
    observer.observe(node);
    return () => { observer.disconnect(); controller.abort(); };
  }, [upload]);
  const name = String(media.data.altText ?? media.id);
  return (
    <button ref={ref} type="button" onClick={onPick} aria-pressed={selected} title={name}
      className={cn('overflow-hidden rounded-lg border bg-muted/40 text-left', selected ? 'border-primary ring-2 ring-primary' : 'border-border hover:border-primary/60')}>
      <span className="grid aspect-[16/10] place-items-center">
        {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : <span className="text-xs text-muted-foreground">Đang tải…</span>}
      </span>
      <span className="block truncate px-2 py-1 text-[11px]">{name}</span>
    </button>
  );
}

/** Picks a cover from published, rights-approved library images. */
export function CoverPicker({ mediaId, legacyUrl, onChange }: { mediaId: string; legacyUrl: string; onChange: (id: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<Media[]>();
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!open || items) return;
    const all: Media[] = [];
    void (async () => {
      let cursor: string | null = null;
      do {
        const { data }: { data: Page<Media> } = await cms('/content/media?status=PUBLISHED&kind=IMAGE&limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
        all.push(...data.items.filter(item => item.data.rightsStatus === 'APPROVED'));
        cursor = data.nextCursor;
      } while (cursor);
      setItems(all);
    })().catch(() => setFailed(true));
  }, [open, items]);

  return (
    <div className="space-y-2 sm:col-span-2">
      <span className="block text-xs font-semibold text-foreground">Ảnh bìa</span>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">
          {mediaId ? `Đã chọn từ thư viện: ${items?.find(item => item.id === mediaId)?.data.altText ?? mediaId}`
            : legacyUrl ? 'Đang dùng ảnh từ đường dẫn ngoài (chưa qua thư viện).' : 'Chưa chọn ảnh bìa.'}
        </span>
        <button type="button" onClick={() => setOpen(value => !value)} className="h-8 rounded-md border border-border px-3 hover:bg-accent">
          {open ? 'Đóng thư viện' : 'Chọn từ thư viện'}
        </button>
        <AddExerciseMedia disabled={false} imageOnly label="Tải ảnh mới" title="Tải ảnh bìa mới" attachLabel="Dùng làm ảnh bìa"
          hint="Ảnh được thêm vào thư viện Media và chọn làm ảnh bìa. Lưu lộ trình để giữ lại."
          onAdded={(id, description) => { setItems(list => list && [...list, { id, data: { altText: description, rightsStatus: 'APPROVED' } }]); onChange(id); }} />
        {(mediaId || legacyUrl) && <button type="button" onClick={() => onChange('')} className="h-8 rounded-md border border-border px-3 text-destructive hover:bg-destructive/10">Bỏ ảnh bìa</button>}
      </div>
      {open && (failed ? <p role="alert" className="text-xs text-destructive">Không tải được thư viện ảnh.</p>
        : !items ? <p role="status" className="text-xs text-muted-foreground">Đang tải thư viện…</p>
        : !items.length ? <p className="text-xs text-muted-foreground">Chưa có ảnh nào đã công bố và được duyệt quyền sử dụng.</p>
        : <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-4">
          {items.map(item => <Tile key={item.id} media={item} selected={item.id === mediaId} onPick={() => { onChange(item.id); setOpen(false); }} />)}
        </div>)}
    </div>
  );
}
