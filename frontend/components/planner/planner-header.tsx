'use client';

import * as React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ButtonLink, PAGE } from './ui';

export function PlannerHeader({
  active,
  extraActions,
  rightSlot,
  children,
}: {
  active: 'library' | 'mine';
  extraActions?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const tabClass = (on: boolean) =>
    cn(
      'relative -mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-semibold no-underline transition-colors',
      on
        ? 'border-[#fcc100] text-foreground'
        : 'border-transparent text-muted-foreground hover:text-foreground',
    );

  return (
    <header className={`${PAGE} pt-6 sm:pt-8`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Kế hoạch tập</h1>
        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          <ButtonLink variant="primary" href="/ke-hoach-tap/tu-tao">
            <Plus size={15} /> Tự tạo kế hoạch
          </ButtonLink>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border">
        <nav aria-label="Khu vực kế hoạch tập" className="flex items-center gap-1">
          <Link
            href="/ke-hoach-tap"
            aria-current={active === 'library' ? 'page' : undefined}
            className={tabClass(active === 'library')}
          >
            Lộ trình mẫu
          </Link>
          <Link
            href="/ke-hoach-tap/cua-toi"
            aria-current={active === 'mine' ? 'page' : undefined}
            className={tabClass(active === 'mine')}
          >
            Kế hoạch của tôi
          </Link>
        </nav>
        {rightSlot && <div className="pb-2 sm:pb-1.5">{rightSlot}</div>}
      </div>

      {children}
    </header>
  );
}
