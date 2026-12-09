import { CONTENT_WIDTH } from '../layout-width';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/utils';

import { Button as UiButton, type ButtonProps } from './button';
import { Badge as UiBadge } from './badge';

/** Thin wrappers over the shadcn Button and Badge, kept so existing pages keep their imports. */
type Variant = 'primary' | 'outline' | 'accent' | 'ghost' | 'danger';

export function Button({ variant = 'outline', ...props }: ComponentProps<'button'> & { variant?: Variant }) {
  return <UiButton type="button" variant={variant} {...(props as ButtonProps)} />;
}

export function ButtonLink({ variant = 'outline', className, ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <UiButton asChild variant={variant} className={className}><Link {...props} /></UiButton>;
}

export function Badge({ tone = 'muted', children }: { tone?: 'accent' | 'success' | 'solid' | 'muted'; children: ReactNode }) {
  return <UiBadge variant={tone}>{children}</UiBadge>;
}

export function SectionHeading({ title, count, description, action }: { title: ReactNode; count?: number; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="font-display text-2xl font-normal tracking-normal text-muted-foreground uppercase">
          {title}
          {count !== undefined && <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{count}</span>}
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Notice({ tone, children, className }: { tone: 'success' | 'error' | 'info'; children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn('rounded-lg border px-4 py-3 text-sm', {
      success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
      error: 'border-destructive/40 bg-destructive/10 text-destructive',
      info: 'border-primary/50 bg-primary/10 text-foreground',
    }[tone], className)}>{children}</div>
  );
}

/** Page width and gutters shared by every plans page. */
export const PAGE = CONTENT_WIDTH;
export const FIELD = 'h-11 sm:h-10 w-full rounded-none border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none';

/** Narrower column for forms and single-record pages. */
export const NARROW = 'mx-auto w-full max-w-[880px] px-4 sm:px-6';
export const LABEL = 'text-xs font-semibold text-muted-foreground';
export const TEXTAREA = 'min-h-24 w-full rounded-none border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none';

/** Title band of an app page: back link, title, one line of help and the page's main actions. */
export function PageHeader({ back, eyebrow, title, description, actions, children, width = PAGE }: {
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  width?: string;
}) {
  return (
    <div className="w-full border-b border-border bg-card/60 dark:bg-[#141413]">
      <header className={cn(width, 'space-y-3 pt-6 pb-7')}>
        {back && (
          <Link href={back.href} className="-ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-muted-foreground no-underline hover:text-foreground sm:min-h-0">
            <ChevronLeft size={16} aria-hidden="true" /> {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-1">
            {eyebrow && <div className="text-sm text-muted-foreground">{eyebrow}</div>}
            <h1 className="font-display text-3xl font-black tracking-[-0.02em] text-foreground text-balance sm:text-4xl">{title}</h1>
            {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </header>
    </div>
  );
}

/** A bordered block of a page with an optional heading row. */
export function Panel({ title, description, action, children, className }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3 border-t border-border pt-4', className)}>
      {(title || action) && <SectionHeading title={title} description={description} action={action} />}
      {children}
    </section>
  );
}

/** One number with its label, optionally compared with the previous period. */
export function StatCard({ label, value, unit, hint, delta }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; delta?: { value: number; better?: 'up' | 'down' } }) {
  const good = delta && (delta.better === 'down' ? delta.value < 0 : delta.value > 0);
  return (
    <div className="flex flex-col justify-center border border-border bg-card px-3 py-3 text-center">
      <div className="font-display text-sm text-muted-foreground uppercase">{label}</div>
      <div className="flex items-baseline justify-center gap-1">
        <span className="font-display text-4xl leading-tight font-bold tabular-nums text-foreground">{value}</span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </div>
      {delta && delta.value !== 0 && (
        <div className={cn('mt-1 text-xs font-semibold tabular-nums', good ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}>
          {delta.value > 0 ? '▲' : '▼'} {Math.abs(delta.value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} so với kỳ trước
        </div>
      )}
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** A row of mutually exclusive choices (period, unit, status filter...). */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1.5">
      {options.map(([key, text]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
          className={cn('h-11 sm:h-9 cursor-pointer border px-4 font-display text-lg uppercase transition-colors',
            value === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="bg-muted p-8 text-center">
      <p className="font-display text-2xl text-foreground uppercase">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Loading({ children = 'Đang tải...' }: { children?: ReactNode }) {
  return <p role="status" className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** The single loud block of a page: a yellow bar on the left, title, details and the main actions. */
export function HeroCard({ eyebrow, title, meta, actions, children, className }: {
  eyebrow?: ReactNode; title: ReactNode; meta?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <section className={cn('relative overflow-hidden rounded-none border border-border bg-card p-5 sm:p-7', className)}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-primary" />
      {eyebrow && <div className="text-sm font-semibold text-primary-ink">{eyebrow}</div>}
      <h2 className="mt-1 font-display text-3xl font-black tracking-[-0.02em] text-foreground text-balance sm:text-4xl">{title}</h2>
      {meta && <div className="mt-2 text-sm text-muted-foreground">{meta}</div>}
      {children && <div className="mt-5">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}

/** Two to four numbers in one row, split by hairlines instead of separate cards. */
export function StatRow({ items, className }: { items: { label: string; value: ReactNode; unit?: string; hint?: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 divide-border rounded-none border border-border bg-card sm:flex sm:divide-x', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0 flex-1 p-4 sm:p-5">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 flex items-baseline gap-1">
            <span className="font-display text-2xl font-black tabular-nums text-foreground sm:text-3xl">{item.value}</span>
            {item.unit && <span className="text-xs text-muted-foreground">{item.unit}</span>}
          </dd>
          {item.hint && <dd className="mt-0.5 text-xs text-muted-foreground">{item.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

export type DayState = 'done' | 'planned' | 'rest';

/** Seven day tiles: done days are yellow, planned days outlined, today ringed. */
export function DayStrip({ days, label = 'Nhịp tuần' }: { days: { key: string; short: string; date: number; state: DayState; today?: boolean; title?: string }[]; label?: string }) {
  return (
    <ol aria-label={label} className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {days.map((day) => (
        <li key={day.key} title={day.title}
          className={cn('flex flex-col items-center gap-1 rounded-none border py-2 text-xs',
            day.state === 'done' ? 'border-primary bg-primary text-primary-foreground'
              : day.state === 'planned' ? 'border-primary/60 text-foreground' : 'border-border text-muted-foreground',
            day.today && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}>
          <span className="font-semibold">{day.short}</span>
          <span className="font-display text-base font-black tabular-nums">{day.date}</span>
          <span className="sr-only">{day.state === 'done' ? 'đã tập' : day.state === 'planned' ? 'đã lên lịch' : 'nghỉ'}</span>
        </li>
      ))}
    </ol>
  );
}

/** One exercise in a session list: order, thumbnail, name and the prescription. */
export function ExerciseRow({ index, name, detail, media, href, trailing }: { index?: number; name: ReactNode; detail?: ReactNode; media?: ReactNode; href?: string; trailing?: ReactNode }) {
  const body = (
    <>
      {index !== undefined && <span className="w-6 shrink-0 text-center font-display text-sm font-black tabular-nums text-muted-foreground">{index}</span>}
      {media && <span className="size-12 shrink-0 overflow-hidden rounded-none bg-muted">{media}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-foreground">{name}</span>
        {detail && <span className="block text-sm tabular-nums text-muted-foreground">{detail}</span>}
      </span>
      {trailing}
    </>
  );
  const row = 'flex min-h-14 items-center gap-3 py-2';
  return href
    ? <Link href={href} className={cn(row, 'rounded-md no-underline hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring')}>{body}</Link>
    : <div className={row}>{body}</div>;
}

/** Main actions pinned to the bottom on phones, inline from sm up. */
export function StickyActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('sticky bottom-0 z-20 -mx-4 flex gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none [&>*]:flex-1 sm:[&>*]:flex-none', className)}>
      {children}
    </div>
  );
}
