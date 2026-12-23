import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold leading-none ring-1 ring-inset whitespace-nowrap [&_svg]:size-3.5',
  {
    variants: {
      variant: {
        default: 'bg-maroon-100 text-maroon-800 ring-maroon-200',
        saffron: 'bg-saffron-100 text-saffron-800 ring-saffron-300/70',
        green: 'bg-emerald-100 text-emerald-800 ring-emerald-300/70',
        sky: 'bg-sky-100 text-sky-800 ring-sky-300/70',
        neutral: 'bg-stone-200 text-stone-700 ring-stone-300',
        red: 'bg-red-100 text-red-800 ring-red-300/70',
        outline: 'bg-cream-50/80 text-ink-soft ring-maroon-900/15',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps extends React.ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
