'use client';

import { PoseBadge } from '../pose-badge';
import * as React from 'react';
import { Check, Dumbbell, Plus, Search } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { imageOf, type PlannerDay } from './schedule-utils';
import type { ExerciseDefaults } from './use-program-editor';
import { FIELD } from './ui';

export function ExercisePicker({ days, focused, exercises, muscleLabels, defaults, onDefaults, onToggle, poseLinks = {} }: {
  poseLinks?: Record<string, string>;
  days: PlannerDay[];
  focused: number;
  exercises: ExerciseCard[];
  muscleLabels: Record<string, string>;
  defaults: ExerciseDefaults;
  onDefaults: (next: ExerciseDefaults) => void;
  onToggle: (card: ExerciseCard) => void;
}) {
  const [query, setQuery] = React.useState('');
  const [muscle, setMuscle] = React.useState('');
  const day = days[focused];
  const muscles = React.useMemo(() => [...new Set(exercises.flatMap(e => e.primaryMuscleIds ?? []))]
    .filter(m => muscleLabels[m]).sort((a, b) => muscleLabels[a].localeCompare(muscleLabels[b], 'vi')), [exercises, muscleLabels]);
  const q = query.trim().toLowerCase();
  const shown = exercises.filter(e => (!q || `${e.nameVi} ${e.nameEn ?? ''}`.toLowerCase().includes(q)) && (!muscle || (e.primaryMuscleIds ?? []).includes(muscle)));
  const inDay = new Set(day?.exercises.map(x => x.exerciseId));
  const small = 'h-8 rounded-md border border-border bg-background px-1.5 text-center font-mono text-foreground';
  return (
    <section id="thu-vien-bai-tap" aria-labelledby="exercise-picker-title" className="scroll-mt-24 overflow-hidden rounded-lg border border-border bg-card lg:sticky lg:top-20">
      <div className="space-y-1 border-b border-border px-4 py-3">
        <h2 id="exercise-picker-title" className="text-base font-bold text-foreground">Thư viện bài tập</h2>
        <p className="text-xs text-muted-foreground">Thêm vào <strong className="text-foreground">{day?.fullLabel}</strong> · {inDay.size} bài đã chọn</p>
      </div>
      <div className="p-3">
        <div className="relative mb-2">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm bài tập..." aria-label="Tìm bài tập" className={cn(FIELD, 'pl-8')} />
        </div>
        {muscles.length > 0 && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {[['', 'Tất cả'] as const, ...muscles.map(m => [m, muscleLabels[m]] as const)].map(([id, label]) => (
              <button key={id || 'all'} type="button" aria-pressed={muscle === id} onClick={() => setMuscle(id)}
                className={cn('h-7 shrink-0 cursor-pointer rounded-full border px-3 text-[11px] font-semibold transition-colors',
                  muscle === id ? 'border-[#fcc100] bg-[#fcc100] text-black' : 'border-border bg-background text-muted-foreground hover:text-foreground')}>
                {label}
              </button>
            ))}
          </div>
        )}
        <details className="my-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium">Thông số mặc định khi thêm bài</summary>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <input type="number" min={1} max={30} aria-label="Số hiệp" value={defaults.sets} onChange={e => onDefaults({ ...defaults, sets: +e.target.value })} className={cn(small, 'w-12')} />
          <span>hiệp ×</span>
          <input type="number" min={1} max={600} aria-label="Số lần hoặc giây" value={defaults.target} onChange={e => onDefaults({ ...defaults, target: +e.target.value })} className={cn(small, 'w-14')} />
          <select aria-label="Đơn vị mục tiêu" value={defaults.mode} onChange={e => onDefaults({ ...defaults, mode: e.target.value as ExerciseDefaults['mode'] })} className="h-8 rounded-md border border-border bg-background px-1 text-foreground">
            <option value="reps">lần</option>
            <option value="seconds">giây</option>
          </select>
          <span>· nghỉ</span>
          <input type="number" min={0} max={600} aria-label="Nghỉ (giây)" value={defaults.rest} onChange={e => onDefaults({ ...defaults, rest: +e.target.value })} className={cn(small, 'w-14')} />
          <span>giây</span>
        </div>
        </details>
        <div role="group" aria-label="Kết quả tìm bài tập" tabIndex={0} className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border lg:max-h-[min(44vh,28rem)]">
          {shown.map(ex => {
            const added = inDay.has(ex.id), img = imageOf(ex);
            return (
              <button key={ex.id} type="button" aria-pressed={added} onClick={() => onToggle(ex)}
                className={cn('flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left focus-visible:-outline-offset-2',
                  added ? 'bg-[#fcc100]/10 hover:bg-[#fcc100]/20' : 'hover:bg-muted/60')}>
                <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded border border-border bg-white">
                  {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Dumbbell size={16} aria-hidden="true" className="text-neutral-600" />}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{ex.nameVi}{Object.hasOwn(poseLinks, ex.id) && <span className="ml-2 align-middle"><PoseBadge /></span>}</span>
                <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded', added ? 'bg-[#fcc100] text-black' : 'text-muted-foreground')}>
                  {added ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                </span>
              </button>
            );
          })}
          {shown.length === 0 && <p className="px-3 py-6 text-center text-xs text-muted-foreground">Không có bài phù hợp.</p>}
        </div>
      </div>
    </section>
  );
}
