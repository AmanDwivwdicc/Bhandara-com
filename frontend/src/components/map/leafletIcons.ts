import L from 'leaflet';

/** Custom div icons avoid Leaflet's default marker images, which break under bundlers. */
export function createPinIcon(kind: 'event' | 'user' = 'event'): L.DivIcon {
  return L.divIcon({
    className: 'bh-marker-wrapper',
    html: `<div class="bh-marker${kind === 'user' ? ' bh-marker--user' : ''}"><span class="bh-marker__dot"></span></div>`,
    iconSize: [30, 38],
    iconAnchor: [15, 34],
    popupAnchor: [0, -34],
  });
}

export const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';
