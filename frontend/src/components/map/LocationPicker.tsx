import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { OSM_ATTRIBUTION, OSM_TILE_URL, createPinIcon } from '@/components/map/leafletIcons';
import { DEFAULT_MAP_CENTER } from '@/lib/constants';

export interface PickedLocation {
  lat: number;
  lng: number;
  label: string;
}

interface LocationPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: { lat: number; lng: number; label?: string } | null;
  onConfirm: (location: PickedLocation) => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
}

interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface Pin {
  lat: number;
  lng: number;
}

const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';

function LocationPickerBody({
  initial,
  onConfirm,
  onClose,
  title,
  description,
  confirmLabel,
}: {
  initial?: { lat: number; lng: number; label?: string } | null;
  onConfirm: (location: PickedLocation) => void;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
}) {
  const [pin, setPin] = useState<Pin | null>(initial ? { lat: initial.lat, lng: initial.lng } : null);
  const [label, setLabel] = useState(initial?.label ?? '');
  const [labelLoading, setLabelLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [geoError, setGeoError] = useState('');
  const [locating, setLocating] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const pickRef = useRef<(lat: number, lng: number, knownLabel?: string) => void>(() => undefined);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    setLabelLoading(true);
    try {
      const params = new URLSearchParams({
        format: 'jsonv2',
        lat: String(lat),
        lon: String(lng),
        zoom: '18',
        addressdetails: '1',
      });
      const response = await fetch(`${NOMINATIM_REVERSE}?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Reverse geocoding failed');
      const data = (await response.json()) as { display_name?: string };
      if (!controller.signal.aborted) {
        setLabel(typeof data.display_name === 'string' ? data.display_name : '');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        // Offline or rate-limited: coordinates still work, so silently keep the label empty.
      }
    } finally {
      if (!controller.signal.aborted) setLabelLoading(false);
    }
  }, []);

  const pickLocation = useCallback(
    (lat: number, lng: number, knownLabel?: string) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      setPin({ lat: roundedLat, lng: roundedLng });
      setGeoError('');
      if (knownLabel !== undefined) {
        reverseAbortRef.current?.abort();
        setLabel(knownLabel);
        setLabelLoading(false);
      } else {
        setLabel('');
        void reverseGeocode(roundedLat, roundedLng);
      }
    },
    [reverseGeocode],
  );

  useEffect(() => {
    pickRef.current = pickLocation;
  }, [pickLocation]);

  // Initialise the Leaflet map inside the dialog.
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const startCenter: [number, number] = initial
      ? [initial.lat, initial.lng]
      : [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng];

    const map = L.map(container, {
      center: startCenter,
      zoom: initial ? 14 : 12,
      scrollWheelZoom: false,
    });
    L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    map.on('click', (event: L.LeafletMouseEvent) => {
      pickRef.current(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    const raf = window.requestAnimationFrame(() => map.invalidateSize());

    return () => {
      window.cancelAnimationFrame(raf);
      reverseAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Map is created once when the dialog body mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the pin marker in sync.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pin) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = L.marker([pin.lat, pin.lng], { icon: createPinIcon('event'), keyboard: false }).addTo(map);
    } else {
      markerRef.current.setLatLng([pin.lat, pin.lng]);
    }
  }, [pin]);

  async function runSearch(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSearchError('Type at least 3 characters — for example “Hazratganj Lucknow”.');
      setResults([]);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      const params = new URLSearchParams({ format: 'jsonv2', limit: '5', q: trimmed, addressdetails: '0' });
      const response = await fetch(`${NOMINATIM_SEARCH}?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Search failed');
      const data = (await response.json()) as NominatimPlace[];
      if (controller.signal.aborted) return;
      if (!Array.isArray(data) || data.length === 0) {
        setSearchError('No places matched that search. Try a landmark, area or city name, or tap the map.');
        return;
      }
      setResults(data.slice(0, 5));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setSearchError('Place search is unavailable right now. You can still tap the map to drop a pin.');
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  function chooseResult(place: NominatimPlace) {
    const lat = Number(place.lat);
    const lng = Number(place.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    pickLocation(lat, lng, place.display_name);
    setResults([]);
    setSearchError('');
    mapRef.current?.setView([lat, lng], 15);
  }

  function useMyLocation() {
    setGeoError('');
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || !navigator.geolocation) {
      setGeoError('Your browser does not support location access. Tap the map to drop a pin instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        pickLocation(lat, lng);
        mapRef.current?.setView([lat, lng], 15);
      },
      () => {
        setLocating(false);
        setGeoError('Could not access your location. Tap the map to drop a pin instead.');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  function handleConfirm() {
    if (!pin) return;
    onConfirm({
      lat: pin.lat,
      lng: pin.lng,
      label: label.trim() || `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`,
    });
    onClose();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-3 px-0 py-3 sm:px-0">
        <div className="space-y-2 px-5 sm:px-6">
          <form onSubmit={runSearch} className="flex gap-2" role="search">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search area, landmark or city (e.g. Gomti Nagar Lucknow)"
                className="pl-10"
                aria-label="Search for a place"
                maxLength={120}
              />
            </div>
            <Button type="submit" variant="outline" className="shrink-0 px-4" disabled={searching}>
              {searching ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
              <span className="hidden sm:inline">Search</span>
            </Button>
          </form>

          {searchError ? (
            <p role="status" className="rounded-xl bg-saffron-50 px-3.5 py-2.5 text-[13px] font-medium text-saffron-900">
              {searchError}
            </p>
          ) : null}

          {results.length > 0 ? (
            <ul className="max-h-40 divide-y divide-maroon-900/8 overflow-y-auto rounded-xl border border-maroon-900/12 bg-white">
              {results.map((place) => (
                <li key={place.place_id}>
                  <button
                    type="button"
                    onClick={() => chooseResult(place)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-sm text-ink transition-colors hover:bg-cream-100 focus-visible:bg-cream-100 focus-visible:outline-none"
                  >
                    <MapPin className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                    <span className="line-clamp-2">{place.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="relative">
          <div ref={mapContainerRef} className="h-[300px] w-full border-y border-maroon-900/10 sm:h-[360px]" />
          <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-maroon-950/80 px-3.5 py-1.5 text-xs font-semibold text-cream-50 shadow-md backdrop-blur-sm">
            Tap anywhere on the map to drop a pin
          </div>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="absolute bottom-3 right-3 z-[500] inline-flex items-center gap-2 rounded-full border border-maroon-900/12 bg-cream-50 px-3.5 py-2 text-xs font-bold text-maroon-800 shadow-lg transition-colors hover:bg-cream-100 disabled:opacity-60"
          >
            {locating ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Crosshair className="size-3.5" aria-hidden="true" />}
            Use my location
          </button>
        </div>

        <div className="space-y-1.5 px-5 sm:px-6">
          {geoError ? (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">
              {geoError}
            </p>
          ) : null}

          <div className="flex items-start gap-3 rounded-xl border border-maroon-900/10 bg-cream-100/70 px-3.5 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-maroon-700 text-cream-50">
              <MapPin className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              {pin ? (
                <>
                  <p className="flex items-center gap-2 font-semibold text-maroon-900">
                    {labelLoading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Finding the address…
                      </>
                    ) : (
                      <span className="line-clamp-2">{label || 'Pinned location'}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        reverseAbortRef.current?.abort();
                        setPin(null);
                        setLabel('');
                        setLabelLoading(false);
                      }}
                      className="ml-auto inline-flex size-6 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-maroon-100 hover:text-maroon-800"
                      aria-label="Clear pin"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-ink-muted">
                    {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-maroon-900">No pin dropped yet</p>
                  <p className="mt-0.5 text-xs text-ink-muted">Search for a place or tap the map to choose the exact spot.</p>
                </>
              )}
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Search results and addresses come from OpenStreetMap Nominatim. If search is slow, simply tap the map.
          </p>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={handleConfirm} disabled={!pin || labelLoading}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </>
  );
}

export function LocationPicker({
  open,
  onOpenChange,
  initial,
  onConfirm,
  title = 'Choose a location',
  description = 'Search for the area or tap the map to drop a pin. We only use this location to find nearby celebrations — it is not saved to your profile.',
  confirmLabel = 'Use this location',
}: LocationPickerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-0 p-0">
        {open ? (
          <LocationPickerBody
            initial={initial}
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            onConfirm={onConfirm}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
