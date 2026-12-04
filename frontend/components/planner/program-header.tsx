import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { PAGE } from './ui';

/**
 * Top band of every program page (template preview, new plan, saved plan): back link, badges,
 * title, summary, overview figures, weekly progress and the page's actions.
 */
export function ProgramHeader({ back, badges, title, subtitle, stats = [], progress, actions }: {
  back: { href: string; label: string };
  badges?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  stats?: { label: string; value: ReactNode }[];
  progress?: { done: number; total: number };
  actions?: ReactNode;
}) {
  const pct = progress && progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  return (
    <div className={`${PAGE} pt-5 sm:pt-7`}>
      <header className="flex flex-col gap-4 border-b border-border pb-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <Link href={back.href} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9c7200] no-underline hover:underline dark:text-[#fcc100]">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{back.label}</span>
          </Link>
          {badges && <div className="flex flex-wrap items-center gap-2">{badges}</div>}
          <h1 className="break-words text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
          {subtitle && <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">{subtitle}</p>}
          {stats.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-sm">
              {stats.map(s => (
                <div key={s.label}>
                  <dt className="text-xs text-muted-foreground">{s.label}</dt>
                  <dd className="font-semibold text-foreground">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {progress && progress.total > 0 && (
            <div className="max-w-md space-y-1.5 pt-1">
              <p className="text-xs text-muted-foreground">
                Trong 7 ngày gần đây: <strong className="text-foreground">{progress.done}/{progress.total}</strong> bài có nhật ký
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Bài có nhật ký trong 7 ngày">
                <div className="h-full rounded-full bg-[#fcc100] transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5 xl:max-w-[40%] xl:justify-end">{actions}</div>}
      </header>
    </div>
  );
}
