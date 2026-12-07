import Link from 'next/link';
import { ChevronRight, Dumbbell, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { cn } from '../../lib/utils';

export type ProgramCardBadge = { label: ReactNode; tone?: 'dark' | 'accent' | 'success' | 'muted' };

/**
 * Raycast Store + Linear Integrations inspired program card:
 * - No verbose explanation copy; crisp visual hierarchy + structured metrics
 */
export function ProgramCard({
  href,
  title,
  cover,
  badges = [],
  meta,
  detail,
  highlight,
  compact,
}: {
  href: string;
  title: string;
  subtitle?: string;
  cover?: string;
  badges?: ProgramCardBadge[];
  meta: ReactNode;
  detail?: ReactNode;
  action?: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  const statusBadges = badges.filter(
    (b): b is ProgramCardBadge & { tone: 'accent' | 'success' } =>
      b.tone === 'accent' || b.tone === 'success',
  );
  const infoBadges = badges.filter((b) => b.tone !== 'accent' && b.tone !== 'success');
  const specParts: ReactNode[] = [
    ...infoBadges.map((b) => b.label),
    ...(detail ? [detail] : []),
  ].filter(Boolean);

  // Raycast Store / Linear horizontal directory card
  if (compact) {
    return (
      <Link
        href={href}
        className="group relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-border/80 bg-card/90 p-3.5 text-foreground no-underline transition-all duration-200 hover:border-foreground/25 hover:bg-card hover:shadow-[0_6px_20px_-8px_rgba(0,0,0,0.14)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58300] dark:border-white/[0.08] dark:bg-[#141416] dark:hover:border-white/[0.18] dark:hover:bg-[#19191d] dark:hover:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.65)]"
      >
        {/* Icon / Thumbnail */}
        <span className="relative z-10 grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-black/[0.06] bg-stone-100/90 dark:border-white/[0.1] dark:bg-white/90">
          {cover ? (
            <img
              src={cover}
              alt=""
              loading="lazy"
              className="h-full w-full object-contain p-0.5 transition-transform duration-300 ease-out group-hover:scale-105 dark:brightness-95"
            />
          ) : (
            <Dumbbell size={18} className="text-neutral-500" aria-hidden="true" />
          )}
        </span>

        {/* Left: Title + single clean spec line */}
        <span className="relative z-10 min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[14px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
              {title}
            </span>
            {statusBadges.map((badge, i) => (
              <span
                key={i}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none',
                  badge.tone === 'success'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-[#fcc100]/20 text-[#8a6500] dark:bg-[#fcc100]/15 dark:text-[#fcc100]',
                )}
              >
                {badge.tone === 'success' && (
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                )}
                {badge.label}
              </span>
            ))}
          </span>

          {specParts.length > 0 && (
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              {specParts.map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && (
                    <span aria-hidden="true" className="text-muted-foreground/45">
                      ·
                    </span>
                  )}
                  <span className="truncate">{part}</span>
                </Fragment>
              ))}
            </span>
          )}
        </span>

        {/* Right: Structured monospace metric pill + sliding chevron */}
        <span className="relative z-10 flex shrink-0 items-center gap-2">
          <span className="hidden rounded-md border border-border/70 bg-muted/50 px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-foreground/75 transition-colors group-hover:border-border group-hover:text-foreground sm:inline-flex dark:border-white/[0.07] dark:bg-white/[0.04] dark:group-hover:border-white/[0.14]">
            {meta}
          </span>
          <ChevronRight
            size={15}
            aria-hidden="true"
            className="text-muted-foreground/60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground"
          />
        </span>
      </Link>
    );
  }

  // Raycast Store Featured / Spotlight Card (compact depth, no bloated image stretch)
  return (
    <Link
      href={href}
      className={cn(
        'group relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-4 text-left no-underline transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58300] sm:p-5',
        'bg-gradient-to-b from-white to-[#faf8f4] hover:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.14)] dark:from-[#1c1c20] dark:to-[#131316] dark:hover:shadow-[0_16px_36px_-10px_rgba(0,0,0,0.75)]',
        highlight
          ? 'border-[#fcc100]/45 hover:border-[#fcc100]/80'
          : 'border-border/90 hover:border-foreground/25 dark:border-white/[0.09] dark:hover:border-white/[0.22]',
      )}
    >
      {/* Top subtle highlight sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent dark:via-white/20"
      />

      {/* Top row: thumbnail + status badge */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-black/[0.06] bg-stone-100/90 shadow-xs dark:border-white/[0.12] dark:bg-white/95">
          {cover ? (
            <img
              src={cover}
              alt=""
              loading="lazy"
              className="h-full w-full object-contain p-1 transition-transform duration-300 ease-out group-hover:scale-105 dark:brightness-95"
            />
          ) : (
            <Dumbbell size={20} className="text-[#8a6500]" aria-hidden="true" />
          )}
        </span>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {statusBadges.map((b, i) => (
            <span
              key={i}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none',
                b.tone === 'success'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-[#fcc100]/20 text-[#8a6500] dark:bg-[#fcc100]/15 dark:text-[#fcc100]',
              )}
            >
              {b.tone === 'accent' && <Sparkles size={11} aria-hidden="true" />}
              {b.tone === 'success' && (
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              )}
              {b.label}
            </span>
          ))}
        </div>
      </div>

      {/* Title + clean spec row */}
      <div className="relative z-10 space-y-1.5">
        <h3 className="line-clamp-2 font-display text-[16px] font-bold leading-snug tracking-[-0.015em] text-foreground">
          {title}
        </h3>
        {specParts.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {specParts.map((part, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <span aria-hidden="true" className="text-muted-foreground/45">
                    ·
                  </span>
                )}
                <span>{part}</span>
              </Fragment>
            ))}
          </p>
        )}
      </div>

      {/* Bottom hairline metrics footer */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-t border-border/60 pt-3 dark:border-white/[0.07]">
        <span className="font-mono text-[11px] font-medium tabular-nums text-foreground/75">
          {meta}
        </span>
        <ChevronRight
          size={15}
          aria-hidden="true"
          className="text-muted-foreground/60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground"
        />
      </div>
    </Link>
  );
}
