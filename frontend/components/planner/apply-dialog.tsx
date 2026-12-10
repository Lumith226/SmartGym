'use client';

import * as React from 'react';
import Link from 'next/link';
import { Temporal } from '@js-temporal/polyfill';
import { CalendarPlus, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { addDays, vietnameseDate, WEEK } from './schedule-utils';
import { Button, FIELD, Notice } from '../ui/page-kit';

/**
 * Puts a saved program in the calendar: start date and time; it runs `weeks` weeks. `onApply`
 * resolves with an error message, or null when the program was applied.
 */
export function ApplyDialog({ open, onClose, name, weekdays, weeks, todayIso, onApply, title = 'Áp dụng vào lịch', onWeeksChange, onNameChange, nameError, submitLabel = 'Áp dụng vào lịch' }: {
  title?: string;
  /** When set, the duration is editable here (template flow). */
  /** When set, the program name is editable here (template flow). */
  onNameChange?: (name: string) => void;
  nameError?: string | null;
  onWeeksChange?: (weeks: number) => void;
  submitLabel?: string;
  open: boolean;
  onClose: () => void;
  name: string;
  weekdays: number[];
  weeks: number;
  todayIso: string;
  onApply: (startDate: string, startLocalTime: string) => Promise<string | null>;
}) {
  const [startDate, setStartDate] = React.useState(todayIso);
  const [time, setTime] = React.useState('18:00');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const opener = React.useRef<HTMLElement | null>(null);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate);
  const end = validDate ? addDays(startDate, weeks * 7 - 1) : '';
  const startWeekday = validDate ? Temporal.PlainDate.from(startDate).dayOfWeek : null;
  const first = startWeekday !== null && weekdays.length > 0
    ? addDays(startDate, Math.min(...weekdays.map(weekday => (weekday - startWeekday + 7) % 7)))
    : '';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setError(await onApply(startDate, time));
    } catch {
      setError('Không thể xếp lịch lúc này. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto p-5 sm:p-6"
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setError(null);
          setStartDate(date => date < todayIso ? todayIso : date);
        }}
        onCloseAutoFocus={e => {
          if (opener.current?.isConnected) {
            e.preventDefault();
            opener.current.focus();
          }
        }}
        onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}
        onInteractOutside={e => { if (busy) e.preventDefault(); }}>
        <div className="space-y-2 border-b border-border pb-4 pr-8">
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription className="break-words">{name}</DialogDescription>
        </div>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-semibold">
              <span className="block text-muted-foreground">Bắt đầu từ ngày</span>
              <input type="date" required disabled={busy} min={todayIso} value={startDate} onChange={e => setStartDate(e.target.value)} className={FIELD} />
            </label>
            <label className="space-y-1.5 text-xs font-semibold">
              <span className="block text-muted-foreground">Giờ tập mỗi buổi</span>
              <input type="time" required disabled={busy} value={time} onChange={e => setTime(e.target.value)} className={FIELD} />
            </label>
          </div>
          {onNameChange && (
            <label className="block space-y-1.5 text-xs font-semibold">
              <span className="block text-muted-foreground">Tên kế hoạch của bạn</span>
              <input type="text" maxLength={60} required disabled={busy} value={name} onChange={e => onNameChange(e.target.value)} className={FIELD} />
              {nameError && <span role="alert" className="block text-destructive">{nameError}</span>}
            </label>
          )}
          {onWeeksChange && (
            <label className="block space-y-1.5 text-xs font-semibold">
              <span className="block text-muted-foreground">Thời lượng kế hoạch (tuần)</span>
              <input type="number" inputMode="numeric" min={1} max={52} required disabled={busy} value={weeks} data-no-spin
                onChange={e => onWeeksChange(Math.max(1, Math.min(52, Math.round(Number(e.target.value)) || 1)))} className={FIELD} />
            </label>
          )}
          <dl className="divide-y divide-border rounded-lg border border-border bg-muted/30 px-3 text-sm">
            <div className="grid grid-cols-[auto_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Ngày tập</dt>
              <dd className="text-right font-medium text-foreground">
                {WEEK.filter((_, index) => weekdays.includes(index + 1)).map(day => day.shortLabel).join(', ')}
              </dd>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Tần suất</dt>
              <dd className="text-right font-medium text-foreground">{weekdays.length} buổi/tuần · {weeks} tuần</dd>
            </div>
            {first && <div className="grid grid-cols-[auto_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Buổi đầu tiên</dt>
              <dd className="text-right font-medium text-foreground">{vietnameseDate(first)}{time && ` · ${time}`}</dd>
            </div>}
            {end && <div className="grid grid-cols-[auto_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Kết thúc</dt>
              <dd className="text-right font-medium text-foreground">{vietnameseDate(end)}</dd>
            </div>}
          </dl>
          {error && (
            <Notice tone="error" className="text-xs">
              <p role="alert" className="font-semibold">{error}</p>
              <Link href="/app/lich" className="mt-1.5 inline-block font-bold underline">Mở Lịch tập</Link>
            </Notice>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" onClick={onClose} disabled={busy}>Hủy</Button>
            <Button type="submit" variant="primary" disabled={busy || weekdays.length === 0 || Boolean(nameError)}>
              {busy ? <><Loader2 size={15} className="animate-spin" /> Đang xếp lịch...</> : <><CalendarPlus size={15} /> {submitLabel}</>}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
