import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { OSM_ATTRIBUTION, OSM_TILE_URL, createPinIcon } from '@/components/map/leafletIcons';
import { EVENT_TYPE_MAP } from '@/lib/constants';
import { formatShortDateTime } from '@/lib/utils';
import type { AccessType, EventType } from '@/types/api';

export interface MapEvent {
  id: string;
  eventName: string;
  eventType: EventType;
  accessType: AccessType;
  venueName: string;
  eventDateTime: string;
  location: { type: 'Point'; coordinates: [number, number] };
  distanceKm?: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

interface EventMapProps {
  events?: MapEvent[];
  center?: LatLng;
  zoom?: number;
  userLocation?: LatLng | null;
  /** Fit the viewport around all markers instead of using center/zoom. */
  fitToMarkers?: boolean;
  className?: string;
}

/** Leaflet + OpenStreetMap wrapper used on Explore (many pins) and event details (one pin). */
export function EventMap({
  events = [],
  center,
  zoom = 12,
  userLocation = null,
  fitToMarkers = false,
  className,
}: EventMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const eventLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);

  // Depend on primitive coordinates rather than object identity so parent re-renders never reset the map.
  const centerLat = center?.lat ?? null;
  const centerLng = center?.lng ?? null;
  const userLat = userLocation?.lat ?? null;
  const userLng = userLocation?.lng ?? null;

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialCenter = center ?? { lat: 26.8467, lng: 80.9462 };
    const map = L.map(container, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom,
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const eventLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    eventLayerRef.current = eventLayer;

    // Make sure the map renders correctly after layout changes (dialogs, responsive panels).
    const invalidate = () => map.invalidateSize();
    const raf = window.requestAnimationFrame(invalidate);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(invalidate);
      observer.observe(container);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      eventLayerRef.current = null;
      userMarkerRef.current = null;
    };
    // Only run on mount; later prop changes are handled by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update event markers + viewport.
  useEffect(() => {
    const map = mapRef.current;
    const layer = eventLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const points: L.LatLngExpression[] = [];

    for (const event of events) {
      const [lng, lat] = event.location.coordinates;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      points.push([lat, lng]);

      const marker = L.marker([lat, lng], {
        icon: createPinIcon('event'),
        title: event.eventName,
        keyboard: true,
      });

      const popup = document.createElement('div');
      popup.className = 'bh-popup';

      const category = document.createElement('span');
      category.textContent = `${EVENT_TYPE_MAP[event.eventType].label} · ${event.venueName}`;
      category.style.cssText = 'display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#a25012;';

      const title = document.createElement('span');
      title.className = 'bh-popup__title';
      title.textContent = event.eventName;

      const meta = document.createElement('span');
      meta.className = 'bh-popup__meta';
      const distanceText =
        event.distanceKm !== undefined
          ? ` · ${event.distanceKm < 1 ? `${Math.round(event.distanceKm * 1000)} m` : `${event.distanceKm.toFixed(1)} km`} away`
          : '';
      meta.textContent = `${formatShortDateTime(event.eventDateTime)}${distanceText}`;

      const link = document.createElement('a');
      link.className = 'bh-popup__link';
      link.href = `/events/${event.id}`;
      link.textContent = 'View details →';
      link.addEventListener('click', (clickEvent) => {
        clickEvent.preventDefault();
        navigateRef.current(`/events/${event.id}`);
      });

      popup.append(category, title, meta, link);
      marker.bindPopup(popup, { closeButton: true, maxWidth: 240 });
      marker.addTo(layer);
    }

    if (fitToMarkers) {
      const boundsPoints: L.LatLngExpression[] = [...points];
      if (userLat !== null && userLng !== null) boundsPoints.push([userLat, userLng]);
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0]!, Math.max(zoom, 14), { animate: false });
      } else if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 15, animate: false });
      } else if (centerLat !== null && centerLng !== null) {
        map.setView([centerLat, centerLng], zoom, { animate: false });
      }
    } else if (centerLat !== null && centerLng !== null) {
      map.setView([centerLat, centerLng], zoom, { animate: false });
    }
  }, [events, centerLat, centerLng, zoom, userLat, userLng, fitToMarkers]);

  // Blue "you are here" marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLat !== null && userLng !== null) {
      userMarkerRef.current = L.marker([userLat, userLng], {
        icon: createPinIcon('user'),
        title: 'Your location',
        interactive: false,
        zIndexOffset: -100,
      }).addTo(map);
    }
  }, [userLat, userLng]);

  return (
    <div
      ref={containerRef}
      className={className ?? 'h-80 w-full'}
      role="application"
      aria-label="Map showing celebrations on OpenStreetMap"
    />
  );
}
