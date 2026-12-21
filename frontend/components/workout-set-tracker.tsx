'use client';

import * as React from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { cn } from '../lib/utils';

function formatRestTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WorkoutSetTracker({
  levelSets,
  restSeconds,
}: {
  levelSets: [number, number, number];
  restSeconds?: number;
}) {
  const restDuration = restSeconds ?? 0;
  const [currentLevel, setCurrentLevel] = React.useState<0 | 1 | 2>(0);
  const totalSets = levelSets[currentLevel];
  const [completedSets, setCompletedSets] = React.useState(0);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [timeLeft, setTimeLeft] = React.useState(restDuration);

  React.useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (timerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 1) {
            setTimerRunning(false);
            return restDuration;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timerRunning, timeLeft, restDuration]);

  const toggleSet = (idx: number) => {
    if (idx < completedSets) {
      setCompletedSets(idx);
    } else {
      setCompletedSets(idx + 1);
      setTimeLeft(restDuration);
      setTimerRunning(restDuration > 0);
    }
  };

  const resetAll = () => {
    setCompletedSets(0);
    setTimerRunning(false);
    setTimeLeft(restDuration);
  };

  const toggleTimer = () => {
    if (restDuration <= 0) return;
    if (!timerRunning && timeLeft <= 0) {
      setTimeLeft(restDuration);
    }
    setTimerRunning(v => !v);
  };

  const gridCols = totalSets <= 3 ? 'grid-cols-3' : totalSets === 4 ? 'grid-cols-4' : 'grid-cols-5';

  return (
    <div className="space-y-4">
      {/* Header + Progress Count */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight text-foreground">
          {restDuration > 0 ? 'Đếm hiệp và nghỉ' : 'Đếm hiệp'}
        </h2>
        <span className="rounded-[4px] bg-muted px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-foreground">
          {completedSets}/{totalSets} hiệp
        </span>
      </div>

      {/* Segmented Control: Cấp I / II / III */}
      <div
        role="tablist"
        aria-label="Chọn cấp độ hiệp"
        className="grid grid-cols-3 gap-1 rounded-[6px] border border-border bg-muted/70 p-1"
      >
        {(['I', 'II', 'III'] as const).map((lvl, idx) => {
          const active = currentLevel === idx;
          return (
            <button
              key={lvl}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCurrentLevel(idx as 0 | 1 | 2);
                setCompletedSets(0);
                setTimerRunning(false);
                setTimeLeft(restDuration);
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-[4px] px-2 py-1.5 text-center transition-all',
                active
                  ? 'bg-card text-foreground shadow-xs ring-1 ring-border dark:bg-[#242423] dark:text-primary-ink'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="text-xs font-bold leading-tight">Cấp {lvl}</span>
              <span className="mt-0.5 font-mono text-[12px] tabular-nums opacity-75">
                {levelSets[idx]} hiệp
              </span>
            </button>
          );
        })}
      </div>

      {/* Set Checkboxes Grid */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          Chạm vào từng hiệp sau khi hoàn thành:
        </p>
        <div className={cn('grid gap-2', gridCols)}>
          {Array.from({ length: totalSets }).map((_, idx) => {
            const done = idx < completedSets;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => toggleSet(idx)}
                aria-pressed={done}
                aria-label={`Hiệp ${idx + 1}`}
                className={cn(
                  'flex h-11 cursor-pointer items-center justify-center rounded-[6px] border font-mono text-sm font-bold tabular-nums transition-all active:scale-[0.97]',
                  done
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'border-border bg-background text-foreground hover:border-primary/70 hover:bg-muted/50',
                )}
              >
                {done ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recessed Rest Timer & Controls Footer Box */}
      <div className="rounded-[8px] border border-border bg-muted/40 p-3.5 dark:bg-white/[0.03]">
        {restDuration > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                {timerRunning ? 'Đang nghỉ giữa hiệp' : 'Nghỉ giữa hiệp'}
              </span>
              <span
                className={cn(
                  'mt-0.5 block font-display text-2xl font-black leading-none tabular-nums',
                  timerRunning ? 'text-[#b58400] dark:text-primary-ink' : 'text-foreground',
                )}
              >
                {formatRestTime(timeLeft)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTimer}
                className={cn(
                  'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] px-3 text-xs font-semibold transition-colors',
                  timerRunning
                    ? 'border border-border bg-card text-foreground hover:bg-muted'
                    : 'bg-primary text-primary-foreground hover:bg-primary/85',
                )}
              >
                {timerRunning ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                <span>{timerRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
              </button>
              <button
                type="button"
                onClick={resetAll}
                title="Đặt lại hiệp và đồng hồ nghỉ"
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-[4px] border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">Không cần nghỉ giữa hiệp</span>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
