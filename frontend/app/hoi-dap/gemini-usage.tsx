'use client';
import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { cn } from '../../lib/utils';

export type GeminiUsage = {
  enabled: true;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  perMinuteLimit: number;
  resetsAt: string;
};

/** Shared daily Gemini quota; reloaded when `version` changes (after each answer). Undefined when unknown. */
export function useGeminiUsage(active: boolean, version: number) {
  const [usage, setUsage] = useState<GeminiUsage>();
  useEffect(() => {
    if (!active) { setUsage(undefined); return; }
    const controller = new AbortController();
    fetch('/api/v1/chat/usage', { credentials: 'same-origin', signal: controller.signal })
      .then(async res => {
        const data = res.ok ? await res.json() : undefined;
        setUsage(data?.enabled === true ? data : undefined);
      })
      .catch(() => { if (!controller.signal.aborted) setUsage(undefined); });
    return () => controller.abort();
  }, [active, version]);
  return usage;
}

const resetTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function GeminiUsageChip({ usage }: { usage?: GeminiUsage }) {
  if (!usage) return null;
  const left = usage.remainingToday, low = left <= Math.max(5, usage.dailyLimit * 0.1);
  return (
    <span
      title={`Hạn mức Gemini dùng chung cho cả hệ thống: đã dùng ${usage.usedToday}/${usage.dailyLimit} lượt gọi hôm nay, tối đa ${usage.perMinuteLimit} lượt/phút. Một câu trả lời có thể dùng nhiều lượt. Đặt lại lúc ${resetTime(usage.resetsAt)}.`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs tabular-nums',
        left === 0 ? 'border-destructive/40 bg-destructive/10 text-destructive'
          : low ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            : 'border-border text-muted-foreground',
      )}
    >
      <Gauge aria-hidden="true" className="size-3.5" />
      {left === 0 ? `Hết lượt hôm nay · đặt lại ${resetTime(usage.resetsAt)}` : `Còn ~${left}/${usage.dailyLimit} lượt hôm nay`}
    </span>
  );
}

export function quotaExhaustedMessage(usage?: GeminiUsage) {
  return usage && usage.remainingToday === 0
    ? `Gemini đã hết lượt dùng hôm nay (${usage.dailyLimit} lượt, dùng chung cho cả hệ thống). Hạn mức đặt lại lúc ${resetTime(usage.resetsAt)}; trong lúc chờ bạn có thể chọn Ollama local.`
    : undefined;
}
