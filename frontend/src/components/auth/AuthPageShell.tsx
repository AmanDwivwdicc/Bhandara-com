import type { ReactNode } from 'react';
import { Heart, MapPin, ShieldCheck, Sparkles } from 'lucide-react';

const BENEFITS = [
  {
    icon: MapPin,
    title: 'Explore without an account',
    text: 'Browse nearby bhandaras, weddings and sangeet nights freely. Log in only when you want to take part.',
  },
  {
    icon: Heart,
    title: 'One real upvote per person',
    text: 'Upvote the celebrations you genuinely appreciate, and remove your upvote anytime.',
  },
  {
    icon: ShieldCheck,
    title: 'Share honest updates',
    text: 'Add a real photo, pin the venue and label access honestly. Report anything that looks misleading.',
  },
];

/** Shared two-panel layout for the standalone /login and /register pages. */
export function AuthPageShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="landing-pattern min-h-[calc(100dvh-8rem)] border-b border-maroon-900/8">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid overflow-hidden rounded-3xl border border-maroon-900/10 bg-cream-50 shadow-soft lg:grid-cols-[0.95fr_1.05fr]">
          {/* Brand panel */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-maroon-800 via-maroon-900 to-maroon-950 p-8 text-cream-50 lg:flex">
            <div className="pattern-maroon pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full bg-cream-50/10 px-3 py-1.5 text-xs font-bold text-saffron-200">
                <Sparkles className="size-3.5" aria-hidden="true" /> The Farishta of Bachelors
              </span>
              <h2 className="mt-5 font-display text-3xl font-semibold leading-tight">
                Shaadi ho ya Bhandara, update milega tumhara!
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-cream-200/85">
                A simple, honest place to find real celebrations around you — and to let people know about the ones you
                are part of.
              </p>
            </div>

            <ul className="relative mt-8 space-y-4">
              {BENEFITS.map((benefit) => (
                <li key={benefit.title} className="flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cream-50/10 text-saffron-300">
                    <benefit.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="block text-sm font-bold">{benefit.title}</strong>
                    <span className="mt-0.5 block text-xs leading-relaxed text-cream-200/75">{benefit.text}</span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="relative mt-8 text-[11px] font-medium leading-relaxed text-cream-200/60">
              We never post on your behalf, never show your email publicly, and never sell your data.
            </p>
          </aside>

          {/* Form panel */}
          <div className="p-6 sm:p-9">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">{eyebrow}</span>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-maroon-950">{title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
