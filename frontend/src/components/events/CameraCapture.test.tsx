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

  it('captures a JPEG preview, records the capture timestamp and returns the file on use', async () => {
    const { stream, stop } = makeFakeStream();
    setMediaDevices({ getUserMedia: vi.fn().mockResolvedValue(stream) });
    mockVideoSize(1600, 1200);

    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' }));
    });

    const onCapture = vi.fn();
    const onOpenChange = vi.fn();
    const before = Date.now();

    render(<CameraCapture open onOpenChange={onOpenChange} onCapture={onCapture} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Capture photo' }));

    expect(await screen.findByAltText('Captured photo preview')).toBeInTheDocument();
    expect(screen.getByText(/Photo captured at/)).toBeInTheDocument();
    expect(drawImage).toHaveBeenCalledTimes(1);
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
  });

  it('explains a blocked camera permission and offers the upload fallback', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    setMediaDevices({ getUserMedia });
    const onSwitchToUpload = vi.fn();

    render(
      <CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} onSwitchToUpload={onSwitchToUpload} />,
    );

    expect(await screen.findByText(/Camera permission was blocked/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Upload a photo from device instead/i }));
    expect(onSwitchToUpload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
  });

  it('reports when live camera capture is not supported in the browser', async () => {
    render(<CameraCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);

    expect((await screen.findAllByText(/Live camera capture is not supported/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Close' }).length).toBeGreaterThan(0);
  });
});
