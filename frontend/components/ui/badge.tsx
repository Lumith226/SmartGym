import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

/** Short status labels, sentence case, always round. */
const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'bg-primary/15 text-primary-ink',
        accent: 'bg-primary/15 text-primary-ink',
        success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
        solid: 'bg-emerald-600 text-white',
        muted: 'bg-muted text-foreground',
        secondary: 'bg-muted text-foreground',
        dark: 'bg-foreground text-background',
        outline: 'border border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
