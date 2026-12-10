import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Compact header of the user's program pages (new plan, editing a saved plan): back link, name, figures,
 * weekly progress and the page's actions.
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
  return (
    <div className="w-full p-2.5">
      <nav aria-label="Đường dẫn" className="mb-3 text-xs text-muted-foreground">
        <Link href={back.href} className="text-muted-foreground no-underline hover:text-foreground">{back.label}</Link> <span aria-hidden="true">›</span> {typeof title === 'string' ? title : 'Kế hoạch'}
      </nav>
      <header className="pt-4 text-center">
        {badges && <div className="mb-2 flex flex-wrap items-center justify-center gap-2">{badges}</div>}
        <h1 className="text-4xl leading-[1.2] font-bold break-words text-balance text-foreground">{title}</h1>
        {stats.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{stats.map((s, i) => <span key={s.label}>{i > 0 && ' · '}{s.label}: <b className="text-foreground">{s.value}</b></span>)}</p>}
      </header>
      <div className="mt-3 space-y-2 text-center">
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        {progress && progress.total > 0 && <p className="text-sm">Tuần này: <strong>{progress.done}/{progress.total}</strong> buổi đã tập</p>}
        {actions && <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
