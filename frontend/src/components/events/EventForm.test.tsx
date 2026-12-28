import { configure } from '@testing-library/react';

configure({ asyncUtilTimeout: 4000 });

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventForm } from '@/components/events/EventForm';
import { ApiError, api } from '@/lib/api';
import { makeEvent } from '@/test/fixtures';
import { loggedInAuth, TestProviders } from '@/test/render';

vi.mock('@/components/map/LocationPicker', () => ({
  LocationPicker: ({
    open,
    onOpenChange,
    onConfirm,
  }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (picked: { lat: number; lng: number; label: string }) => void;
  }) =>
    open ? (
      <div>
        <p>Mock map picker</p>
        <button
          type="button"
          onClick={() => {
            onConfirm({ lat: 26.8467, lng: 80.9462, label: 'Hazratganj' });
            onOpenChange(false);
          }}
        >
          Use test location
        </button>
      </div>
    ) : null,
}));

function setMediaDevices(value: unknown) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });
}

function mockCameraForCapture() {
  const stop = vi.fn();
  const track = { kind: 'video', stop } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  setMediaDevices({ getUserMedia });

  const proto = HTMLVideoElement.prototype;
  Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => 1280 });
  Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => 960 });

  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const toBlobSpy = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback(new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' }));
  });

  return {
    stop,
    restore: () => {
      getContextSpy.mockRestore();
      toBlobSpy.mockRestore();
      Reflect.deleteProperty(proto, 'videoWidth');
      Reflect.deleteProperty(proto, 'videoHeight');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    },
  };
}

function renderCreateForm(onSuccess = vi.fn()) {
  render(
    <MemoryRouter>
      <TestProviders auth={loggedInAuth()}>
        <EventForm mode="create" eventType="OTHER" onSuccess={onSuccess} />
      </TestProviders>
    </MemoryRouter>,
  );
  return onSuccess;
}

