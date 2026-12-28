import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Check,
  Clock3,
  Download,
  Flame,
  Heart,
  List,
  MapPin,
  MapPinned,
  Plus,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EVENT_TYPES } from '@/lib/constants';
import { cn } from '@/lib/utils';

const FEATURES = [
  {
    icon: MapPinned,
    title: 'Nearby on a real map',
    text: 'Allow location or choose any area manually, then set a radius from 1 km up to 40 km. Switch between list and map view anytime.',
    bubble: 'bg-maroon-100 text-maroon-700',
  },
  {
    icon: ShieldCheck,
    title: 'Honest access labels',
    text: 'Open to all, organizer approval needed, invitation only or unconfirmed — you know before you travel. Invite-only updates stay hidden from default Explore.',
    bubble: 'bg-emerald-100 text-emerald-700',
  },
  {
    icon: Camera,
    title: 'Real photos, real evidence',
    text: 'Primary photos are captured live with your camera — no device uploads. The device-reported capture time is saved separately from the upload time.',
    bubble: 'bg-saffron-100 text-saffron-700',
  },
  {
    icon: Heart,
    title: 'Real people, real upvotes',
    text: 'One upvote per logged-in person, removable anytime. No bots, no rewards, no fake counts — just genuine community signal.',
    bubble: 'bg-rose-100 text-rose-700',
  },
];

const LOOKING_STEPS = [
  'Allow location or pick an area manually, then choose your radius.',
  'Browse updates in list or map view and open the ones that interest you.',
  'Check the access label, date, venue and invitation card before leaving.',
  'Log in to upvote a real celebration or report something that looks wrong.',
];

const SHARING_STEPS = [
  'Log in with a free account — it takes less than a minute.',
  'Pick a category: Bhandara, Wedding, Reception, Sangeet or Other.',
  'Add the venue, pin it on the map, choose the date and access type.',
  'Attach a camera photo and, if you are allowed, the invitation card. Publish!',
];

