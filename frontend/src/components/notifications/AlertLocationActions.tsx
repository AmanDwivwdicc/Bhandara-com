import { useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button } from '@/components/ui/button';
import { useSaveAlertLocation } from '@/hooks/useNotifications';
import { errorMessage } from '@/lib/api';
import { requestDeviceLocation } from '@/lib/notifications';
import type { NotificationPreferences } from '@/types/api';

interface AlertLocationActionsProps {
  deviceLabel?: string;
  mapLabel?: string;
  initialLocation?: { lat: number; lng: number; label: string } | null;
  onSaved?: (preferences: NotificationPreferences) => void;
  disabled?: boolean;
}

/**
 * Shared controls for setting the private alert location: a one-off device
 * position read (only on click) or a manual choice via the existing map picker.
 */
export function AlertLocationActions({
  deviceLabel = 'Use my location',
  mapLabel = 'Choose on map',
  initialLocation = null,
  onSaved,
  disabled = false,
}: AlertLocationActionsProps) {
  const saveLocation = useSaveAlertLocation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = locating || saveLocation.isPending;

  async function locateOnDevice() {
    setError(null);
    setLocating(true);
    const result = await requestDeviceLocation();
    if (!result.ok) {
      setLocating(false);
      setError(result.message);
      return;
    }
    try {
      const preferences = await saveLocation.mutateAsync({
        lat: result.lat,
        lng: result.lng,
        source: 'DEVICE',
      });
      onSaved?.(preferences);
    } catch (caught) {
      setError(errorMessage(caught, 'Could not save your alert location. Please try again.'));
    } finally {
      setLocating(false);
    }
  }

  async function saveMapLocation(picked: PickedLocation) {
    setError(null);
    try {
      const preferences = await saveLocation.mutateAsync({
        lat: picked.lat,
        lng: picked.lng,
        source: 'MANUAL',
        ...(picked.label ? { label: picked.label } : {}),
      });
      setPickerOpen(false);
      onSaved?.(preferences);
    } catch (caught) {
      setError(errorMessage(caught, 'Could not save your alert location. Please try again.'));
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          onClick={() => void locateOnDevice()}
          disabled={disabled || busy}
          loading={locating}
        >
          {locating ? null : <Crosshair className="size-4" aria-hidden="true" />}
          {locating ? 'Finding your location…' : deviceLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setPickerOpen(true)}
          disabled={disabled || busy}
        >
          <MapPin className="size-4" aria-hidden="true" /> {mapLabel}
        </Button>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800"
        >
          {error}
        </p>
      ) : null}
      <LocationPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        initial={initialLocation}
        title="Choose your alert area"
        description="Search for an area or tap the map (you can fine-tune it by tapping again). This point is only used to match new events within 10 km and is never shown publicly."
        confirmLabel="Use this alert area"
        onConfirm={(picked) => void saveMapLocation(picked)}
      />
    </div>
  );
}
