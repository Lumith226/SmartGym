'use client';

import * as React from 'react';
import { ChevronRight, ListChecks } from 'lucide-react';
import { cn } from '../lib/utils';

export type RepLogEntry = {
  n: number;
  /** Seconds into the video, or since the camera analysis began. */
  time: number;
  usable: boolean;
  errors: { name: string; fix: string }[];
};

export const formatRepTime = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export function RepLog({ entries, sourceLabel, open, onOpenChange, onSeek, docked, emptyText, className }: {
  entries: RepLogEntry[];
  /** Which kind of analysis produced the rows. */
  sourceLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Absent for the camera, where there is nothing to seek in. */
  onSeek?: (seconds: number) => void;
  /** Fills the studio's side column instead of floating over the video. */
  docked?: boolean;
  emptyText: string;
  className?: string;
}) {
  const [errorsOnly, setErrorsOnly] = React.useState(false);
  const wrong = entries.filter(entry => entry.usable && entry.errors.length > 0).length;
  const right = entries.filter(entry => entry.usable && entry.errors.length === 0).length;
  const shown = entries.filter(entry => !errorsOnly || entry.errors.length > 0).reverse();

  if (!open) return (
    <button type="button" onClick={() => onOpenChange(true)}
      className={cn('absolute right-3 top-[7.5rem] z-20 inline-flex h-10 cursor-pointer items-center gap-2 px-3 text-xs font-semibold sm:right-5 sm:top-[76px]', className)}>
      <ListChecks size={15} aria-hidden="true" />
      {entries.length} lần{wrong > 0 && <span className="text-rose-400">· {wrong} lỗi</span>}
      <span className="sr-only">Mở nhật ký tập</span>
    </button>
  );

  return (
    <aside aria-label="Nhật ký tập" data-pose-sheet={docked ? undefined : ''}
      className={cn('flex flex-col overflow-hidden', docked ? 'min-h-0 flex-1' : 'absolute inset-x-3 bottom-[calc(var(--pose-bottom,11rem)_+_0.5rem)] z-20 max-h-[30%] sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[76px] sm:max-h-[calc(100%-13rem)] sm:w-72', className)}>
      <div className="space-y-2 border-b border-white/10 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <div><strong className="block font-display text-2xl font-bold uppercase leading-none">Nhật ký tập</strong><span className="text-[12px] text-muted-foreground">{sourceLabel}</span></div>
          <button type="button" onClick={() => onOpenChange(false)} aria-label="Thu gọn nhật ký tập"
            className="grid size-8 cursor-pointer place-items-center hover:bg-white/10"><ChevronRight size={15} /></button>
        </div>
        <p className="flex gap-4 text-sm font-semibold tabular-nums">
          <span className="text-emerald-400">✓ {right} đúng</span>
          <span className="text-rose-400">✕ {wrong} cần sửa</span>
        </p>
        <div className="flex gap-1 text-xs">
          {([[false, 'Tất cả'], [true, 'Chỉ lỗi']] as const).map(([value, label]) => (
            <button key={label} type="button" aria-pressed={errorsOnly === value} onClick={() => setErrorsOnly(value)}
              className={cn('cursor-pointer px-3 py-1.5', errorsOnly === value ? 'bg-white/15 font-semibold' : 'text-muted-foreground hover:bg-white/10')}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="px-3 py-3 text-xs text-muted-foreground">
          {entries.length === 0 ? emptyText : 'Không có lượt nào bị lỗi.'}
        </p>
      ) : (
        <ol className="min-h-0 flex-1 overflow-y-auto text-xs [scrollbar-width:thin]">
          {shown.map(entry => {
            const bad = entry.usable && entry.errors.length > 0;
            const body = <>
              <span className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                <span>
                  <span className={bad ? 'text-rose-400' : entry.usable ? 'text-emerald-400' : 'text-muted-foreground'}>{bad ? '✕' : entry.usable ? '✓' : '?'}</span>
                  {' '}Lần {entry.n}{!bad && <span className="font-normal text-muted-foreground"> · {entry.usable ? 'Đúng' : 'Chưa đủ dữ liệu'}</span>}
                </span>
                <span className="tabular-nums text-muted-foreground">{formatRepTime(entry.time)}</span>
              </span>
              {bad && entry.errors.map(error => (
                <span key={error.name} className="mt-1 block">
                  <span className="block text-rose-300">{error.name}</span>
                  <span className="block text-muted-foreground">→ {error.fix}</span>
                </span>
              ))}
            </>;
            const style = cn('block w-full border-b border-white/10 px-3 py-2 text-left', bad && 'bg-rose-500/15');
            return (
              <li key={entry.n} className="pose-row-in">
                {onSeek
                  ? <button type="button" className={cn(style, 'cursor-pointer hover:bg-white/10')} onClick={() => onSeek(entry.time)}>{body}</button>
                  : <div className={style}>{body}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
