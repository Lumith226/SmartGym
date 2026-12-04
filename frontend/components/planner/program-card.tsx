import Link from 'next/link';
import { ArrowUpRight, Dumbbell } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type ProgramCardBadge = { label: ReactNode; tone?: 'dark' | 'accent' | 'success' | 'muted' };

const tones: Record<NonNullable<ProgramCardBadge['tone']>, string> = {
  dark: 'bg-black/70 text-white',
  accent: 'bg-[#fcc100] text-black',
  success: 'bg-emerald-600 text-white',
  muted: 'bg-white/85 text-neutral-700',
};

/**
 * One card for every program on the plans pages: library templates, featured ones and the
 * user's own plans share the same cover, badges, title and footer.
 */
export function ProgramCard({ href, title, subtitle, cover, badges = [], meta, detail, action = 'Xem', highlight, compact }: {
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
  if (compact) {
    return (
      <Link href={href} className="group grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card p-3 text-foreground no-underline hover:border-foreground/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58300] sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:p-3.5">
        <span className="grid aspect-square place-items-center overflow-hidden rounded-md border border-border bg-white">
          {cover ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Dumbbell size={20} className="text-neutral-500" aria-hidden="true" />}
        </span>
        <span className="min-w-0 space-y-1">
          <span className="block font-semibold leading-snug group-hover:underline">{title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {badges.map((badge, i) => <span key={i} className={cn(
              badge.tone === 'accent' && 'font-semibold text-[#8a6500] dark:text-[#fcc100]',
              badge.tone === 'success' && 'font-semibold text-emerald-700 dark:text-emerald-400',
            )}>{badge.label}</span>)}
            <span>{meta}</span>
            {detail && <span>{detail}</span>}
          </span>
          {subtitle && !detail && <span className="line-clamp-1 text-xs text-muted-foreground">{subtitle}</span>}
        </span>
        <ArrowUpRight size={15} aria-hidden="true" className="text-muted-foreground" />
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border bg-card text-left no-underline transition-shadow hover:border-[#fcc100] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58300]',
        highlight ? 'border-[#fcc100]/70' : 'border-border',
      )}
    >
      <div className="relative flex aspect-[2/1] w-full items-start overflow-hidden border-b border-border bg-gradient-to-br from-white to-stone-100 p-3">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-2 transition-transform duration-300 motion-safe:group-hover:scale-105" />
        ) : (
          <Dumbbell size={28} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[#8a6500]" />
        )}
        <div className="relative z-10 flex flex-wrap items-center gap-1.5">
          {badges.map((b, i) => (
            <span key={i} className={cn('rounded px-2 py-0.5 text-[11px] font-semibold', tones[b.tone ?? 'dark'])}>
              {b.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="space-y-1.5">
          <h3 className="line-clamp-2 text-lg font-bold text-foreground group-hover:text-[#8a6500] dark:group-hover:text-[#fcc100]">{title}</h3>
          {subtitle && <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="space-y-1.5 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between gap-2 tabular-nums text-[11px] text-muted-foreground">
            <span className="truncate">{meta}</span>
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#8a6500] dark:text-[#fcc100]">{action} <ArrowUpRight size={13} aria-hidden="true" /></span>
          </div>
          {detail && <p className="truncate text-[11px] text-muted-foreground">{detail}</p>}
        </div>
      </div>
    </Link>
  );
}
