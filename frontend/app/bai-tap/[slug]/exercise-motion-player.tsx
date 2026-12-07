'use client';

import * as React from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '../../../lib/utils';

export type MotionFrame = {
  url: string;
  altText?: string;
  label: string;
};

const SPEEDS = [
  { id: 'slow', label: '0.75×', ms: 1800 },
  { id: 'normal', label: '1×', ms: 1200 },
  { id: 'fast', label: '1.5×', ms: 750 },
] as const;

type SpeedId = (typeof SPEEDS)[number]['id'];

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Smoothly crossfades between start & peak RepDB frames right inside the Hero card. */
export function ExerciseHeroVisual({
  frames,
  nameVi,
}: {
  frames: MotionFrame[];
  nameVi: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    if (reducedMotion || frames.length < 2) return;
    const id = window.setInterval(() => {
      setActive(prev => (prev + 1) % frames.length);
    }, 1300);
    return () => window.clearInterval(id);
  }, [reducedMotion, frames.length]);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[8px] border border-border bg-white md:aspect-auto md:h-full md:min-h-[220px] dark:bg-zinc-100">
      {frames.map((frame, idx) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={frame.url}
          src={frame.url}
          alt={frame.altText || nameVi}
          className={cn(
            'absolute inset-0 h-full w-full object-contain p-2 transition-opacity duration-500 ease-in-out',
            idx === active ? 'opacity-100' : 'opacity-0',
          )}
        />
      ))}
    </div>
  );
}

/** Interactive 2-phase motion demo + synced keyframe thumbnails for the exercise detail page. */
export function ExerciseMotionGallery({
  frames,
  nameVi,
}: {
  frames: MotionFrame[];
  nameVi: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [playing, setPlaying] = React.useState(true);
  const [speed, setSpeed] = React.useState<SpeedId>('normal');
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  const intervalMs = SPEEDS.find(s => s.id === speed)?.ms ?? 1200;

  React.useEffect(() => {
    if (!playing || frames.length < 2) return;
    const id = window.setInterval(() => {
      setActive(prev => (prev + 1) % frames.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, intervalMs, frames.length]);

  const current = frames[active] ?? frames[0];

  return (
    <section
      aria-labelledby="exercise-images"
      className="overflow-hidden rounded-[10px] border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h2 id="exercise-images" className="text-base font-bold tracking-tight text-foreground">
            Minh họa chuyển động
          </h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {current?.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-muted/70 p-0.5" role="group" aria-label="Tốc độ minh họa">
            {SPEEDS.map(s => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSpeed(s.id)}
                className={cn(
                  'cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                  speed === s.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPlaying(p => !p)}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          >
            {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{playing ? 'Tạm dừng' : 'Phát'}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] sm:items-center">
        {/* Large animated 512x512 stage */}
        <div className="relative aspect-square w-full overflow-hidden rounded-[8px] border border-border bg-white dark:bg-zinc-100">
          {frames.map((frame, idx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={frame.url}
              src={frame.url}
              alt={frame.altText || nameVi}
              className={cn(
                'absolute inset-0 h-full w-full object-contain p-3 transition-opacity duration-500 ease-in-out',
                idx === active ? 'opacity-100' : 'opacity-0',
              )}
            />
          ))}
        </div>

        {/* Interactive keyframe steps */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
          {frames.map((frame, idx) => {
            const isCurrent = idx === active;
            return (
              <button
                key={frame.url}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setActive(idx);
                }}
                className={cn(
                  'group flex cursor-pointer items-center gap-3 rounded-[8px] border p-2.5 text-left transition-all',
                  isCurrent
                    ? 'border-[#fcc100] bg-[#fcc100]/10 shadow-xs'
                    : 'border-border bg-background hover:border-foreground/30',
                )}
              >
                <div className="size-16 shrink-0 overflow-hidden rounded-[6px] border border-border/60 bg-white p-1 dark:bg-zinc-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={frame.url}
                    alt={frame.altText || frame.label}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Bước {idx + 1}
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold text-foreground">
                    {frame.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