export function LandingPage() {
  return (
    <div>
      {/* Hero */}
      <section className="landing-pattern relative overflow-hidden border-b border-maroon-900/8">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-24 lg:pt-20">
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-saffron-300/70 bg-cream-50/80 px-3.5 py-1.5 text-xs font-bold text-saffron-800 shadow-sm backdrop-blur-sm">
              <Sparkles className="size-3.5" aria-hidden="true" />
              The Farishta of Bachelors
              <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <span className="size-1.5 rounded-full bg-emerald-500" /> Live updates
              </span>
            </span>

            <h1 className="mt-5 font-display text-[2.55rem] font-bold leading-[1.06] tracking-tight text-maroon-950 sm:text-5xl lg:text-[3.65rem]">
              Shaadi ho ya Bhandara,
              <span className="relative mt-1.5 block w-fit text-maroon-700">
                <span className="relative z-10">update milega tumhara!</span>
                <span className="absolute inset-x-0 bottom-1.5 z-0 h-3 -rotate-1 rounded-full bg-saffron-300/70 sm:h-4" />
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
              Discover real <strong className="font-semibold text-ink">bhandaras, weddings, receptions and sangeet nights</strong>{' '}
              happening around you right now — with real photos, honest access labels and upvotes from real people.
              No fake listings, no timepass.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link to="/explore">
                  <MapPin className="size-5" aria-hidden="true" /> Explore near me
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
                <Link to="/add">
                  <Plus className="size-5" aria-hidden="true" /> Add an update
                </Link>
              </Button>
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold text-ink-soft">
              {['Free to browse', 'No login needed to explore', 'One real upvote per person'].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <span className="grid size-4.5 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Hero illustration: a clearly-labelled sample card */}
          <div className="relative mx-auto w-full max-w-md pb-6 pt-4 lg:max-w-none">
            <div className="absolute -left-10 -top-6 hidden size-40 rounded-full bg-saffron-300/30 blur-2xl lg:block" aria-hidden="true" />
            <div className="absolute -bottom-8 -right-8 hidden size-48 rounded-full bg-maroon-400/20 blur-2xl lg:block" aria-hidden="true" />

            <div className="relative rotate-[1.5deg] rounded-[1.75rem] border border-maroon-900/10 bg-cream-50 p-3 shadow-soft transition-transform duration-300 hover:rotate-0">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-gradient-to-br from-maroon-700 via-maroon-800 to-maroon-950">
                <div className="pattern-maroon pointer-events-none absolute inset-0" aria-hidden="true" />
                <div className="absolute -right-8 -top-10 size-40 rounded-full border-[18px] border-saffron-300/20" aria-hidden="true" />
                <div className="absolute -bottom-14 -left-10 size-44 rounded-full border-[22px] border-cream-50/10" aria-hidden="true" />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-cream-50">
                  <span className="grid size-16 place-items-center rounded-full bg-cream-50/12 ring-1 ring-cream-50/25 backdrop-blur-sm">
                    <Flame className="size-8 fill-saffron-300/40 text-saffron-300" aria-hidden="true" />
                  </span>
                  <span className="font-display text-2xl font-semibold">Bhandara</span>
                  <span className="text-xs font-medium text-cream-200/80">Puri · Sabzi · Halwa</span>
                </div>
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-2.5 py-1 text-xs font-bold text-saffron-800 ring-1 ring-inset ring-saffron-300/70">
                    <Flame className="size-3.5" aria-hidden="true" /> Bhandara
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-inset ring-emerald-300/70">
                    <ShieldCheck className="size-3.5" aria-hidden="true" /> Public
                  </span>
                </div>
                <span className="absolute right-3 top-3 rounded-full bg-maroon-950/70 px-2.5 py-1 text-[11px] font-bold text-cream-50 backdrop-blur-sm">
                  Sample update
                </span>
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-cream-50 px-2.5 py-1 text-xs font-bold text-maroon-900 shadow-md">
                  <MapPin className="size-3.5 text-maroon-600" aria-hidden="true" /> 1.8 km away
                </span>
              </div>

              <div className="space-y-3 p-4 sm:p-5">
                <div>
                  <h2 className="font-display text-2xl font-semibold leading-tight text-maroon-900">
                    Sunday Bhandara at Hanuman Mandir
                  </h2>
                  <p className="mt-1 text-xs font-medium text-ink-muted">Sample update · shared by a community member</p>
                </div>
                <div className="space-y-1.5 text-sm text-ink-soft">
                  <p className="flex items-center gap-2">
                    <MapPin className="size-4 text-maroon-600" aria-hidden="true" />
                    <span className="font-semibold text-ink">Hanuman Mandir</span>, Hazratganj
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock3 className="size-4 text-maroon-600" aria-hidden="true" />
                    <span className="font-medium text-ink">Sunday, 12:30 pm</span>
                    <span className="rounded-full bg-saffron-100 px-2 py-0.5 text-[11px] font-bold text-saffron-800">in 2 days</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Puri', 'Sabzi', 'Halwa'].map((dish) => (
                    <span key={dish} className="rounded-full bg-saffron-50 px-2.5 py-1 text-xs font-semibold text-saffron-900 ring-1 ring-inset ring-saffron-200">
                      {dish}
                    </span>
                  ))}
                  <span className="self-center text-[11px] font-semibold text-ink-muted">~300 people</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-maroon-900/8 pt-3">
                  <div className="flex gap-2">
                    <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-maroon-700 px-3 text-sm font-bold text-cream-50">
                      <Heart className="size-4 fill-saffron-300 text-saffron-300" aria-hidden="true" /> 24
                    </span>
                    <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-saffron-400/70 bg-saffron-50 px-3 text-[13px] font-bold text-saffron-900">
                      <Download className="size-4" aria-hidden="true" /> Invitation
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700">
                    Details <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>

            {/* Floating info cards */}
            <div className="absolute -left-1 bottom-14 z-10 flex -rotate-3 items-center gap-2.5 rounded-2xl border border-maroon-900/10 bg-cream-50 px-3.5 py-2.5 shadow-soft sm:-left-7 sm:bottom-16">
              <span className="grid size-9 place-items-center rounded-xl bg-saffron-100 text-saffron-700">
                <Camera className="size-4.5" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-bold text-maroon-900">Camera capture verified</p>
                <p className="text-[11px] font-medium text-ink-muted">Capture time saved separately</p>
              </div>
            </div>

            <div className="absolute -right-1 top-6 z-10 flex rotate-3 items-center gap-2.5 rounded-2xl bg-maroon-800 px-3.5 py-2.5 text-cream-50 shadow-soft sm:-right-6 sm:top-8">
              <span className="grid size-9 place-items-center rounded-xl bg-cream-50/12 text-saffron-300">
                <UsersRound className="size-4.5" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-bold">Real people. Real upvotes.</p>
                <p className="text-[11px] font-medium text-cream-200/80">One per person, removable</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Built for real celebrations</span>
          <h2 className="mt-2 font-display text-3xl font-semibold text-maroon-950 sm:text-4xl">
            Everything you need to find your next feast
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            Simple, honest and respectful — because behind every update is a family, a temple committee or a group of
            friends who planned something special.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className="rounded-2xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card transition-transform duration-200 hover:-translate-y-1"
            >
              <span className={cn('grid size-12 place-items-center rounded-2xl', feature.bubble)}>
                <feature.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-xl font-semibold leading-snug text-maroon-900">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{feature.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="border-y border-maroon-900/8 bg-cream-50 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Pick your celebration</span>
              <h2 className="mt-2 font-display text-3xl font-semibold text-maroon-950 sm:text-4xl">
                Bhandara, shaadi, reception, sangeet — sab yahan hai.
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-950"
            >
              Browse everything <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {EVENT_TYPES.map((type) => (
              <Link
                key={type.value}
                to={`/explore?type=${type.value}`}
                className="group flex flex-col rounded-2xl border border-maroon-900/10 bg-cream-100/60 p-5 transition-all hover:-translate-y-1 hover:border-maroon-900/20 hover:bg-cream-50 hover:shadow-soft"
              >
                <span className={cn('grid size-11 place-items-center rounded-2xl transition-transform group-hover:scale-110', type.iconClass)}>
                  <type.icon className="size-5.5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-xl font-semibold text-maroon-900">{type.label}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-ink-soft">{type.tagline}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-maroon-700">
                  Explore {type.plural.toLowerCase()} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: both journeys */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">How Bhandara.com works</span>
          <h2 className="mt-2 font-display text-3xl font-semibold text-maroon-950 sm:text-4xl">
            Two simple journeys. Zero confusion.
          </h2>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-maroon-700 text-cream-50">
                <List className="size-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-saffron-700">For guests</p>
                <h3 className="font-display text-2xl font-semibold text-maroon-900">Looking for a feast?</h3>
              </div>
            </div>
            <ol className="mt-6 flex-1 space-y-4">
              {LOOKING_STEPS.map((step, index) => (
                <li key={step} className="flex gap-3.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-saffron-100 text-xs font-bold text-saffron-800 ring-1 ring-inset ring-saffron-300/70">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 text-sm leading-relaxed text-ink-soft">{step}</span>
                </li>
              ))}
            </ol>
            <Button asChild className="mt-7 w-full sm:w-fit">
              <Link to="/explore">
                <MapPin className="size-4.5" aria-hidden="true" /> Open Explore
              </Link>
            </Button>
          </div>

          <div className="flex flex-col rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-saffron-400 text-maroon-950">
                <Plus className="size-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-saffron-700">For organisers &amp; guests</p>
                <h3 className="font-display text-2xl font-semibold text-maroon-900">Know about a celebration?</h3>
              </div>
            </div>
            <ol className="mt-6 flex-1 space-y-4">
              {SHARING_STEPS.map((step, index) => (
                <li key={step} className="flex gap-3.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-maroon-100 text-xs font-bold text-maroon-800 ring-1 ring-inset ring-maroon-200">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 text-sm leading-relaxed text-ink-soft">{step}</span>
                </li>
              ))}
            </ol>
            <Button asChild variant="outline" className="mt-7 w-full sm:w-fit">
              <Link to="/add">
                <Plus className="size-4.5" aria-hidden="true" /> Share an update
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Respect band */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-maroon-800 via-maroon-900 to-maroon-950 px-6 py-10 text-cream-50 shadow-soft sm:px-10 sm:py-12">
          <div className="pattern-maroon pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.3fr_0.7fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-cream-50/10 px-3 py-1.5 text-xs font-bold text-saffron-200">
                <ShieldCheck className="size-4" aria-hidden="true" /> Our one golden rule
              </span>
              <h2 className="mt-4 font-display text-3xl font-semibold leading-tight sm:text-4xl">
                Eat well. Behave better.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cream-200/85 sm:text-base">
                “Invitation only” means do not go without an invitation. “Approval needed” means ask the organizer first.
                Never enter private property uninvited, never argue with the hosts, and never share someone’s invitation
                or photos without permission. If something looks misleading, report it — our team reviews every report.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <Button asChild size="lg" variant="secondary" className="w-full">
                <Link to="/explore">
                  Find celebrations nearby <ArrowRight className="size-4.5" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="w-full border-cream-50/30 bg-transparent text-cream-50 hover:border-cream-50/60 hover:bg-cream-50/10"
              >
                <Link to="/add">
                  <Plus className="size-4.5" aria-hidden="true" /> Share a real update
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
