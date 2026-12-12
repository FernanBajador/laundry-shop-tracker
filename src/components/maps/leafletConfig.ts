import L from 'leaflet';

// Mati City, Davao Oriental, Philippines — strict door-to-door service area
export const MATI_CENTER: [number, number] = [6.9551, 126.2166];
export const MATI_BOUNDS_SW: [number, number] = [6.80, 126.11];
export const MATI_BOUNDS_NE: [number, number] = [7.08, 126.36];
export const MATI_BOUNDS = L.latLngBounds(MATI_BOUNDS_SW, MATI_BOUNDS_NE);

export const DEFAULT_MAP_CENTER: [number, number] = MATI_CENTER;
export const DEFAULT_MAP_ZOOM = 14;
export const MATI_MIN_ZOOM = 12;
export const MATI_MAX_ZOOM = 19;
export const PINNED_MAP_ZOOM = 16;

export const MATI_OUT_OF_BOUNDS_MESSAGE =
  'Door-to-door pick-up & delivery is currently available within Mati City, Davao Oriental only. Please pin a location inside Mati City.';

export interface MatiBarangayShortcut {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export const MATI_BARANGAY_SHORTCUTS: readonly MatiBarangayShortcut[] = [
  {
    name: 'Central',
    address: 'Brgy. Central, Mati City, Davao Oriental',
    lat: 6.9551,
    lng: 126.2166,
  },
  {
    name: 'Matiao',
    address: 'Brgy. Matiao, Mati City, Davao Oriental',
    lat: 6.9604,
    lng: 126.2405,
  },
  {
    name: 'Dahican',
    address: 'Brgy. Dahican, Mati City, Davao Oriental',
    lat: 6.9234,
    lng: 126.2781,
  },
  {
    name: 'Sainz',
    address: 'Brgy. Sainz, Mati City, Davao Oriental',
    lat: 6.9698,
    lng: 126.2082,
  },
  {
    name: 'Guang-guang',
    address: 'Guang-guang, Brgy. Dahican, Mati City, Davao Oriental',
    lat: 6.9422,
    lng: 126.2572,
  },
  {
    name: 'Badas',
    address: 'Brgy. Badas, Mati City, Davao Oriental',
    lat: 6.9062,
    lng: 126.1972,
  },
  {
    name: 'Dawan',
    address: 'Brgy. Dawan, Mati City, Davao Oriental',
    lat: 6.9296,
    lng: 126.1704,
  },
  {
    name: 'Don Martin Marundan',
    address: 'Brgy. Don Martin Marundan, Mati City, Davao Oriental',
    lat: 6.9935,
    lng: 126.2194,
  },
] as const;

export type MapTileStyle = 'street' | 'satellite';

export const MAP_TILE_CONFIG = {
  street: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    maxNativeZoom: 19,
    maxZoom: 19,
  },
  satellite: {
    // Esri World Imagery uses {z}/{y}/{x} order; cap native zoom at 17 so z18-19 upscale cleanly
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelsUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxNativeZoom: 17,
    maxZoom: 19,
  },
} as const;

export function createMapTileLayer(style: MapTileStyle = 'street'): L.Layer {
  if (style === 'satellite') {
    const imagery = L.tileLayer(MAP_TILE_CONFIG.satellite.url, {
      attribution: MAP_TILE_CONFIG.satellite.attribution,
      maxNativeZoom: MAP_TILE_CONFIG.satellite.maxNativeZoom,
      maxZoom: MAP_TILE_CONFIG.satellite.maxZoom,
      zIndex: 1,
    });
    const labels = L.tileLayer(MAP_TILE_CONFIG.satellite.labelsUrl, {
      attribution: '',
      maxNativeZoom: MAP_TILE_CONFIG.satellite.maxNativeZoom,
      maxZoom: MAP_TILE_CONFIG.satellite.maxZoom,
      zIndex: 2,
    });
    return L.layerGroup([imagery, labels]);
  }

  return L.tileLayer(MAP_TILE_CONFIG.street.url, {
    attribution: MAP_TILE_CONFIG.street.attribution,
    maxNativeZoom: MAP_TILE_CONFIG.street.maxNativeZoom,
    maxZoom: MAP_TILE_CONFIG.street.maxZoom,
  });
}

