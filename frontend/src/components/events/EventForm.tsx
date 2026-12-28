import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock3,
  Globe,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  Pencil,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InvitationCardField } from '@/components/events/InvitationCardField';
import { PhotoEvidenceField } from '@/components/events/PhotoEvidenceField';
import { LocationPicker } from '@/components/map/LocationPicker';
import { useAuth } from '@/hooks/auth-context';
import { ApiError, api, errorMessage } from '@/lib/api';
import { ACCESS_TYPES, EVENT_TYPES, EVENT_TYPE_MAP } from '@/lib/constants';
import type { PickedEvidence, PickedInvitation } from '@/lib/evidence';
import {
  cn,
  defaultEventDateTime,
  fromLocalDateTimeInput,
  parseDishes,
  toLocalDateTimeInput,
} from '@/lib/utils';
import type { AccessType, EventType, SerializedEvent } from '@/types/api';

const WEDDING_FAMILY_TYPES: EventType[] = ['WEDDING', 'RECEPTION', 'SANGEET'];

const ACCESS_ICONS: Record<AccessType, typeof Globe> = {
  PUBLIC: Globe,
  ORGANIZER_APPROVED: UserCheck,
  INVITATION_ONLY: Mail,
  UNKNOWN: HelpCircle,
};

const eventFormSchema = z
  .object({
    eventType: z.enum(['BHANDARA', 'WEDDING', 'RECEPTION', 'SANGEET', 'OTHER']),
    eventName: z
      .string()
      .trim()
      .min(3, 'Event name must be at least 3 characters')
      .max(120, 'Event name must be at most 120 characters'),
    venueName: z
      .string()
      .trim()
      .min(2, 'Venue name must be at least 2 characters')
      .max(150, 'Venue name must be at most 150 characters'),
    venueAddress: z
      .string()
      .trim()
      .min(5, 'Please enter the full venue address (at least 5 characters)')
      .max(300, 'Venue address must be at most 300 characters'),
    eventDateTime: z
      .string()
      .min(1, 'Please choose the event date and time')
      .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Enter a valid date and time')
      .refine((value) => new Date(value).getTime() > Date.now(), 'Event date and time must be in the future'),
    accessType: z.enum(['PUBLIC', 'ORGANIZER_APPROVED', 'INVITATION_ONLY', 'UNKNOWN'], {
      error: 'Please select how people can attend',
    }),
    majorDishes: z.string(),
    approximateCrowd: z.string(),
    familyName: z.string(),
    brideName: z.string(),
    groomName: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.eventType === 'BHANDARA') {
      if (data.majorDishes.length > 700) {
        ctx.addIssue({ code: 'custom', path: ['majorDishes'], message: 'Please keep the dish list short' });
      }
      const dishes = parseDishes(data.majorDishes);
      if (dishes.length > 20) {
        ctx.addIssue({ code: 'custom', path: ['majorDishes'], message: 'Please list at most 20 dishes' });
      }
      if (dishes.some((dish) => dish.length > 60)) {
        ctx.addIssue({ code: 'custom', path: ['majorDishes'], message: 'Each dish name must be at most 60 characters' });
      }
      const crowd = data.approximateCrowd.trim();
      if (crowd !== '' && (!/^\d+$/.test(crowd) || Number(crowd) > 1_000_000)) {
        ctx.addIssue({
          code: 'custom',
          path: ['approximateCrowd'],
          message: 'Enter a whole number between 0 and 10,00,000, or leave it blank',
        });
      }
    }

    if (WEDDING_FAMILY_TYPES.includes(data.eventType)) {
      const fields: Array<[keyof typeof data, string, string]> = [
        ['familyName', 'Family name', data.familyName],
        ['brideName', 'Bride’s name', data.brideName],
        ['groomName', 'Groom’s name', data.groomName],
      ];
      for (const [field, label, raw] of fields) {
        if (raw.trim().length > 80) {
          ctx.addIssue({ code: 'custom', path: [field], message: `${label} must be at most 80 characters` });
        }
      }
    }
  });

