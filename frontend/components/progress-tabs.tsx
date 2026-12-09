import Link from 'next/link';
import { cn } from '../lib/utils';

const TABS = [['/app/tien-do', 'Tổng quan tiến độ'], ['/ket-qua-tap', 'Kết quả từng buổi']] as const;

/** Two views of the same history; the top bar lights "Tiến độ" for both. */
export function ProgressTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Tiến độ" className="mx-3 mt-3 grid grid-cols-2 border border-border text-center">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}
          className={cn('py-3 font-display text-xl uppercase no-underline', href === current ? 'bg-muted font-bold text-primary-ink shadow-[inset_0_-3px_0_#e62d2d]' : 'bg-card text-foreground hover:bg-muted/50')}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
