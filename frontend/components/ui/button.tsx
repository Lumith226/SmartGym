import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

/** The one button of SmartGym: yellow only for the screen's main action, 44px tall on phones. */
const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-semibold no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary font-bold text-primary-foreground hover:bg-primary/85',
        primary: 'bg-primary font-bold text-primary-foreground hover:bg-primary/85',
        accent: 'border border-primary/60 bg-primary/10 text-foreground hover:bg-primary/20',
        outline: 'border border-border bg-card text-foreground hover:bg-muted',
        secondary: 'border border-border bg-muted text-foreground hover:bg-accent',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
        danger: 'border border-destructive/40 text-destructive hover:bg-destructive/10',
        dark: 'border border-white/10 bg-[#1f1f1f] text-white hover:bg-[#2a2a2a]',
        pill: 'rounded-full bg-muted text-foreground hover:bg-foreground/10',
        link: 'h-auto p-0 text-primary-ink underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-4 sm:h-10',
        sm: 'h-9 px-3 text-xs',
        lg: 'h-12 px-6 text-base',
        icon: 'h-11 w-11 p-0 sm:h-9 sm:w-9',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  },
);
Button.displayName = 'Button';

export { buttonVariants };