type EventFormValues = z.infer<typeof eventFormSchema>;

const FORM_FIELD_KEYS = [
  'eventName',
  'venueName',
  'venueAddress',
  'eventDateTime',
  'accessType',
  'majorDishes',
  'approximateCrowd',
  'familyName',
  'brideName',
  'groomName',
] as const;

type FormFieldKey = (typeof FORM_FIELD_KEYS)[number];

function isFormFieldKey(key: string): key is FormFieldKey {
  return (FORM_FIELD_KEYS as readonly string[]).includes(key);
}

interface EventFormProps {
  mode: 'create' | 'edit';
  eventType: EventType;
  initialEvent?: SerializedEvent;
  onSuccess: (event: SerializedEvent) => void;
  onCancel?: () => void;
  /** Edit mode allows changing the category after the form has opened. */
  allowCategoryChange?: boolean;
}

interface FormLocation {
  lat: number;
  lng: number;
  label: string;
}

function buildDefaultValues(eventType: EventType, event?: SerializedEvent): EventFormValues {
  return {
    eventType: event?.eventType ?? eventType,
    eventName: event?.eventName ?? '',
    venueName: event?.venueName ?? '',
    venueAddress: event?.venueAddress ?? '',
    eventDateTime: event ? toLocalDateTimeInput(event.eventDateTime) : defaultEventDateTime(),
    accessType: event?.accessType ?? 'PUBLIC',
    majorDishes: event?.bhandaraDetails?.majorDishes?.join(', ') ?? '',
    approximateCrowd: event?.bhandaraDetails?.approximateCrowd?.toString() ?? '',
    familyName: event?.weddingDetails?.familyName ?? '',
    brideName: event?.weddingDetails?.brideName ?? '',
    groomName: event?.weddingDetails?.groomName ?? '',
  };
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[13px] font-medium text-red-700">
      {message}
    </p>
  );
}

function OptionalTag() {
  return <span className="ml-1 text-[11px] font-medium normal-case tracking-normal text-ink-muted">(optional)</span>;
}

/**
 * Shared Add / Edit form. Keeps every field, file and camera capture in local state until
 * the API confirms success, so a failed request can always be retried without retyping.
 */
