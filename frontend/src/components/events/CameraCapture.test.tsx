import { configure } from '@testing-library/react';

configure({ asyncUtilTimeout: 4000 });

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CameraCapture } from '@/components/events/CameraCapture';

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

let restoreVideoSize: (() => void) | null = null;

function mockVideoSize(width = 1280, height = 960) {
  const proto = HTMLVideoElement.prototype;
  const originalWidth = Object.getOwnPropertyDescriptor(proto, 'videoWidth');
  const originalHeight = Object.getOwnPropertyDescriptor(proto, 'videoHeight');
  Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => width });
  Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => height });
  restoreVideoSize = () => {
    if (originalWidth) Object.defineProperty(proto, 'videoWidth', originalWidth);
    else Reflect.deleteProperty(proto, 'videoWidth');
    if (originalHeight) Object.defineProperty(proto, 'videoHeight', originalHeight);
    else Reflect.deleteProperty(proto, 'videoHeight');
  };
}

function mockCanvas() {
  const drawImage = vi.fn();
  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  const toBlobSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((callback) => {
      callback(new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' }));
    });
  return {
    drawImage,
    restore: () => {
      getContextSpy.mockRestore();
      toBlobSpy.mockRestore();
    },
  };
}

afterEach(() => {
  restoreVideoSize?.();
  restoreVideoSize = null;
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('CameraCapture', () => {
  it('prefers the environment-facing camera and stops all tracks when unmounted', async () => {
    const { stream, stop } = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    setMediaDevices({ getUserMedia });

    const { unmount } = render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);

    expect(await screen.findByRole('button', { name: 'Capture photo' })).toBeInTheDocument();
    expect(screen.getByLabelText('Live camera preview')).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledWith({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
      audio: false,
    });
    expect(stop).not.toHaveBeenCalled();

    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('stops the stream when the visitor cancels the dialog', async () => {
    const { stream, stop } = makeFakeStream();
    setMediaDevices({ getUserMedia: vi.fn().mockResolvedValue(stream) });
    const onOpenChange = vi.fn();

    render(<CameraCapture open onOpenChange={onOpenChange} onCapture={vi.fn()} />);
    // Wait for the live state first: the footer (and its Cancel button) is replaced once the stream is ready,
    // so clicking the "starting" Cancel would hit a detached button.
    await screen.findByRole('button', { name: 'Capture photo' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(stop).toHaveBeenCalled();
  });

  it('stops the previous stream when flipping the camera', async () => {
    const first = makeFakeStream();
    const second = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    setMediaDevices({ getUserMedia });

    const { unmount } = render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Flip camera/i }));

    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(getUserMedia.mock.calls[1]![0]).toMatchObject({ video: { facingMode: { ideal: 'user' } }, audio: false });
    expect(first.stop).toHaveBeenCalled();
    expect(second.stop).not.toHaveBeenCalled();

    // Unmounting releases the second stream too.
    await screen.findByLabelText('Live camera preview');
    unmount();
    expect(second.stop).toHaveBeenCalled();
  });

  it('captures a JPEG preview, records a device-time capture timestamp and returns the file on use', async () => {
    const { stream, stop } = makeFakeStream();
    setMediaDevices({ getUserMedia: vi.fn().mockResolvedValue(stream) });
    mockVideoSize(1600, 1200);
    const canvas = mockCanvas();

    try {
      const onCapture = vi.fn();
      const onOpenChange = vi.fn();
      const before = Date.now();

      render(<CameraCapture open onOpenChange={onOpenChange} onCapture={onCapture} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Capture photo' }));

      expect(await screen.findByAltText('Captured photo preview')).toBeInTheDocument();
      expect(screen.getByText(/Photo captured at .* \(device time\)/)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/verified/i);
      expect(canvas.drawImage).toHaveBeenCalledTimes(1);
      // The camera is released as soon as the shot is taken.
      expect(stop).toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }));

      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onCapture).toHaveBeenCalledTimes(1);
      const [file, capturedAt] = onCapture.mock.calls[0] as [File, string];
      expect(file).toBeInstanceOf(File);
      expect(file.type).toBe('image/jpeg');
      expect(file.name).toMatch(/^camera-capture-\d+\.jpg$/);
      expect(typeof capturedAt).toBe('string');
      const capturedMs = Date.parse(capturedAt);
      expect(capturedMs).toBeGreaterThanOrEqual(before);
      expect(capturedMs).toBeLessThanOrEqual(Date.now() + 1000);
    } finally {
      canvas.restore();
    }
  });

  it('restarts the camera on retake preview and stops the new stream on unmount', async () => {
    const first = makeFakeStream();
    const second = makeFakeStream();
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    setMediaDevices({ getUserMedia });
    mockVideoSize(1600, 1200);
    const canvas = mockCanvas();

    try {
      const { unmount } = render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Capture photo' }));
      expect(await screen.findByAltText('Captured photo preview')).toBeInTheDocument();
      expect(first.stop).toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
      await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
      expect(await screen.findByLabelText('Live camera preview')).toBeInTheDocument();
      expect(screen.queryByAltText('Captured photo preview')).not.toBeInTheDocument();
      expect(second.stop).not.toHaveBeenCalled();

      unmount();
      expect(second.stop).toHaveBeenCalled();
    } finally {
      canvas.restore();
    }
  });

  it('explains a blocked camera permission without offering file uploads and lets the visitor retry', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    setMediaDevices({ getUserMedia });
    const onCapture = vi.fn();

    render(<CameraCapture open onOpenChange={vi.fn()} onCapture={onCapture} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Camera permission was blocked/);
    expect(alert).toHaveTextContent(/browser settings/i);
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(onCapture).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
  });

  it('explains when no usable camera exists or the camera is busy', async () => {
    setMediaDevices({
      getUserMedia: vi.fn().mockRejectedValue(new DOMException('No camera', 'NotFoundError')),
    });
    const first = render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/No usable camera was found/);
    expect(screen.getByRole('alert')).toHaveTextContent(/in-app camera/);
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
    first.unmount();

    setMediaDevices({
      getUserMedia: vi.fn().mockRejectedValue(new DOMException('Camera busy', 'NotReadableError')),
    });
    render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/camera is busy/i);
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
  });

  it('reports when live camera capture is not supported in the browser', async () => {
    render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Live camera capture is not supported/);
    expect(alert).toHaveTextContent(/HTTPS or localhost/);
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Close' }).length).toBeGreaterThan(0);
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});
