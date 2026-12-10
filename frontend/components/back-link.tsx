import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../lib/utils';

/** Shared "go back" pill. It takes the surrounding text colour, so it also works on a coloured band. */
export function BackLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn('group inline-flex h-10 items-center gap-2 rounded-full border border-current/25 bg-current/5 py-1 pr-4 pl-1.5 text-sm font-semibold no-underline transition-colors hover:border-current/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current', className)}>
      <span className="grid size-7 place-items-center rounded-full bg-current/10 transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none">
        <ArrowLeft size={15} aria-hidden="true" />
      </span>
      {children}
    </Link>
  );
}