/**
 * Custom pure-CSS Apple-Blue pin marker with pulsing halo.
 * Uses explicit non-zero dimensions so it never collapses or hides behind tiles.
 */
export function createApplePinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'freshpress-map-pin-icon',
    html: `
      <div class="freshpress-map-pin-wrapper" aria-hidden="true">
        <span class="freshpress-map-pin-halo"></span>
        <span class="freshpress-map-pin-teardrop">
          <span class="freshpress-map-pin-core"></span>
        </span>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });
}

export function isValidCoordinatePair(
  lat: number | null | undefined,
  lng: number | null | undefined,
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isWithinMatiBounds(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  if (!isValidCoordinatePair(lat, lng)) return false;
  return MATI_BOUNDS.contains([lat, lng as number]);
}

export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export interface NominatimSearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
}

async function fetchBoundedMatiNominatim(
  query: string,
  signal?: AbortSignal,
): Promise<NominatimSearchResult[]> {
  // Nominatim viewbox format: left(minLon),top(maxLat),right(maxLon),bottom(minLat)
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ph&viewbox=126.11,7.08,126.36,6.80&bounded=1&limit=6&addressdetails=1&q=${encodeURIComponent(query)}`;

  const response = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Address search failed (${response.status}).`);
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) return [];

  return data.filter((item): item is NominatimSearchResult => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('display_name' in item) ||
      !('lat' in item) ||
      !('lon' in item)
    ) {
      return false;
    }
    const lat = Number.parseFloat(String((item as NominatimSearchResult).lat));
    const lon = Number.parseFloat(String((item as NominatimSearchResult).lon));
    return isWithinMatiBounds(lat, lon);
  });
}

export async function searchNominatim(
  query: string,
  signal?: AbortSignal,
): Promise<NominatimSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const primaryResults = await fetchBoundedMatiNominatim(trimmed, signal);
  if (primaryResults.length > 0 || /\bmati\b/i.test(trimmed)) {
    return primaryResults;
  }

  // Fallback retry scoped explicitly to Mati City, Davao Oriental (still strictly bounds-filtered)
  return fetchBoundedMatiNominatim(
    `${trimmed}, Mati City, Davao Oriental`,
    signal,
  );
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: Record<string, string | undefined>;
}

export async function reverseGeocodeNominatim(
  lat: number,
  lng: number,
  signal?: AbortSignal,
  timeoutMs = 10000,
): Promise<string | null> {
  const params = new URLSearchParams({
    format: 'json',
    addressdetails: '1',
    lat: String(lat),
    lon: String(lng),
  });

  const timeoutController = new AbortController();
  const handleExternalAbort = () => timeoutController.abort();

  if (signal?.aborted) {
    timeoutController.abort();
  } else if (signal) {
    signal.addEventListener('abort', handleExternalAbort, { once: true });
  }

  const timerId = window.setTimeout(() => timeoutController.abort(), timeoutMs);

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        signal: timeoutController.signal,
        headers: {
          Accept: 'application/json',
        },
      },
    );

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as NominatimReverseResponse;
    const addr = data.address;

    if (addr) {
      const streetParts = [addr.house_number, addr.road]
        .filter(Boolean)
        .join(' ');
      const localityParts = [
        addr.neighbourhood || addr.suburb || addr.quarter || addr.village,
        addr.town || addr.city || addr.municipality,
        addr.state || addr.province,
      ].filter(Boolean);

      const combined = [streetParts, ...localityParts].filter(Boolean);
      if (combined.length >= 2) {
        return Array.from(new Set(combined)).join(', ');
      }
    }

    if (typeof data.display_name === 'string' && data.display_name.trim()) {
      return data.display_name
        .replace(/,\s*Philippines\s*$/i, '')
        .trim();
    }

    return null;
  } finally {
    window.clearTimeout(timerId);
    if (signal) {
      signal.removeEventListener('abort', handleExternalAbort);
    }
  }
}
