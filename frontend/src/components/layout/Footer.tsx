import { Link } from 'react-router-dom';
import { Flame, Heart, MapPin, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';

export function Footer() {
  return (
    <footer className="pattern-maroon mt-16 bg-maroon-900 text-cream-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo className="[&_span:last-child]:text-cream-50" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream-200/85">
            The Farishta of Bachelors. Discover bhandaras, weddings, receptions and sangeet nights happening around
            you — then show up with respect and a big appetite.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-cream-50/10 px-3 py-1.5 text-xs font-semibold text-saffron-200">
            <Heart className="size-3.5 fill-saffron-300 text-saffron-300" aria-hidden="true" />
            Made for hungry, respectful guests
          </p>
        </div>

        <div>
          <h2 className="font-display text-lg font-semibold text-cream-50">Explore</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-cream-200/85">
            <li>
              <Link className="transition-colors hover:text-saffron-300" to="/explore">
                Nearby celebrations
              </Link>
            </li>
            <li>
              <Link className="transition-colors hover:text-saffron-300" to="/add">
                Add an update
              </Link>
            </li>
            <li>
              <Link className="transition-colors hover:text-saffron-300" to="/my-events">
                My updates
              </Link>
            </li>
            <li>
              <Link className="transition-colors hover:text-saffron-300" to="/leaderboard">
                Community leaderboard
              </Link>
            </li>
            <li>
              <Link className="transition-colors hover:text-saffron-300" to="/register">
                Create an account
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-display text-lg font-semibold text-cream-50">Please remember</h2>
          <ul className="mt-3 space-y-3 text-sm leading-relaxed text-cream-200/85">
            <li className="flex gap-2.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-saffron-300" aria-hidden="true" />
              Respect the access label. “Invitation only” means do not attend without one.
            </li>
            <li className="flex gap-2.5">
              <MapPin className="mt-0.5 size-4 shrink-0 text-saffron-300" aria-hidden="true" />
              Only share photos and invitations you are allowed to share.
            </li>
            <li className="flex gap-2.5">
              <Flame className="mt-0.5 size-4 shrink-0 text-saffron-300" aria-hidden="true" />
              Never argue with the organisers. Eat, thank them, and leave with a smile.
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-cream-50/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-cream-200/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} Bhandara.com — community event discovery. Version 1.</p>
          <p>Event details are submitted by the community. Always double-check before you travel.</p>
        </div>
      </div>
    </footer>
  );
}
