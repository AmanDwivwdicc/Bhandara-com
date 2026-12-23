import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_INVITATION_MB } from '@/lib/constants';
import {
  INVITATION_ACCEPT,
  createPickedInvitation,
  detectInvitationKind,
  type PickedInvitation,
} from '@/lib/evidence';
import { cn, fileSizeLabel } from '@/lib/utils';
import type { InvitationCard } from '@/types/api';

interface InvitationCardFieldProps {
  invitation: PickedInvitation | null;
  onChange: (next: PickedInvitation | null) => void;
  existingCard?: InvitationCard | null;
  existingRemoved?: boolean;
  onRemoveExisting?: () => void;
  onRestoreExisting?: () => void;
  authorized: boolean;
  onAuthorizedChange: (authorized: boolean) => void;
  authorizationError?: string;
  disabled?: boolean;
}

/**
 * Invitation card picker (JPG/JPEG/PNG/PDF up to 8 MB) with preview and an explicit
 * authorization confirmation. The download link on cards/details only appears when a card exists.
 */
export function InvitationCardField({
  invitation,
  onChange,
  existingCard = null,
  existingRemoved = false,
  onRemoveExisting,
  onRestoreExisting,
  authorized,
  onAuthorizedChange,
  authorizationError,
  disabled = false,
}: InvitationCardFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');

  function replaceInvitation(next: PickedInvitation | null) {
    if (invitation) URL.revokeObjectURL(invitation.previewUrl);
    onChange(next);
    if (next) setError('');
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');

    if (detectInvitationKind(file) === 'unknown') {
      setError('Please choose a JPG, JPEG, PNG or PDF invitation card.');
      return;
    }
    if (file.size > MAX_INVITATION_MB * 1024 * 1024) {
      setError(`That file is ${fileSizeLabel(file.size)}. Please choose a file under ${MAX_INVITATION_MB} MB.`);
      return;
    }
    replaceInvitation(createPickedInvitation(file));
  }

  function openPicker() {
    inputRef.current?.click();
  }

  const showExisting = Boolean(existingCard) && !invitation && !existingRemoved;

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={INVITATION_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={handleFileChange}
        aria-label="Upload invitation card"
        disabled={disabled}
      />

      {invitation ? (
        <div className="overflow-hidden rounded-2xl border border-maroon-900/12 bg-white">
          <div className="flex items-center justify-center bg-cream-100/80 p-3">
            {invitation.isPdf ? (
              <div className="flex w-full items-center gap-3 rounded-xl bg-white px-4 py-4 ring-1 ring-maroon-900/8">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-maroon-100 text-maroon-700">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{invitation.file.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">PDF · {fileSizeLabel(invitation.file.size)}</p>
                </div>
                <a
                  href={invitation.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-maroon-900/15 px-3 py-1.5 text-xs font-bold text-maroon-800 hover:bg-cream-100"
                >
                  Preview <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <img
                src={invitation.previewUrl}
                alt="Invitation card preview"
                className="max-h-52 w-auto rounded-lg object-contain shadow-sm"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-maroon-900/8 p-3">
            <span className="text-xs font-semibold text-ink-soft">New invitation card selected</span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={openPicker} disabled={disabled}>
                <RefreshCw className="size-3.5" aria-hidden="true" /> Change file
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => replaceInvitation(null)} disabled={disabled}>
                <Trash2 className="size-3.5" aria-hidden="true" /> Remove
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showExisting && existingCard ? (
        <div className="overflow-hidden rounded-2xl border border-maroon-900/12 bg-white">
          <div className="flex items-center justify-center bg-cream-100/80 p-3">
            {existingCard.fileType === 'application/pdf' ? (
              <div className="flex w-full items-center gap-3 rounded-xl bg-white px-4 py-4 ring-1 ring-maroon-900/8">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-maroon-100 text-maroon-700">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{existingCard.fileName ?? 'Invitation card.pdf'}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">PDF invitation</p>
                </div>
                <a
                  href={existingCard.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-maroon-900/15 px-3 py-1.5 text-xs font-bold text-maroon-800 hover:bg-cream-100"
                >
                  Preview <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <img
                src={existingCard.fileUrl}
                alt="Current invitation card"
                className="max-h-52 w-auto rounded-lg object-contain shadow-sm"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-maroon-900/8 p-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <Check className="size-3.5" aria-hidden="true" /> Current invitation card
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={openPicker} disabled={disabled}>
                <Upload className="size-3.5" aria-hidden="true" /> Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError('');
                  onRemoveExisting?.();
                }}
                disabled={disabled}
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Remove
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {existingCard && existingRemoved && !invitation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-maroon-900/20 bg-cream-100/70 px-3.5 py-3 text-sm text-ink-soft">
          <span className="font-medium">The invitation card will be removed when you save.</span>
          <button
            type="button"
            onClick={() => onRestoreExisting?.()}
            className="text-sm font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
          >
            Undo
          </button>
        </div>
      ) : null}

      {!invitation && !showExisting && !(existingCard && existingRemoved) ? (
        <div className="rounded-2xl border-2 border-dashed border-maroon-900/18 bg-cream-100/60 px-4 py-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-maroon-100 text-maroon-700">
            <ImageIcon className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-maroon-900">Add the invitation card (optional)</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
            JPG, JPEG, PNG or PDF up to {MAX_INVITATION_MB} MB. Guests will be able to download it from the update —
            only upload it if you are allowed to share it.
          </p>
          <Button type="button" variant="outline" className="mt-4" onClick={openPicker} disabled={disabled}>
            <Upload className="size-4" aria-hidden="true" /> Upload invitation card
          </Button>
        </div>
      ) : null}

      {invitation ? (
        <label
          className={cn(
            'flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors',
            authorized ? 'border-emerald-300 bg-emerald-50' : 'border-maroon-900/15 bg-cream-50',
            authorizationError && !authorized && 'border-red-400 bg-red-50',
            disabled && 'cursor-not-allowed opacity-70',
          )}
        >
          <input
            type="checkbox"
            checked={authorized}
            onChange={(event) => onAuthorizedChange(event.target.checked)}
            disabled={disabled}
            className="mt-0.5 size-4.5 shrink-0 accent-maroon-700"
            aria-describedby={authorizationError ? 'invitation-auth-error' : undefined}
          />
          <span className="leading-relaxed text-ink">
            <span className="flex items-center gap-1.5 font-bold text-maroon-900">
              <ShieldCheck className="size-4" aria-hidden="true" /> I have permission to share this invitation card.
            </span>
            <span className="mt-0.5 block text-xs text-ink-soft">
              I am the organizer, or the organizer/family has allowed me to share it on Bhandara.com.
            </span>
          </span>
        </label>
      ) : null}

      {authorizationError && !authorized && invitation ? (
        <p id="invitation-auth-error" role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {authorizationError}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : null}
    </div>
  );
}
