import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

/** A white mosaic tile; the whole tile is one link. */
export function Tile({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn('flex min-h-[220px] flex-col items-center justify-center gap-3 bg-card p-6 text-center text-foreground no-underline hover:text-primary-ink lg:min-h-[300px]', className)}>
      {children}
    </Link>
  );
}

/** Big stacked name on a tile. */
export function TileTitle({ children }: { children: ReactNode }) {
  return <span className="line-clamp-3 max-w-[14ch] font-display text-5xl leading-[1.08] font-extrabold text-balance uppercase lg:text-6xl">{children}</span>;
}

/** White condensed caps on grey, under a tile title. */
export function TileLabel({ children }: { children: ReactNode }) {
  return <span className="bg-neutral-600 px-5 py-0.5 font-display text-[28px] leading-snug text-white uppercase dark:bg-neutral-700">{children}</span>;
}
