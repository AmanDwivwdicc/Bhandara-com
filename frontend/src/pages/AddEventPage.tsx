import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Camera,
  CheckCircle2,
  ListChecks,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EventForm } from '@/components/events/EventForm';
import { EVENT_TYPES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { EventType, SerializedEvent } from '@/types/api';

type Step = 'category' | 'form' | 'success';

const HELPFUL_TIPS = [
  {
    icon: MapPin,
    title: 'Pin the exact venue',
    text: 'Guests use the map pin to find the celebration. Drop it at the gate or the main landmark.',
  },
  {
    icon: Camera,
    title: 'A real photo builds trust',
    text: 'Take a live photo with your camera — primary photos can only be captured in the app, so guests can trust what they see.',
  },
  {
    icon: ShieldCheck,
    title: 'Be honest about access',
    text: 'Choose “Invitation only” or “Approval needed” when that is the truth. It keeps everyone respectful.',
  },
];

export function AddEventPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('category');
  const [selectedType, setSelectedType] = useState<EventType | null>(null);
  const [createdEvent, setCreatedEvent] = useState<SerializedEvent | null>(null);

  function chooseCategory(type: EventType) {
    setSelectedType(type);
    setStep('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSuccess(event: SerializedEvent) {
    setCreatedEvent(event);
    setStep('success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startAnother() {
    setCreatedEvent(null);
    setSelectedType(null);
    setStep('category');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (step === 'success' && createdEvent) {
    return (
      <div className="landing-pattern min-h-[70vh] border-b border-maroon-900/8">
        <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 text-center shadow-soft sm:p-10">
            <span className="mx-auto grid size-20 place-items-center rounded-full bg-emerald-100 text-emerald-700 ring-8 ring-emerald-50">
              <CheckCircle2 className="size-10" aria-hidden="true" />
            </span>
            <span className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-bold text-saffron-800">
              <Sparkles className="size-3.5" aria-hidden="true" /> Update published
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
              Thank you for sharing!
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
              <strong className="font-semibold text-ink">“{createdEvent.eventName}”</strong> is now live. People nearby
              can find it in Explore (unless it is invitation-only or access is unconfirmed, in which case it only shows
              when restricted listings are switched on).
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <Button asChild size="lg" className="w-full">
                <Link to={`/events/${createdEvent.id}`}>
                  View your update <ArrowRight className="size-4.5" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full">
                <Link to="/my-events">
                  <ListChecks className="size-4.5" aria-hidden="true" /> Go to my updates
                </Link>
              </Button>
            </div>

            <div className="mt-4 flex flex-col justify-center gap-2 text-sm sm:flex-row">
              <Link
                to="/explore"
                className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-950"
              >
                <MapPin className="size-4" aria-hidden="true" /> Explore nearby celebrations
              </Link>
              <button
                type="button"
                onClick={startAnother}
                className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-950"
              >
                <Plus className="size-4" aria-hidden="true" /> Share another update
              </button>
            </div>

            <p className="mt-7 border-t border-maroon-900/8 pt-5 text-xs leading-relaxed text-ink-muted">
              Made a mistake or need to change something? Open your update from “My updates” to edit the details, swap
              the photo or remove it entirely.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'form' && selectedType) {
    return (
      <div className="pb-10">
        <div className="landing-pattern border-b border-maroon-900/8">
          <div className="mx-auto max-w-4xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8">
            <button
              type="button"
              onClick={() => setStep('category')}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-bold text-maroon-700 transition-colors hover:bg-maroon-700/8 hover:text-maroon-950"
            >
              <ArrowLeft className="size-4" aria-hidden="true" /> Change category
            </button>
            <span className="mt-5 block text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Add an update</span>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
              Tell people about this celebration
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
              Fill in what you know. Only the basics are required — extra details like dishes, family names, photos and
              the invitation card are optional. Your form stays filled if something goes wrong, so you can simply retry.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
          <div className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-7">
            <EventForm
              mode="create"
              eventType={selectedType}
              onSuccess={handleSuccess}
              onCancel={() => setStep('category')}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-10">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Add an update</span>
          <h1 className="mt-2 max-w-2xl font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
            What kind of celebration are you sharing?
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
            Pick a category first. We will then ask only the details that matter for it — nothing more. Sharing a real
            update takes about two minutes.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EVENT_TYPES.map((type) => {
            const Icon = type.icon;
            return (
              <button
                key={type.value}
                type="button"
                onClick={() => chooseCategory(type.value)}
                className="group flex flex-col rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 text-left shadow-card transition-all hover:-translate-y-1 hover:border-maroon-600/40 hover:shadow-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500 sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={cn('grid size-13 place-items-center rounded-2xl transition-transform group-hover:scale-105', type.iconClass)}>
                    <Icon className="size-6.5" aria-hidden="true" />
                  </span>
                  <span className="grid size-8 place-items-center rounded-full border border-maroon-900/12 bg-cream-50 text-maroon-700 transition-colors group-hover:border-maroon-700 group-hover:bg-maroon-700 group-hover:text-cream-50">
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900">{type.label}</h2>
                <p className="mt-1 text-sm font-medium text-maroon-700">{type.tagline}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{type.description}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                  <CalendarPlus className="size-3.5 text-maroon-600" aria-hidden="true" />
                  {type.value === 'BHANDARA'
                    ? 'Dishes & crowd size (optional)'
                    : ['WEDDING', 'RECEPTION', 'SANGEET'].includes(type.value)
                      ? 'Family, bride & groom (optional)'
                      : 'Event name, venue & map pin'}
                </span>
              </button>
            );
          })}

          <div className="flex flex-col justify-between rounded-3xl border border-dashed border-maroon-900/20 bg-cream-100/60 p-5 sm:p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-maroon-700 px-3 py-1 text-xs font-bold text-cream-50">
                <ShieldCheck className="size-3.5" aria-hidden="true" /> Before you post
              </span>
              <h2 className="mt-3 font-display text-xl font-semibold text-maroon-900">Share only what is real</h2>
            </div>
            <ul className="mt-4 space-y-2.5">
              {HELPFUL_TIPS.map((tip) => (
                <li key={tip.title} className="flex gap-2.5 text-xs leading-relaxed text-ink-soft">
                  <tip.icon className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                  <span>
                    <strong className="block text-[13px] font-bold text-ink">{tip.title}</strong>
                    {tip.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-6 flex items-start gap-2 rounded-2xl border border-maroon-900/10 bg-cream-50 px-4 py-3 text-xs leading-relaxed text-ink-soft">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
          Already shared something? You can edit or remove your updates anytime from{' '}
          <Link to="/my-events" className="font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-2">
            My updates
          </Link>
          . Duplicate submissions of the same celebration are automatically blocked.
        </p>

        <div className="mt-4 text-center">
          <Button variant="ghost" size="sm" onClick={() => navigate('/explore')}>
            <MapPin className="size-4" aria-hidden="true" /> Not sharing today? Explore nearby celebrations
          </Button>
        </div>
      </div>
    </div>
  );
}