export function EventForm({
  mode,
  eventType: initialEventType,
  initialEvent,
  onSuccess,
  onCancel,
  allowCategoryChange = false,
}: EventFormProps) {
  const queryClient = useQueryClient();
  const { openAuthDialog } = useAuth();
  const isEdit = mode === 'edit';

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: buildDefaultValues(initialEventType, initialEvent),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const selectedType = useWatch({ control, name: 'eventType' });
  const typeMeta = EVENT_TYPE_MAP[selectedType];
  const TypeIcon = typeMeta.icon;
  const venueAddressValue = useWatch({ control, name: 'venueAddress' });
  const selectedAccess = useWatch({ control, name: 'accessType' });

  // Venue location (kept outside the form schema because it comes from the map picker).
  const [location, setLocation] = useState<FormLocation | null>(() =>
    initialEvent
      ? {
          lat: initialEvent.location.coordinates[1],
          lng: initialEvent.location.coordinates[0],
          label: initialEvent.venueName,
        }
      : null,
  );
  const [locationError, setLocationError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  // Evidence photo + invitation card state.
  const existingPhoto = initialEvent?.evidencePhotos[0] ?? null;
  const existingCard = initialEvent?.invitationCard ?? null;
  const [evidence, setEvidence] = useState<PickedEvidence | null>(null);
  const [existingPhotoRemoved, setExistingPhotoRemoved] = useState(false);
  const [invitation, setInvitation] = useState<PickedInvitation | null>(null);
  const [existingCardRemoved, setExistingCardRemoved] = useState(false);
  const [invitationAuthorized, setInvitationAuthorized] = useState(false);
  const [invitationError, setInvitationError] = useState('');

  const [rootError, setRootError] = useState<{ message: string; existingEventId?: string; code?: string } | null>(null);
  const submittingRef = useRef(false);

  // Revoke preview object URLs when a chosen file is replaced or the form unmounts.
  useEffect(() => {
    return () => {
      if (evidence) URL.revokeObjectURL(evidence.previewUrl);
    };
  }, [evidence]);
  useEffect(() => {
    return () => {
      if (invitation) URL.revokeObjectURL(invitation.previewUrl);
    };
  }, [invitation]);

  function handleEvidenceChange(next: PickedEvidence | null) {
    setEvidence(next);
    setRootError(null);
  }

  function handleInvitationChange(next: PickedInvitation | null) {
    setInvitation(next);
    setInvitationError('');
    if (!next) setInvitationAuthorized(false);
    setRootError(null);
  }

  function handleCategoryChange(next: EventType) {
    setValue('eventType', next, { shouldDirty: true });
    clearErrors(['majorDishes', 'approximateCrowd', 'familyName', 'brideName', 'groomName']);
    setRootError(null);
  }

  const onValid = async (values: EventFormValues) => {
    if (submittingRef.current) return;

      let blocked = false;
      if (!location) {
        setLocationError('Please pin the venue location on the map so people can find it.');
        blocked = true;
      } else {
        setLocationError('');
      }

      if (invitation && !invitationAuthorized) {
        setInvitationError('Please confirm that you have permission to share this invitation card.');
        blocked = true;
      } else {
        setInvitationError('');
      }

      if (blocked) {
        setRootError({ message: 'Please fix the highlighted items and try again. Your details are still here.' });
        return;
      }

      submittingRef.current = true;
      setRootError(null);

      try {
        const formData = new FormData();
        const type = values.eventType;
        formData.append('eventName', values.eventName.trim());
        formData.append('eventType', type);
        formData.append('venueName', values.venueName.trim());
        formData.append('venueAddress', values.venueAddress.trim());
        formData.append('latitude', String(location!.lat));
        formData.append('longitude', String(location!.lng));
        formData.append('eventDateTime', fromLocalDateTimeInput(values.eventDateTime));
        formData.append('accessType', values.accessType);

        if (type === 'BHANDARA') {
          const dishes = parseDishes(values.majorDishes);
          if (dishes.length > 0) formData.append('majorDishes', JSON.stringify(dishes));
          else if (isEdit) formData.append('majorDishes', '[]');
          const crowd = values.approximateCrowd.trim();
          if (crowd !== '') formData.append('approximateCrowd', crowd);
          else if (isEdit) formData.append('approximateCrowd', '');
        } else if (WEDDING_FAMILY_TYPES.includes(type)) {
          const familyName = values.familyName.trim();
          const brideName = values.brideName.trim();
          const groomName = values.groomName.trim();
          if (isEdit || familyName) formData.append('familyName', familyName);
          if (isEdit || brideName) formData.append('brideName', brideName);
          if (isEdit || groomName) formData.append('groomName', groomName);
        }

        if (evidence) {
          formData.append('evidencePhoto', evidence.file, evidence.file.name);
          formData.append('evidenceSource', evidence.source);
          if (evidence.source === 'CAMERA' && evidence.capturedAt) {
            formData.append('evidenceCapturedAt', evidence.capturedAt);
          }
        } else if (isEdit && existingPhoto && existingPhotoRemoved) {
          formData.append('removeEvidencePhoto', 'true');
        }

        if (invitation) {
          formData.append('invitationCard', invitation.file, invitation.file.name);
          formData.append('invitationAuthorized', 'true');
        } else if (isEdit && existingCard && existingCardRemoved) {
          formData.append('removeInvitationCard', 'true');
        }

        const response =
          isEdit && initialEvent
            ? await api.patchForm<SerializedEvent>(`/events/${initialEvent.id}`, formData)
            : await api.postForm<SerializedEvent>('/events', formData);

        const saved = response.data;
        queryClient.setQueryData(['events', 'detail', saved.id], saved);
        void queryClient.invalidateQueries({ queryKey: ['events'] });
        // New/updated updates change the contributor's update count, so refresh karma views too.
        void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
        onSuccess(saved);
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.code === 'DUPLICATE_EVENT') {
            const details = error.details as { existingEventId?: string } | undefined;
            setRootError({
              message: error.message,
              existingEventId: typeof details?.existingEventId === 'string' ? details.existingEventId : undefined,
              code: error.code,
            });
            return;
          }
          if (error.code === 'CAPTURE_TIMESTAMP_REQUIRED' || error.code === 'INVALID_CAPTURE_TIMESTAMP') {
            setRootError({
              message:
                'The camera photo’s capture time is missing or too old (photos must be sent within 15 minutes of capture). Please retake the photo — everything else in your form is safe.',
              code: error.code,
            });
            return;
          }
          if (error.code === 'EVIDENCE_CAMERA_REQUIRED') {
            setRootError({
              message:
                'Primary photos must be taken with the in-app camera. Use “Retake” in the Photo evidence section, then publish again — everything else in your form is safe.',
              code: error.code,
            });
            return;
          }
          if (error.code === 'INVITATION_AUTHORIZATION_REQUIRED') {
            setInvitationError(error.message);
            setRootError({ message: 'Please confirm you have permission to share the invitation card.' });
            return;
          }
          if (error.code === 'UNAUTHENTICATED') {
            setRootError({ message: 'Your session has expired. Please log in again — your form details will stay right here.' });
            openAuthDialog('login', 'Your session expired. Log in again to publish your update.');
            return;
          }

          const fields = error.fieldErrors;
          let mappedFirst: FormFieldKey | null = null;
          for (const [field, message] of Object.entries(fields)) {
            if (isFormFieldKey(field)) {
              setError(field, { type: 'server', message });
              if (!mappedFirst) mappedFirst = field;
            }
          }
          if (mappedFirst) {
            setFocus(mappedFirst);
            setRootError({
              message: 'Please fix the highlighted fields and try again. Your details are still here.',
            });
          } else {
            setRootError({ message: error.message });
          }
        } else {
          setRootError({ message: errorMessage(error, 'Could not publish your update. Please try again.') });
        }
      } finally {
        submittingRef.current = false;
      }
  };

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSubmit(onValid, () => {
      // Client-side validation failed; RHF focuses the first invalid field.
      setRootError(null);
    })(event);
  }

  return (
    <form onSubmit={handleFormSubmit} noValidate className="space-y-8">
      {/* Keeps the selected category in react-hook-form's submitted values. */}
      <input type="hidden" {...register('eventType')} />

      {/* 1. The basics */}
      <section aria-labelledby="basics-heading" className="space-y-5">
        <div>
          <h2 id="basics-heading" className="font-display text-2xl font-semibold text-maroon-900">
            The basics
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Only the essentials — what, where and when.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-maroon-900/10 bg-cream-100/70 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className={cn('grid size-10 place-items-center rounded-xl', typeMeta.iconClass)}>
              <TypeIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Category</p>
              <p className="font-display text-lg font-semibold leading-tight text-maroon-900">{typeMeta.label}</p>
            </div>
          </div>
          {allowCategoryChange ? (
            <div className="w-full sm:w-56">
              <Select value={selectedType} onValueChange={(value) => handleCategoryChange(value as EventType)}>
                <SelectTrigger aria-label="Change event category" className="bg-cream-50">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_TYPES.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <span className="rounded-full bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft ring-1 ring-maroon-900/10">
              {typeMeta.tagline}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="eventName">Event name</Label>
          <Input
            id="eventName"
            placeholder={
              selectedType === 'BHANDARA'
                ? 'e.g. Sunday Bhandara at Hanuman Mandir'
                : selectedType === 'WEDDING'
                  ? 'e.g. Sharma–Verma Wedding'
                  : 'e.g. Aggarwal Sangeet Night'
            }
            maxLength={120}
            autoComplete="off"
            aria-invalid={Boolean(errors.eventName)}
            aria-describedby={errors.eventName ? 'eventName-error' : undefined}
            {...register('eventName')}
          />
          <FieldError id="eventName-error" message={errors.eventName?.message} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="venueName">Venue name</Label>
            <Input
              id="venueName"
              placeholder="e.g. Hanuman Mandir, Sector 18"
              maxLength={150}
              autoComplete="off"
              aria-invalid={Boolean(errors.venueName)}
              aria-describedby={errors.venueName ? 'venueName-error' : undefined}
              {...register('venueName')}
            />
            <FieldError id="venueName-error" message={errors.venueName?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eventDateTime">Date &amp; time</Label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <Input
                id="eventDateTime"
                type="datetime-local"
                className="pl-10"
                aria-invalid={Boolean(errors.eventDateTime)}
                aria-describedby={errors.eventDateTime ? 'eventDateTime-error' : 'eventDateTime-hint'}
                {...register('eventDateTime')}
              />
            </div>
            {errors.eventDateTime ? (
              <FieldError id="eventDateTime-error" message={errors.eventDateTime.message} />
            ) : (
              <p id="eventDateTime-hint" className="text-xs text-ink-muted">
                In your local timezone. Must be in the future.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="venueAddress">Full venue address</Label>
          <Textarea
            id="venueAddress"
            placeholder="House / landmark, street, area, city, state, PIN code"
            maxLength={300}
            rows={2}
            className="min-h-20"
            aria-invalid={Boolean(errors.venueAddress)}
            aria-describedby={errors.venueAddress ? 'venueAddress-error' : undefined}
            {...register('venueAddress')}
          />
          <FieldError id="venueAddress-error" message={errors.venueAddress?.message} />
        </div>
      </section>

      {/* 2. Category details */}
      <section aria-labelledby="details-heading" className="space-y-4 border-t border-maroon-900/8 pt-7">
        <div>
          <h2 id="details-heading" className="font-display text-2xl font-semibold text-maroon-900">
            {selectedType === 'BHANDARA' ? 'Bhandara details' : WEDDING_FAMILY_TYPES.includes(selectedType) ? 'Family details' : 'More details'}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {selectedType === 'BHANDARA'
              ? 'What is being served? These help hungry guests decide — both fields are optional.'
              : WEDDING_FAMILY_TYPES.includes(selectedType)
                ? 'Help people recognise the celebration. All fields are optional and shown on the event card.'
                : 'Nothing extra needed for this category — add the details in the event name, address and photo.'}
          </p>
        </div>

        {selectedType === 'BHANDARA' ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="majorDishes">
                Major dishes<OptionalTag />
              </Label>
              <Input
                id="majorDishes"
                placeholder="Puri, Sabzi, Halwa, Kheer"
                autoComplete="off"
                aria-invalid={Boolean(errors.majorDishes)}
                aria-describedby={errors.majorDishes ? 'majorDishes-error' : 'majorDishes-hint'}
                {...register('majorDishes')}
              />
              {errors.majorDishes ? (
                <FieldError id="majorDishes-error" message={errors.majorDishes.message} />
              ) : (
                <p id="majorDishes-hint" className="text-xs text-ink-muted">
                  Separate dishes with commas (up to 20).
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="approximateCrowd">
                Approximate crowd<OptionalTag />
              </Label>
              <Input
                id="approximateCrowd"
                type="number"
                inputMode="numeric"
                min={0}
                max={1000000}
                step={1}
                placeholder="e.g. 300"
                aria-invalid={Boolean(errors.approximateCrowd)}
                aria-describedby={errors.approximateCrowd ? 'approximateCrowd-error' : 'approximateCrowd-hint'}
                {...register('approximateCrowd')}
              />
              {errors.approximateCrowd ? (
                <FieldError id="approximateCrowd-error" message={errors.approximateCrowd.message} />
              ) : (
                <p id="approximateCrowd-hint" className="text-xs text-ink-muted">
                  A rough number of people expected. Leave blank if unsure.
                </p>
              )}
            </div>
          </div>
        ) : null}

        {WEDDING_FAMILY_TYPES.includes(selectedType) ? (
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="familyName">
                Family name<OptionalTag />
              </Label>
              <Input
                id="familyName"
                placeholder="e.g. Aggarwal Family"
                autoComplete="off"
                aria-invalid={Boolean(errors.familyName)}
                {...register('familyName')}
              />
              <FieldError message={errors.familyName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="brideName">
                Bride’s name<OptionalTag />
              </Label>
              <Input
                id="brideName"
                placeholder="e.g. Poonam"
                autoComplete="off"
                aria-invalid={Boolean(errors.brideName)}
                {...register('brideName')}
              />
              <FieldError message={errors.brideName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="groomName">
                Groom’s name<OptionalTag />
              </Label>
              <Input
                id="groomName"
                placeholder="e.g. Yash"
                autoComplete="off"
                aria-invalid={Boolean(errors.groomName)}
                {...register('groomName')}
              />
              <FieldError message={errors.groomName?.message} />
            </div>
          </div>
        ) : null}

        {selectedType === 'OTHER' ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-maroon-900/10 bg-cream-100/70 px-4 py-3 text-sm text-ink-soft">
            <Info className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
            <span>Community functions, jagrans, langars, cultural programmes — describe it clearly in the event name.</span>
          </div>
        ) : null}
      </section>

      {/* 3. Location */}
      <section aria-labelledby="location-heading" className="space-y-4 border-t border-maroon-900/8 pt-7">
        <div>
          <h2 id="location-heading" className="font-display text-2xl font-semibold text-maroon-900">
            Pin the venue on the map
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Explore uses this pin to show your update to people nearby. Search for the area or drop a pin at the exact
            spot.
          </p>
        </div>

        <div
          className={cn(
            'rounded-2xl border p-4',
            locationError ? 'border-red-400 bg-red-50/60' : 'border-maroon-900/12 bg-white',
          )}
        >
          {location ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-maroon-700 text-cream-50">
                  <MapPin className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-maroon-900">{location.label || 'Pinned venue location'}</p>
                  <p className="mt-0.5 text-xs font-medium text-ink-muted">
                    {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                  </p>
                  {location.label && location.label.trim() !== venueAddressValue.trim() ? (
                    <button
                      type="button"
                      onClick={() =>
                        setValue('venueAddress', location.label.slice(0, 300), { shouldValidate: true, shouldDirty: true })
                      }
                      className="mt-1.5 text-xs font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
                    >
                      Use this pinned address in the address field
                    </button>
                  ) : null}
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setPickerOpen(true)}>
                <Pencil className="size-3.5" aria-hidden="true" /> Change location
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
                <MapPin className="size-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-maroon-900">No map pin yet</p>
                <p className="mt-0.5 text-xs text-ink-muted">People can only find your update once the venue is pinned.</p>
              </div>
              <Button type="button" onClick={() => setPickerOpen(true)}>
                <MapPin className="size-4" aria-hidden="true" /> Pin venue on map
              </Button>
            </div>
          )}
        </div>
        <FieldError message={locationError} />

        <LocationPicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          initial={location ? { lat: location.lat, lng: location.lng, label: location.label } : null}
          title="Pin the venue"
          description="Search for the venue area or tap the map to drop a pin at the exact location. You can fine-tune it by tapping again."
          confirmLabel="Use this venue location"
          onConfirm={(picked) => {
            setLocation(picked);
            setLocationError('');
          }}
        />
      </section>

      {/* 4. Access */}
      <section aria-labelledby="access-heading" className="space-y-4 border-t border-maroon-900/8 pt-7">
        <div>
          <h2 id="access-heading" className="font-display text-2xl font-semibold text-maroon-900">
            How can people attend?
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Be honest — misleading access information can be reported. By default, Explore shows only “Open to all” and
            “Organizer approval needed” updates.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Access classification">
          {ACCESS_TYPES.map((option) => {
            const Icon = ACCESS_ICONS[option.value];
            const selected = selectedAccess === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  'relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-saffron-500',
                  selected
                    ? 'border-maroon-600 bg-maroon-50 ring-2 ring-maroon-600/15'
                    : 'border-maroon-900/12 bg-white hover:border-maroon-400/60 hover:bg-cream-50',
                )}
              >
                <input
                  type="radio"
                  value={option.value}
                  className="sr-only"
                  aria-describedby={`access-${option.value}-desc`}
                  {...register('accessType')}
                />
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', option.iconClass)}>
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-maroon-900">{option.label}</span>
                  <span id={`access-${option.value}-desc`} className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                    {option.description}
                  </span>
                </span>
                {selected ? (
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-maroon-700 text-cream-50">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                ) : null}
              </label>
            );
          })}
        </div>
        <FieldError message={errors.accessType?.message} />
      </section>

      {/* 5. Evidence photo */}
      <section aria-labelledby="photo-heading" className="space-y-4 border-t border-maroon-900/8 pt-7">
        <div>
          <h2 id="photo-heading" className="font-display text-2xl font-semibold text-maroon-900">
            Photo evidence
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Primary photos must be taken live with your camera — device uploads are not accepted. The capture time is
            reported by your device and saved separately from the server upload time.
          </p>
        </div>
        <PhotoEvidenceField
          evidence={evidence}
          onChange={handleEvidenceChange}
          existingPhoto={existingPhoto}
          existingRemoved={existingPhotoRemoved}
          onRemoveExisting={() => setExistingPhotoRemoved(true)}
          onRestoreExisting={() => setExistingPhotoRemoved(false)}
        />
      </section>

      {/* 6. Invitation card */}
      <section aria-labelledby="invitation-heading" className="space-y-4 border-t border-maroon-900/8 pt-7">
        <div>
          <h2 id="invitation-heading" className="font-display text-2xl font-semibold text-maroon-900">
            Invitation card
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Optional. If you upload the invitation card, guests can download it from your update. Please only share it
            if you are allowed to.
          </p>
        </div>
        <InvitationCardField
          invitation={invitation}
          onChange={handleInvitationChange}
          existingCard={existingCard}
          existingRemoved={existingCardRemoved}
          onRemoveExisting={() => setExistingCardRemoved(true)}
          onRestoreExisting={() => setExistingCardRemoved(false)}
          authorized={invitationAuthorized}
          onAuthorizedChange={(checked) => {
            setInvitationAuthorized(checked);
            if (checked) setInvitationError('');
          }}
          authorizationError={invitationError}
        />
      </section>

      {/* Submit */}
      <div className="space-y-4 border-t border-maroon-900/8 pt-6">
        {rootError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">{rootError.message}</p>
              {rootError.existingEventId ? (
                <Link
                  to={`/events/${rootError.existingEventId}`}
                  className="inline-flex items-center gap-1.5 font-bold text-maroon-800 underline decoration-2 underline-offset-4 hover:text-maroon-950"
                >
                  Open your existing update instead
                </Link>
              ) : null}
              {rootError.code === 'CAPTURE_TIMESTAMP_REQUIRED' ||
              rootError.code === 'INVALID_CAPTURE_TIMESTAMP' ||
              rootError.code === 'EVIDENCE_CAMERA_REQUIRED' ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Use “Retake” in the Photo evidence section, then
                  publish again. All other fields are untouched.
                </p>
              ) : (
                <p className="text-xs font-medium text-red-700">
                  Your details are still here — nothing was cleared. Fix the issue and press the button again.
                </p>
              )}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted sm:max-w-md">
            <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Double-check the date, venue and access label. You can edit or remove your update later from “My updates”.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {onCancel ? (
              <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={isSubmitting}>
                Cancel
              </Button>
            ) : null}
            <Button type="submit" size="lg" loading={isSubmitting} className="sm:min-w-48">
              {isSubmitting
                ? isEdit
                  ? 'Saving changes…'
                  : 'Publishing update…'
                : isEdit
                  ? 'Save changes'
                  : 'Publish update'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
