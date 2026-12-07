'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ArrowRight, Camera, X } from 'lucide-react';
import { type ExerciseCard } from '../catalog';
import { ExerciseBlueprintArt } from '../../components/exercise-blueprint-art';
import { DIFFICULTY_LEVELS, WORKOUT_TYPES } from './exercise-library-constants';

interface ExercisePreviewModalProps {
  exercise: ExerciseCard;
  poseId?: string;
  onClose: () => void;
}

export function ExercisePreviewModal({ exercise, poseId, onClose }: ExercisePreviewModalProps) {
  const imageUrl = exercise.media?.find(m => m.kind === 'IMAGE')?.url;
  const diff = DIFFICULTY_LEVELS.find(d => d.id === exercise.difficulty);
  const isEasy = (exercise.difficulty ?? 2) <= 2;
  const closeRef = useRef<HTMLButtonElement>(null);
  // Move focus into the dialog, keep Tab inside it and hand focus back to the card on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="previewModalTitle"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={e => {
        if (e.key !== 'Tab') return;
        const items = [...e.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')];
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[10px] border border-border bg-card text-foreground shadow-2xl">
        {/* Close button */}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ"
          className="absolute right-4 top-4 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] border border-border bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* Boostcamp 2-Column Preview Header */}
          <div className="grid gap-5 sm:grid-cols-[144px_minmax(0,1fr)] sm:items-center">
            <div className="aspect-square w-32 overflow-hidden rounded-[8px] border border-border bg-muted/60 select-none sm:w-full">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={exercise.nameVi}
                  className="h-full w-full object-cover"
                />
              ) : (
                <ExerciseBlueprintArt
                  exerciseId={exercise.slug || exercise.id}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                {exercise.workoutType && (
                  <span className="rounded-[4px] bg-[#fcc100]/15 px-2 py-0.5 tabular-nums text-[10px] font-semibold text-[#8a6500] dark:text-[#fcc100]">
                    {WORKOUT_TYPES.find(t => t.id === exercise.workoutType)?.label.replace(/ \(.*\)$/, '') ?? exercise.workoutType}
                  </span>
                )}
                <span
                  className={
                    isEasy
                      ? 'rounded-[4px] bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400'
                      : 'rounded-[4px] bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground'
                  }
                >
                  {diff?.text || 'CẤP II'}
                </span>
                {poseId && (
                  <span className="rounded-[4px] bg-emerald-500/15 px-2 py-0.5 tabular-nums text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    AI POSE
                  </span>
                )}
              </div>

              <h2
                id="previewModalTitle"
                className="mt-2 text-xl font-bold text-foreground sm:text-2xl"
              >
                {exercise.nameVi}
              </h2>
              {(exercise.nameEn || exercise.slug) && (
                <p className="mt-0.5 tabular-nums text-xs text-muted-foreground">
                  {exercise.nameEn || exercise.slug}
                </p>
              )}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">{exercise.summary}</p>

          {!!exercise.instructions?.length && (
            <div className="space-y-2.5 border-t border-border pt-4">
              <h3 className="tabular-nums text-xs font-semibold text-muted-foreground">
                Cách thực hiện
              </h3>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground/90 marker:tabular-nums marker:font-bold marker:text-[#f97316]">
                {exercise.instructions.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Clean Boostcamp Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-6 py-3.5">
          <span className="text-xs text-muted-foreground">
            Nhấn{' '}
            <kbd className="rounded border border-border bg-card px-1.5 py-0.5 tabular-nums text-[10px] text-foreground">
              ESC
            </kbd>{' '}
            để đóng
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {poseId && (
              <Link
                href={'/app/tap-ai?exercise=' + encodeURIComponent(poseId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground no-underline transition-colors hover:bg-muted"
              >
                <Camera size={14} aria-hidden="true" />
                <span>Tập trong Phòng tập AI</span>
              </Link>
            )}
            <Link
              href={`/bai-tap/${exercise.slug || exercise.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#fcc100] px-4 text-xs font-semibold text-black no-underline transition-colors hover:bg-[#ffd429]"
            >
              <span>Xem trang đầy đủ</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
