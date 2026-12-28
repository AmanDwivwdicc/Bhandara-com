import { useState } from 'react';
import { AlertCircle, Camera, Clock3, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CameraCapture } from '@/components/events/CameraCapture';
import { MAX_EVIDENCE_MB } from '@/lib/constants';
import { createPickedEvidence, type PickedEvidence } from '@/lib/evidence';
import { fileSizeLabel, formatDateTime } from '@/lib/utils';
import type { EvidencePhoto } from '@/types/api';

interface PhotoEvidenceFieldProps {
  evidence: PickedEvidence | null;
  onChange: (next: PickedEvidence | null) => void;
  existingPhoto?: EvidencePhoto | null;
  existingRemoved?: boolean;
  onRemoveExisting?: () => void;
  onRestoreExisting?: () => void;
  disabled?: boolean;
}

/**
 * Primary evidence photo field: live in-app camera capture only.
 * Legacy photos that were uploaded from a device before the camera-only rule are
 * still shown here and stay valid when editing other fields; they can only be
 * replaced with a new camera capture or removed.
 */
export function PhotoEvidenceField({
  evidence,
  onChange,
  existingPhoto = null,
  existingRemoved = false,
  onRemoveExisting,
  onRestoreExisting,
  disabled = false,
}: PhotoEvidenceFieldProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');

  function replaceEvidence(next: PickedEvidence | null) {
    if (evidence) URL.revokeObjectURL(evidence.previewUrl);
    onChange(next);
  }

  function handleCameraCapture(file: File, capturedAt: string) {
    setError('');
    if (file.size > MAX_EVIDENCE_MB * 1024 * 1024) {
      setError(`The captured photo is ${fileSizeLabel(file.size)}. Please retake it within ${MAX_EVIDENCE_MB} MB.`);
      return;
    }
    replaceEvidence(createPickedEvidence(file, capturedAt));
  }

  const showExisting = Boolean(existingPhoto) && !evidence && !existingRemoved;

  return (
    <div className="space-y-3">
      {evidence ? (
        <div className="overflow-hidden rounded-2xl border border-maroon-900/12 bg-white">
          <div className="relative aspect-[16/9] w-full bg-cream-200">
            <img src={evidence.previewUrl} alt="Selected evidence photo preview" className="size-full object-cover" />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-maroon-700 px-2.5 py-1 text-[11px] font-bold text-cream-50 shadow-sm">
              <Camera className="size-3.5" aria-hidden="true" /> Camera capture
            </span>
          </div>
          <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-xs">
              <p className="truncate font-bold text-ink">{evidence.file.name}</p>
              <p className="mt-0.5 text-ink-muted">{fileSizeLabel(evidence.file.size)}</p>
              <p className="mt-1.5 flex items-start gap-1.5 font-medium text-maroon-800">
                <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Captured {formatDateTime(evidence.capturedAt)} (device time)
                  <span className="block font-normal text-ink-muted">
                    Recorded on this device when you pressed the shutter; the server upload time is saved separately.
                  </span>
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCameraOpen(true)} disabled={disabled}>
                <RefreshCw className="size-3.5" aria-hidden="true" /> Retake
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError('');
                  replaceEvidence(null);
                }}
                disabled={disabled}
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Remove
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showExisting && existingPhoto ? (
        <div className="overflow-hidden rounded-2xl border border-maroon-900/12 bg-white">
          <div className="relative aspect-[16/9] w-full bg-cream-200">
            <img src={existingPhoto.imageUrl} alt="Current evidence photo" className="size-full object-cover" />
            <span className="absolute left-3 top-3 rounded-full bg-cream-50 px-2.5 py-1 text-[11px] font-bold text-maroon-900 shadow-sm">
              {existingPhoto.source === 'CAMERA' ? 'Current photo' : 'Current photo · older upload'}
            </span>
          </div>
          <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-ink-soft">
              {existingPhoto.source === 'CAMERA' && existingPhoto.capturedAt ? (
                <p className="flex items-start gap-1.5 font-medium text-maroon-800">
                  <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Captured {formatDateTime(existingPhoto.capturedAt)} (device time)
                    <span className="block font-normal text-ink-muted">
                      Uploaded {formatDateTime(existingPhoto.uploadedAt)}
                    </span>
                  </span>
                </p>
              ) : existingPhoto.source === 'UPLOAD' ? (
                <p>
                  Uploaded from a device on {formatDateTime(existingPhoto.uploadedAt)}. It stays visible if you edit other
                  fields; replacing it requires a new camera photo.
                </p>
              ) : (
                <p>Uploaded {formatDateTime(existingPhoto.uploadedAt)}.</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCameraOpen(true)} disabled={disabled}>
                <Camera className="size-3.5" aria-hidden="true" />
                {existingPhoto.source === 'CAMERA' ? 'Retake' : 'Replace with camera'}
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

      {existingPhoto && existingRemoved && !evidence ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-maroon-900/20 bg-cream-100/70 px-3.5 py-3 text-sm text-ink-soft">
          <span className="font-medium">The current photo will be removed when you save.</span>
          <button
            type="button"
            onClick={() => onRestoreExisting?.()}
            className="text-sm font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
          >
            Undo
          </button>
        </div>
      ) : null}

      {!evidence && !showExisting && !(existingPhoto && existingRemoved) ? (
        <div className="rounded-2xl border-2 border-dashed border-maroon-900/18 bg-cream-100/60 px-4 py-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
            <Camera className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-maroon-900">Take a photo of the venue or celebration</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
            Primary photos must be taken live with your camera — device uploads are not accepted. Captures are JPEG up to{' '}
            {MAX_EVIDENCE_MB} MB, and nothing is sent until you publish.
          </p>
          <div className="mt-4 flex justify-center">
            <Button type="button" onClick={() => setCameraOpen(true)} disabled={disabled}>
              <Camera className="size-4.5" aria-hidden="true" /> Take photo with camera
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : null}

      <CameraCapture open={cameraOpen} onOpenChange={setCameraOpen} onCapture={handleCameraCapture} />
    </div>
  );
}
