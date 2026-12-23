import * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full min-w-0 rounded-xl border border-maroon-900/15 bg-white px-3.5 py-2 text-[15px] text-ink shadow-[inset_0_1px_2px_rgb(42_27_24/0.04)] transition-colors placeholder:text-ink-muted/75 focus-visible:border-saffron-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-400/30 disabled:cursor-not-allowed disabled:bg-cream-200/60 disabled:opacity-70 aria-invalid:border-red-500 aria-invalid:ring-red-400/20',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex min-h-24 w-full rounded-xl border border-maroon-900/15 bg-white px-3.5 py-2.5 text-[15px] text-ink shadow-[inset_0_1px_2px_rgb(42_27_24/0.04)] transition-colors placeholder:text-ink-muted/75 focus-visible:border-saffron-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-400/30 disabled:cursor-not-allowed disabled:opacity-70 aria-invalid:border-red-500 aria-invalid:ring-red-400/20',
        className,
      )}
      {...props}
    />
  );
}
