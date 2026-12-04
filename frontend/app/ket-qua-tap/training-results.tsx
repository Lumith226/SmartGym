'use client';

import Link from 'next/link';
import { AlertCircle, Camera, ChevronRight, FileVideo } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, ButtonLink, EmptyState, Loading, PAGE, StatRow } from '../../components/ui/page-kit';
import { message, workout } from '../workout/api';
import type { Log } from '../progress/types';

type Page = { items: Log[]; nextCursor: string | null };

const day = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric' });
const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
export const FORM_LABEL: Record<string, { label: string; tone: 'success' | 'muted' }> = {
  ASSESSED: { label: 'Đã nhận xét tư thế', tone: 'success' },
  INSUFFICIENT_EVIDENCE: { label: 'Chưa đủ dữ liệu tư thế', tone: 'muted' },
  UNSUPPORTED: { label: 'Chỉ đếm rep', tone: 'muted' },
};
export const repsOf = (log: Log) => log.aiSummary?.repCount ?? log.sets.reduce((sum, set) => sum + (set.repetitions ?? 0), 0);
export const nameOf = (log: Log) => log.sets[0]?.exerciseNameVi ?? 'Bài tập';

/** Every AI session is saved to the log by itself (ADR 0034); this page lists them from the server. */
export function TrainingResults() {
  const [items, setItems] = useState<Log[]>();
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async (after: string | null, signal?: AbortSignal) => {
    setPending(true);
    try {
      const { data } = await workout<Page>('progress/logs?source=AI&limit=30' + (after ? '&cursor=' + after : ''), { signal });
      setItems(prev => (after ? [...(prev ?? []), ...data.items] : data.items));
      setCursor(data.nextCursor);
      setError(undefined);
    } catch (e) {
      if (!signal?.aborted) setError(e);
    } finally {
      if (!signal?.aborted) setPending(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(null, controller.signal);
    return () => controller.abort();
  }, [load, attempt]);

  const stats = useMemo(() => {
    if (!items) return null;
    const weekAgo = Date.now() - 7 * 864e5;
    const week = items.filter(log => Date.parse(log.performedAt) >= weekAgo);
    return [
      { label: 'Buổi tập AI', value: items.length + (cursor ? '+' : '') },
      { label: cursor ? 'Số lần lặp đã tải' : 'Tổng số lần lặp', value: items.reduce((sum, log) => sum + repsOf(log), 0).toLocaleString('vi-VN') },
      { label: cursor ? 'Buổi đã tải trong 7 ngày' : '7 ngày qua', value: week.length, unit: 'buổi' },
    ];
  }, [items, cursor]);

  return (
    <div className={PAGE + ' space-y-5 pt-6 pb-12'}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-foreground">Kết quả tập</h1>
        </div>
        <ButtonLink href="/app/tap-ai" variant="primary"><Camera size={16} aria-hidden="true" />Tập với AI</ButtonLink>
      </div>

      {error && !items ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <AlertCircle size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <p role="alert" className="mt-3 font-semibold text-foreground">{message(error)}</p>
          <button type="button" onClick={() => setAttempt(x => x + 1)} className="mt-4 inline-flex h-11 cursor-pointer items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted">Thử tải lại</button>
        </div>
      ) : !items ? (
        <Loading>Đang tải kết quả tập...</Loading>
      ) : !items.length ? (
        <EmptyState title="Chưa có buổi tập AI nào" action={<ButtonLink href="/app/tap-ai" variant="primary">Mở phòng tập AI</ButtonLink>}>
          Bật camera hoặc chọn video, tập vài rep rồi dừng. Kết quả sẽ xuất hiện ở đây.
        </EmptyState>
      ) : (
        <>
          {stats && <StatRow items={stats} />}
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Các buổi tập AI">
            {items.map(log => {
              const ai = log.aiSummary;
              const form = FORM_LABEL[ai?.formStatus ?? 'UNSUPPORTED'];
              const errors = ai?.labels?.filter(label => label.kind === 'error').length ?? 0;
              const at = new Date(log.performedAt);
              return (
                <li key={log.id}>
                  <Link href={'/ket-qua-tap/' + log.id} className="flex min-h-16 items-center gap-4 px-4 py-3 no-underline hover:bg-muted/60 sm:px-5">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary-ink">
                      {ai?.source === 'VIDEO' ? <FileVideo size={18} /> : <Camera size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{nameOf(log)}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="first-letter:uppercase">{day.format(at)}, {time.format(at)}</span>
                        <Badge tone={form.tone}>{form.label}</Badge>
                        {errors > 0 && <span>{errors} lỗi tư thế</span>}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-display text-2xl font-black leading-none tabular-nums text-foreground">{repsOf(log)}</span>
                      <span className="text-xs text-muted-foreground">rep</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {error && <p role="alert" className="text-sm text-destructive">{message(error)}</p>}
          {cursor && (
            <div className="text-center">
              <button type="button" disabled={pending} onClick={() => void load(cursor)} className="inline-flex h-11 cursor-pointer items-center rounded-md border border-border px-5 text-sm font-semibold hover:bg-muted disabled:opacity-50">
                {pending ? 'Đang tải...' : 'Xem thêm'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
