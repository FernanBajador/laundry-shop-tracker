import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, Map as MapIcon, MapPin, Satellite } from 'lucide-react';
import {
  PINNED_MAP_ZOOM,
  buildGoogleMapsUrl,
  createApplePinIcon,
  createMapTileLayer,
  formatCoordinates,
  isValidCoordinatePair,
  type MapTileStyle,
} from './leafletConfig';

interface OrderLocationMapProps {
  lat: number | null | undefined;
  lng: number | null | undefined;
  address?: string | null;
  title?: string;
  compact?: boolean;
  className?: string;
}

export default function OrderLocationMap({
  lat,
  lng,
  address,
  title = 'Pinned Pick-Up & Delivery Location',
  compact = false,
  className = '',
}: OrderLocationMapProps) {
  const [mapStyle, setMapStyle] = useState<MapTileStyle>('street');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.Layer | null>(null);

  const valid = isValidCoordinatePair(lat, lng);

  useEffect(() => {
    if (!valid) return;
    const container = containerRef.current;
    if (!container) return;

    const coords: [number, number] = [lat as number, lng as number];

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(container, {
      center: coords,
      zoom: PINNED_MAP_ZOOM,
      zoomControl: false,
      dragging: false,
      touchZoom: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      attributionControl: true,
    });

    const tileLayer = createMapTileLayer(mapStyle).addTo(map);
    L.marker(coords, {
      interactive: false,
      keyboard: false,
      icon: createApplePinIcon(),
      zIndexOffset: 1000,
    }).addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tileLayer;

    const syncView = () => {
      map.invalidateSize();
      map.setView(coords, PINNED_MAP_ZOOM, { animate: false });
    };
    const rafId = window.requestAnimationFrame(syncView);
    const t1 = window.setTimeout(syncView, 250);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
    };
    // Map tile style updates are handled in the tile-swap effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, lat, lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!valid || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = createMapTileLayer(mapStyle).addTo(map);
  }, [mapStyle, valid]);

  if (!valid) {
    return null;
  }

  const safeLat = lat as number;
  const safeLng = lng as number;
  const googleMapsUrl = buildGoogleMapsUrl(safeLat, safeLng);

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white/75 print:hidden ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/65 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
            {title}
          </span>
        </div>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 active:scale-[0.97]"
        >
          <span>Open in Google Maps</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      <div
        className={`relative w-full overflow-hidden ${compact ? 'h-36' : 'h-48 sm:h-56'}`}
      >
        <div
          ref={containerRef}
          data-testid="order-location-map"
          data-map-style={mapStyle}
          aria-label={
            address
              ? `Pinned map preview for ${address}`
              : 'Pinned house location preview'
          }
          className="h-full w-full"
        />

        <div
          role="group"
          aria-label="Preview map layer style"
          className="glass-pill absolute top-2.5 right-2.5 z-[400] inline-flex items-center gap-0.5 rounded-full p-0.5 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={mapStyle === 'street'}
            onClick={() => setMapStyle('street')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all active:scale-[0.97] ${
              mapStyle === 'street'
                ? 'bg-[#007AFF] text-white shadow-[0_3px_10px_rgba(0,122,255,0.28)]'
                : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
            }`}
          >
            <MapIcon className="h-2.5 w-2.5 shrink-0" />
            <span>Street</span>
          </button>
          <button
            type="button"
            aria-pressed={mapStyle === 'satellite'}
            onClick={() => setMapStyle('satellite')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all active:scale-[0.97] ${
              mapStyle === 'satellite'
                ? 'bg-[#007AFF] text-white shadow-[0_3px_10px_rgba(0,122,255,0.28)]'
                : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
            }`}
          >
            <Satellite className="h-2.5 w-2.5 shrink-0" />
            <span>Satellite</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/65 px-3.5 py-2 text-[11px] text-[#6E6E73]">
        <span className="min-w-0 truncate">
          {address?.trim() ||
            'Mati City, Davao Oriental — pinned for rider dispatch'}
        </span>
        <span className="shrink-0 font-sans font-semibold text-[#1D1D1F] tabular-nums">
          {formatCoordinates(safeLat, safeLng)}
        </span>
      </div>
    </div>
  );
}
