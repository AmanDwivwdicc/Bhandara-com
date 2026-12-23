import { Link } from 'react-router-dom';
import { Compass, Home, MapPinOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="landing-pattern border-b border-maroon-900/8">
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <span className="mx-auto grid size-20 place-items-center rounded-3xl bg-maroon-100 text-maroon-700">
          <MapPinOff className="size-10" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Error 404</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-maroon-950 sm:text-5xl">
          This page took a detour
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
          The page you were looking for does not exist, or it may have moved. Let’s get you back to the celebrations.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/explore">
              <Compass className="size-4.5" aria-hidden="true" /> Explore nearby
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/">
              <Home className="size-4.5" aria-hidden="true" /> Go home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
