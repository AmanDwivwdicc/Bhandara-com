import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="Bhandara.com home"
      className={cn('group inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron-500', className)}
    >
      <span className="relative grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-maroon-600 to-maroon-800 text-saffron-300 shadow-[0_8px_18px_-8px_rgb(122_30_43/0.8)] ring-1 ring-maroon-900/10 transition-transform group-hover:-rotate-3">
        <Flame className="size-5.5 fill-saffron-300/30" aria-hidden="true" />
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-saffron-400 ring-2 ring-cream-50" />
      </span>
      {compact ? null : (
        <span className="font-display text-[1.45rem] font-bold leading-none tracking-tight text-maroon-900">
          Bhandara<span className="text-saffron-600">.com</span>
        </span>
      )}
    </Link>
  );
}
