import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
  VideoOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatTime } from '@/lib/utils';

interface CameraCaptureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the captured JPEG file and the exact capture time (ISO). */
  onCapture: (file: File, capturedAt: string) => void;
  /** Optional: lets the visitor fall back to the regular file upload picker. */
  onSwitchToUpload?: () => void;
}

type CameraStatus = 'starting' | 'live' | 'captured' | 'error';
type FacingMode = 'environment' | 'user';

function cameraErrorMessage(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return 'Camera permission was blocked. Allow camera access in your browser settings, or upload a photo from your device instead.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this device. You can upload a photo from your device instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is busy or could not be started. Close other apps using the camera, or upload a photo instead.';
  }
  return 'Could not start the camera. Please try again, or upload a photo from your device instead.';
}

function CameraCaptureBody({
  onCapture,
  onClose,
  onSwitchToUpload,
}: {
  onCapture: (file: File, capturedAt: string) => void;
  onClose: () => void;
  onSwitchToUpload?: () => void;
}) {
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [facing, setFacing] = useState<FacingMode>('environment');
  const [errorText, setErrorText] = useState('');
  const [captured, setCaptured] = useState<{ file: File; previewUrl: string; capturedAt: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const attemptRef = useRef(0);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: FacingMode) => {
      attemptRef.current += 1;
      const attempt = attemptRef.current;
      stopStream();
      setErrorText('');

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorText(
          'Live camera capture is not supported in this browser (it usually needs HTTPS or localhost). Upload a photo from your device instead.',
        );
        return;
      }

      setStatus('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        // The dialog was closed or another attempt started while permission was pending.
        if (attempt !== attemptRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        setStatus('live');
      } catch (error) {
        if (attempt !== attemptRef.current) return;
        stopStream();
        setStatus('error');
        setErrorText(cameraErrorMessage(error));
      }
    },
    [stopStream],
  );

  // Start the camera when the dialog opens and release it on close/unmount.
  useEffect(() => {
    // Deferred to a timer so the first state update happens outside the effect body.
    const timer = window.setTimeout(() => {
      void startCamera('environment');
    }, 0);
    return () => {
      window.clearTimeout(timer);
      attemptRef.current += 1;
      stopStream();
    };
  }, [startCamera, stopStream]);

  // Revoke the captured preview object URL when it is replaced or the dialog closes.
  useEffect(() => {
    return () => {
      if (captured) URL.revokeObjectURL(captured.previewUrl);
    };
  }, [captured]);

  // Attach the live stream once the <video> element is on screen.
  useEffect(() => {
    if (status !== 'live') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => {
      // Autoplay can occasionally be blocked; the stream still shows once the visitor taps the video.
    });
  }, [status]);

  function handleCapture() {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      setErrorText('The camera picture is not ready yet. Wait a moment and try again.');
      return;
    }

    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      setErrorText('Could not capture the photo in this browser. Please try uploading a photo instead.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Capture time is recorded at the moment the shutter is pressed — separately from upload time.
    const capturedAt = new Date().toISOString();

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setErrorText('Could not capture the photo. Please try again.');
          return;
        }
        const file = new File([blob], `camera-capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        setCaptured({ file, previewUrl, capturedAt });
        setErrorText('');
        setStatus('captured');
        // Stop the camera as soon as the shot is taken; it is restarted if the visitor retakes.
        stopStream();
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleRetake() {
    setCaptured(null);
    void startCamera(facing);
  }

  function handleUsePhoto() {
    if (!captured) return;
    onCapture(captured.file, captured.capturedAt);
    onClose();
  }

  function handleSwitchCamera() {
    const next: FacingMode = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    void startCamera(next);
  }

  function handleClose() {
    stopStream();
    onClose();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Take a photo</DialogTitle>
        <DialogDescription>
          Use your camera to capture the venue, bhandara, or decorations. The capture time is saved separately from
          the upload time.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-3 py-3">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-maroon-950 ring-1 ring-maroon-900/15">
          {status === 'starting' ? (
            <div className="flex size-full flex-col items-center justify-center gap-3 text-cream-100">
              <Loader2 className="size-8 animate-spin text-saffron-300" aria-hidden="true" />
              <p className="text-sm font-semibold">Starting camera…</p>
              <p className="max-w-xs px-4 text-center text-xs text-cream-200/75">
                If your browser asks for camera permission, choose Allow.
              </p>
            </div>
          ) : null}

          {status === 'live' ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                aria-label="Live camera preview"
                className="size-full object-cover"
              />
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-md">
                <span className="size-1.5 animate-pulse rounded-full bg-white" /> Live
              </span>
              <div className="pointer-events-none absolute inset-5 rounded-xl border-2 border-dashed border-cream-50/45" />
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-maroon-950/75 px-3 py-1.5 text-xs font-bold text-cream-50 backdrop-blur-sm transition-colors hover:bg-maroon-950"
              >
                <SwitchCamera className="size-3.5" aria-hidden="true" /> Flip camera
              </button>
            </>
          ) : null}

          {status === 'captured' && captured ? (
            <img src={captured.previewUrl} alt="Captured photo preview" className="size-full object-contain" />
          ) : null}

          {status === 'error' ? (
            <div className="flex size-full flex-col items-center justify-center gap-3 px-5 text-center text-cream-100">
              <span className="grid size-12 place-items-center rounded-2xl bg-cream-50/10">
                <VideoOff className="size-6 text-saffron-300" aria-hidden="true" />
              </span>
              <p className="max-w-sm text-sm leading-relaxed text-cream-100/90">{errorText}</p>
            </div>
          ) : null}
        </div>

        {status === 'captured' && captured ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
            <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Photo captured at {formatTime(captured.capturedAt)}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-800/85">
                Happy with the shot? Use this photo, or retake it. Nothing is uploaded until you publish the update.
              </p>
            </div>
          </div>
        ) : null}

        {status === 'error' && onSwitchToUpload ? (
          <button
            type="button"
            onClick={onSwitchToUpload}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-maroon-900/25 bg-cream-100/70 px-4 py-3 text-sm font-bold text-maroon-800 transition-colors hover:bg-cream-100"
          >
            <Upload className="size-4" aria-hidden="true" /> Upload a photo from device instead
          </button>
        ) : null}

        {status === 'error' && errorText && !onSwitchToUpload ? (
          <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {errorText}
          </p>
        ) : null}

        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
          <ImageIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Only capture what you are allowed to photograph. Please avoid taking pictures of guests’ faces without
          permission.
        </p>
      </DialogBody>

      <DialogFooter>
        {status === 'live' ? (
          <>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCapture} className="sm:min-w-44">
              <Camera className="size-4.5" aria-hidden="true" /> Capture photo
            </Button>
          </>
        ) : null}

        {status === 'starting' ? (
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
        ) : null}

        {status === 'captured' ? (
          <>
            <Button type="button" variant="outline" onClick={handleRetake}>
              <RotateCcw className="size-4" aria-hidden="true" /> Retake
            </Button>
            <Button type="button" onClick={handleUsePhoto}>
              <Check className="size-4.5" aria-hidden="true" /> Use this photo
            </Button>
          </>
        ) : null}

        {status === 'error' ? (
          <>
            <Button type="button" variant="outline" onClick={handleClose}>
              Close
            </Button>
            <Button type="button" onClick={() => void startCamera(facing)}>
              <RefreshCw className="size-4" aria-hidden="true" /> Try again
            </Button>
          </>
        ) : null}
      </DialogFooter>
    </>
  );
}

/**
 * In-browser camera dialog using getUserMedia. The rear/environment camera is preferred.
 * All media tracks are stopped when the dialog closes, unmounts, or after a capture.
 */
export function CameraCapture({ open, onOpenChange, onCapture, onSwitchToUpload }: CameraCaptureProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-xl">
        {open ? (
          <CameraCaptureBody
            onCapture={onCapture}
            onClose={() => onOpenChange(false)}
            onSwitchToUpload={onSwitchToUpload}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
