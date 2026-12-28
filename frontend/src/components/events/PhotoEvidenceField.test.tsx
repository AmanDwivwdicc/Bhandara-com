import { configure } from '@testing-library/react';

configure({ asyncUtilTimeout: 4000 });

import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhotoEvidenceField } from '@/components/events/PhotoEvidenceField';
import type { PickedEvidence } from '@/lib/evidence';
import type { EvidencePhoto } from '@/types/api';

function makeFakeStream() {
  const stop = vi.fn();
  const track = { kind: 'video', stop } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, stop };
}

function setMediaDevices(value: unknown) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });
}

function mockVideoSize(width = 1280, height = 960) {
  const proto = HTMLVideoElement.prototype;
  Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => width });
  Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => height });
}

function mockCanvas() {
  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const toBlobSpy = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback(new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' }));
  });
  return () => {
    getContextSpy.mockRestore();
    toBlobSpy.mockRestore();
  };
}

function StatefulEvidenceField({
  existingPhoto = null,
  onRemoveExisting,
}: {
  existingPhoto?: EvidencePhoto | null;
  onRemoveExisting?: () => void;
}) {
  const [evidence, setEvidence] = useState<PickedEvidence | null>(null);
  return (
    <PhotoEvidenceField
      evidence={evidence}
      onChange={setEvidence}
      existingPhoto={existingPhoto}
      onRemoveExisting={onRemoveExisting}
    />
  );
}

const legacyPhoto: EvidencePhoto = {
  imageUrl: '/uploads/events/legacy-photo.png',
  source: 'UPLOAD',
  capturedAt: null,
  uploadedAt: '2025-01-15T10:00:00.000Z',
};

afterEach(() => {
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('PhotoEvidenceField (camera-only primary evidence)', () => {
  it('offers only the in-app camera and requests permission only after an explicit click', async () => {
    const { stream, stop } = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    setMediaDevices({ getUserMedia });

    const { unmount } = render(<StatefulEvidenceField />);

    expect(getUserMedia).not.toHaveBeenCalled();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
    expect(screen.getByText(/device uploads are not accepted/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Take photo with camera/i }));
    expect(await screen.findByRole('button', { name: 'Capture photo' })).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    // Closing the dialog releases the camera.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(stop).toHaveBeenCalled());
    unmount();
  });

  it('captures, previews with device-time wording, allows retake and removal without any upload control', async () => {
    const first = makeFakeStream();
    const second = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    setMediaDevices({ getUserMedia });
    mockVideoSize(1600, 1200);
    const restoreCanvas = mockCanvas();

    try {
      render(<StatefulEvidenceField />);
      fireEvent.click(screen.getByRole('button', { name: /Take photo with camera/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Capture photo' }));
      expect(await screen.findByAltText('Captured photo preview')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }));

      const preview = await screen.findByAltText('Selected evidence photo preview');
      expect(preview).toBeInTheDocument();
      expect(screen.getByText('Camera capture')).toBeInTheDocument();
      expect(screen.getByText(/Captured .* \(device time\)/)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/verified/i);
      expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
      expect(document.querySelector('input[type="file"]')).toBeNull();

      // Retake re-opens the camera dialog (and requests the camera again).
      fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
      await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
      expect(await screen.findByRole('button', { name: 'Capture photo' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(second.stop).toHaveBeenCalled());

      // Removing the captured photo returns to the camera-only empty state.
      fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
      expect(screen.queryByAltText('Selected evidence photo preview')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Take photo with camera/i })).toBeInTheDocument();
    } finally {
      restoreCanvas();
    }
  });

  it('keeps legacy uploaded photos visible and replaceable only with a camera capture or removable', async () => {
    const { stream, stop } = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    setMediaDevices({ getUserMedia });
    const onRemoveExisting = vi.fn();

    render(<StatefulEvidenceField existingPhoto={legacyPhoto} onRemoveExisting={onRemoveExisting} />);

    expect(screen.getByAltText('Current evidence photo')).toHaveAttribute('src', '/uploads/events/legacy-photo.png');
    expect(screen.getByText(/older upload/i)).toBeInTheDocument();
    expect(screen.getByText(/Uploaded from a device on/i)).toBeInTheDocument();
    expect(screen.getByText(/replacing it requires a new camera photo/i)).toBeInTheDocument();

    // No file picker or upload action remains for primary evidence.
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Replace with camera/i }));
    expect(await screen.findByRole('button', { name: 'Capture photo' })).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(stop).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemoveExisting).toHaveBeenCalledTimes(1);
  });

  it('labels an existing camera photo with device time and offers retake or remove', () => {
    const onRemoveExisting = vi.fn();
    render(
      <PhotoEvidenceField
        evidence={null}
        onChange={vi.fn()}
        existingPhoto={{
          ...legacyPhoto,
          source: 'CAMERA',
          capturedAt: '2026-12-20T09:30:00.000Z',
        }}
        onRemoveExisting={onRemoveExisting}
      />,
    );

    expect(screen.getByText('Current photo')).toBeInTheDocument();
    expect(screen.getByText(/Captured .* \(device time\)/)).toBeInTheDocument();
    expect(screen.getByText(/Uploaded /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retake' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemoveExisting).toHaveBeenCalledTimes(1);
  });

  it('shows the pending-removal state with an undo action', () => {
    const onRestoreExisting = vi.fn();
    render(
      <PhotoEvidenceField
        evidence={null}
        onChange={vi.fn()}
        existingPhoto={legacyPhoto}
        existingRemoved
        onRemoveExisting={vi.fn()}
        onRestoreExisting={onRestoreExisting}
      />,
    );

    expect(screen.getByText(/The current photo will be removed when you save/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onRestoreExisting).toHaveBeenCalledTimes(1);
  });
});