function fillBasicsAndLocation() {
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: 'Community Cleanup Drive' } });
  fireEvent.change(screen.getByLabelText('Venue name'), { target: { value: 'Community Hall' } });
  fireEvent.change(screen.getByLabelText('Full venue address'), {
    target: { value: 'Sector 18, Noida, Uttar Pradesh' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Pin venue on map/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Use test location' }));
}

async function capturePhotoInForm() {
  fireEvent.click(screen.getByRole('button', { name: /Take photo with camera/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Capture photo' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use this photo' }));
  expect(await screen.findByAltText('Selected evidence photo preview')).toBeInTheDocument();
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('EventForm primary evidence', () => {
  it('submits a camera capture with CAMERA source and the device-reported capture time', async () => {
    const camera = mockCameraForCapture();
    const postFormSpy = vi
      .spyOn(api, 'postForm')
      .mockResolvedValue({ success: true, data: makeEvent({ eventName: 'Community Cleanup Drive' }) });

    try {
      const onSuccess = renderCreateForm();

      // Only the invitation card keeps a file input; primary evidence has none.
      const fileInputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
      expect(Array.from(fileInputs).map((input) => input.getAttribute('aria-label'))).toEqual([
        'Upload invitation card',
      ]);

      fillBasicsAndLocation();
      await capturePhotoInForm();

      fireEvent.click(screen.getByRole('button', { name: 'Publish update' }));
      await waitFor(() => expect(postFormSpy).toHaveBeenCalledTimes(1));

      const [path, formData] = postFormSpy.mock.calls[0] as [string, FormData];
      expect(path).toBe('/events');
      expect(formData.get('eventName')).toBe('Community Cleanup Drive');
      expect(formData.get('latitude')).toBe('26.8467');
      expect(formData.get('longitude')).toBe('80.9462');
      expect(formData.get('evidenceSource')).toBe('CAMERA');
      const capturedAt = formData.get('evidenceCapturedAt');
      expect(typeof capturedAt).toBe('string');
      expect(Number.isNaN(Date.parse(String(capturedAt)))).toBe(false);
      const photo = formData.get('evidencePhoto');
      expect(photo).toBeInstanceOf(File);
      expect((photo as File).type).toBe('image/jpeg');
      expect((photo as File).name).toMatch(/^camera-capture-/);

      await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
      expect(camera.stop).toHaveBeenCalled();
    } finally {
      postFormSpy.mockRestore();
      camera.restore();
    }
  });

  it('keeps the form, location and captured photo when the server requires a camera photo', async () => {
    const camera = mockCameraForCapture();
    const postFormSpy = vi
      .spyOn(api, 'postForm')
      .mockRejectedValue(
        new ApiError(400, 'EVIDENCE_CAMERA_REQUIRED', 'Primary event photos must be taken with the in-app camera.'),
      );

    try {
      const onSuccess = renderCreateForm();
      fillBasicsAndLocation();
      await capturePhotoInForm();

      fireEvent.click(screen.getByRole('button', { name: 'Publish update' }));
      expect(await screen.findByText(/Primary photos must be taken with the in-app camera/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Use “Retake” in the Photo evidence section/i).length).toBeGreaterThan(0);

      // Nothing was cleared: fields, location and captured preview are all still there.
      expect(screen.getByLabelText('Event name')).toHaveValue('Community Cleanup Drive');
      expect(screen.getByText('Hazratganj')).toBeInTheDocument();
      expect(screen.getByAltText('Selected evidence photo preview')).toBeInTheDocument();
      expect(onSuccess).not.toHaveBeenCalled();
    } finally {
      postFormSpy.mockRestore();
      camera.restore();
    }
  });

  it('leaves a legacy uploaded photo untouched when editing other fields, while invitation uploads still work', async () => {
    const legacyEvent = makeEvent({
      eventType: 'OTHER',
      eventName: 'Legacy Community Drive',
      venueName: 'Purana Mandir',
      venueAddress: 'Chowk, Lucknow, Uttar Pradesh',
      accessType: 'PUBLIC',
      bhandaraDetails: undefined,
      weddingDetails: undefined,
      evidencePhotos: [
        {
          imageUrl: '/uploads/events/legacy-photo.png',
          source: 'UPLOAD',
          capturedAt: null,
          uploadedAt: '2025-01-15T10:00:00.000Z',
        },
      ],
      invitationCard: null,
    });
    const patchFormSpy = vi.spyOn(api, 'patchForm').mockResolvedValue({ success: true, data: legacyEvent });

    try {
      render(
        <MemoryRouter>
          <TestProviders auth={loggedInAuth()}>
            <EventForm mode="edit" eventType="OTHER" initialEvent={legacyEvent} onSuccess={vi.fn()} />
          </TestProviders>
        </MemoryRouter>,
      );

      expect(screen.getByAltText('Current evidence photo')).toHaveAttribute(
        'src',
        '/uploads/events/legacy-photo.png',
      );
      expect(screen.getByText(/Uploaded from a device on/i)).toBeInTheDocument();
      // The only file input left in the form belongs to the invitation card.
      const fileInputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
      expect(Array.from(fileInputs).map((input) => input.getAttribute('aria-label'))).toEqual([
        'Upload invitation card',
      ]);

      // Invitation card uploads are untouched by the primary-evidence restriction.
      const invitation = new File(['%PDF-1.4'], 'invite.pdf', { type: 'application/pdf' });
      fireEvent.change(screen.getByLabelText('Upload invitation card'), { target: { files: [invitation] } });
      fireEvent.click(screen.getByRole('checkbox', { name: /permission to share this invitation card/i }));

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(patchFormSpy).toHaveBeenCalledTimes(1));

      const [path, formData] = patchFormSpy.mock.calls[0] as [string, FormData];
      expect(path).toBe(`/events/${legacyEvent.id}`);
      // Untouched legacy primary photo: nothing sent for it, so the server keeps it as-is.
      expect(formData.get('evidencePhoto')).toBeNull();
      expect(formData.get('evidenceSource')).toBeNull();
      expect(formData.get('evidenceCapturedAt')).toBeNull();
      expect(formData.get('removeEvidencePhoto')).toBeNull();
      // Invitation upload is still sent with explicit authorization.
      expect(formData.get('invitationCard')).toBeInstanceOf(File);
      expect(formData.get('invitationAuthorized')).toBe('true');
      expect(formData.get('eventName')).toBe('Legacy Community Drive');
    } finally {
      patchFormSpy.mockRestore();
    }
  });
});
