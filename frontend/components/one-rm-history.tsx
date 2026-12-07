'use client';
import { useState } from 'react';
import { useResource } from '../app/workout/shared';
import type { Log } from '../app/progress/types';

const day = (instant: string) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(instant));

/** Picks an exercise already trained with weight and hands its strongest recent set to the 1RM calculator. */
export function OneRmHistory({ onPick }: { onPick: (weightKg: number, reps: number) => void }) {
  const { data, error } = useResource<{ items: Log[] }>('progress/logs?limit=100');
  const [id, setId] = useState('');
  const best = new Map<string, { name: string; weight: number; reps: number; at: string; score: number }>();
  for (const log of data?.items ?? []) {
    for (const set of log.sets) {
      // The estimate is only usable for loaded sets of at most 10 repetitions.
      if (!set.weightKg || !set.repetitions || set.repetitions > 10) continue;
      const score = set.weightKg * (1 + set.repetitions / 30);
      if (score > (best.get(set.exerciseId)?.score ?? 0)) best.set(set.exerciseId, { name: set.exerciseNameVi, weight: set.weightKg, reps: set.repetitions, at: log.performedAt, score });
    }
  }
  const picked = best.get(id);
  if (error) return <p className="text-xs text-muted-foreground">Chưa tải được buổi đã tập, bạn vẫn có thể nhập tay.</p>;
  if (!data) return <p role="status" className="text-xs text-muted-foreground">Đang tải buổi đã tập…</p>;
  if (!best.size) return <p className="text-xs text-muted-foreground">Chưa có hiệp tạ nào từ 10 lần trở xuống trong các buổi đã tập, hãy nhập tay.</p>;
  return (
    <div className="space-y-1.5 text-xs">
      <label className="block space-y-1.5 font-semibold text-muted-foreground">
        Lấy từ bài đã tập
        <select value={id} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          onChange={e => { setId(e.target.value); const next = best.get(e.target.value); if (next) onPick(next.weight, next.reps); }}>
          <option value="">Chọn bài…</option>
          {[...best].sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi')).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}
        </select>
      </label>
      {picked && <p className="text-muted-foreground">Hiệp tốt nhất: {String(picked.weight).replace('.', ',')} kg × {picked.reps} lần, ngày {day(picked.at)}.</p>}
    </div>
  );
}
