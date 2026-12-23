import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Clock3,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CameraCapture } from '@/components/events/CameraCapture';
import { MAX_EVIDENCE_MB } from '@/lib/constants';
import {
  EVIDENCE_ACCEPT,
  createPickedEvidence,
  detectEvidenceKind,
  type PickedEvidence,
} from '@/lib/evidence';
import { cn, fileSizeLabel, formatDateTime } from '@/lib/utils';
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
 * Evidence photo picker: live in-browser camera capture (preferred) or a regular file upload.
 * Camera captures carry their own capture timestamp; uploaded files never do.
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');

  function replaceEvidence(next: PickedEvidence | null) {
    if (evidence) URL.revokeObjectURL(evidence.previewUrl);
    onChange(next);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');

    if (detectEvidenceKind(file) === 'unknown') {
      setError('Please choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_EVIDENCE_MB * 1024 * 1024) {
      setError(`That photo is ${fileSizeLabel(file.size)}. Please choose an image under ${MAX_EVIDENCE_MB} MB.`);
      return;
    }
    replaceEvidence(createPickedEvidence(file, 'UPLOAD', null));
  }

  function handleCameraCapture(file: File, capturedAt: string) {
    setError('');
    if (file.size > MAX_EVIDENCE_MB * 1024 * 1024) {
      setError(`The captured photo is ${fileSizeLabel(file.size)}. Please retake it or upload a smaller image.`);
      return;
    }
    replaceEvidence(createPickedEvidence(file, 'CAMERA', capturedAt));
  }

  function openUploadPicker() {
    inputRef.current?.click();
  }

  const showExisting = Boolean(existingPhoto) && !evidence && !existingRemoved;

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={EVIDENCE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={handleFileChange}
        aria-label="Upload evidence photo from device"
        disabled={disabled}
      />

      {evidence ? (
        <div className="overflow-hidden rounded-2xl border border-maroon-900/12 bg-white">
          <div className="relative aspect-[16/9] w-full bg-cream-200">
            <img src={evidence.previewUrl} alt="Selected evidence photo preview" className="size-full object-cover" />
            <span
              className={cn(
                'absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm',
                evidence.source === 'CAMERA' ? 'bg-maroon-700 text-cream-50' : 'bg-cream-50 text-maroon-900',
              )}
            >
              {evidence.source === 'CAMERA' ? (
                <>
                  <Camera className="size-3.5" aria-hidden="true" /> Camera capture
                </>
              ) : (
                <>
                  <Upload className="size-3.5" aria-hidden="true" /> Uploaded from device
                </>
              )}
            </span>
          </div>
          <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-xs">
              <p className="truncate font-bold text-ink">{evidence.file.name}</p>
              <p className="mt-0.5 text-ink-muted">{fileSizeLabel(evidence.file.size)}</p>
              {evidence.source === 'CAMERA' && evidence.capturedAt ? (
                <p className="mt-1.5 flex items-start gap-1.5 font-medium text-maroon-800">
                  <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Captured {formatDateTime(evidence.capturedAt)}
                    <span className="block font-normal text-ink-muted">Saved separately from the upload time.</span>
                  </span>
                </p>
              ) : (
                <p className="mt-1.5 text-ink-muted">No capture timestamp — uploads are labelled as device uploads.</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {evidence.source === 'CAMERA' ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setCameraOpen(true)} disabled={disabled}>
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Retake
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={openUploadPicker} disabled={disabled}>
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Change
                </Button>
              )}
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
              Current photo
            </span>
          </div>
          <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-ink-soft">
              {existingPhoto.source === 'CAMERA' && existingPhoto.capturedAt ? (
                <p className="flex items-start gap-1.5 font-medium text-maroon-800">
                  <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Captured {formatDateTime(existingPhoto.capturedAt)}
                    <span className="block font-normal text-ink-muted">
                      Uploaded {formatDateTime(existingPhoto.uploadedAt)}
                    </span>
                  </span>
                </p>
              ) : (
                <p>Uploaded from a device on {formatDateTime(existingPhoto.uploadedAt)}.</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCameraOpen(true)} disabled={disabled}>
                <Camera className="size-3.5" aria-hidden="true" /> Retake
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={openUploadPicker} disabled={disabled}>
                <Upload className="size-3.5" aria-hidden="true" /> Upload new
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
            <ImageIcon className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-maroon-900">Add a photo of the venue or celebration</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
            Optional, but a real photo helps people trust the update. JPG, PNG or WebP up to {MAX_EVIDENCE_MB} MB.
          </p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <Button type="button" onClick={() => setCameraOpen(true)} disabled={disabled}>
              <Camera className="size-4.5" aria-hidden="true" /> Take photo with camera
            </Button>
            <Button type="button" variant="outline" onClick={openUploadPicker} disabled={disabled}>
              <Upload className="size-4" aria-hidden="true" /> Upload a photo
            </Button>
          </div>
        </div>
      ) : null}

      {evidence ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setCameraOpen(true)} disabled={disabled}>
            <Camera className="size-3.5" aria-hidden="true" /> {evidence.source === 'CAMERA' ? 'Retake with camera' : 'Use camera instead'}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={openUploadPicker} disabled={disabled}>
            <Upload className="size-3.5" aria-hidden="true" /> Upload instead
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : null}

      <CameraCapture
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onCapture={handleCameraCapture}
        onSwitchToUpload={() => {
          setCameraOpen(false);
          openUploadPicker();
        }}
      />
    </div>
  );
}
