import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-150 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500 disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'bg-maroon-700 text-cream-50 shadow-[0_8px_20px_-8px_rgb(122_30_43/0.65)] hover:bg-maroon-800 hover:shadow-[0_10px_24px_-8px_rgb(122_30_43/0.75)]',
        secondary:
          'bg-saffron-400 text-maroon-950 shadow-[0_8px_20px_-10px_rgb(229_138_31/0.8)] hover:bg-saffron-300',
        outline:
          'border border-maroon-700/25 bg-cream-50/70 text-maroon-800 hover:border-maroon-700/50 hover:bg-cream-50',
        ghost: 'text-maroon-800 hover:bg-maroon-700/8',
        destructive: 'bg-red-700 text-white shadow-sm hover:bg-red-800',
        link: 'rounded-md text-maroon-700 underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-4 text-[13px]',
        lg: 'h-12 px-6 text-base sm:h-13 sm:px-7',
        icon: 'h-10 w-10 p-0',
        'icon-sm': 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}
