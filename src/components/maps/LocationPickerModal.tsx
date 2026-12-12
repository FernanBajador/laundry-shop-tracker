import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import L from 'leaflet';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Crosshair,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Satellite,
  Search,
  X,
} from 'lucide-react';
import { SPRING_SNAPPY } from '../../utils/motion';
import {
  DEFAULT_MAP_ZOOM,
  MATI_BARANGAY_SHORTCUTS,
  MATI_BOUNDS,
  MATI_CENTER,
  MATI_MAX_ZOOM,
  MATI_MIN_ZOOM,
  MATI_OUT_OF_BOUNDS_MESSAGE,
  PINNED_MAP_ZOOM,
  createApplePinIcon,
  createMapTileLayer,
  formatCoordinates,
  isWithinMatiBounds,
  reverseGeocodeNominatim,
  roundCoordinate,
  searchNominatim,
  type MapTileStyle,
  type MatiBarangayShortcut,
  type NominatimSearchResult,
} from './leafletConfig';

export interface PickedLocation {
  address: string;
  lat: number;
  lng: number;
}

interface LocationPickerModalProps {
  open: boolean;
  initialAddress?: string;
  initialLat?: number | null;
  initialLng?: number | null;
  onConfirm: (location: PickedLocation) => void;
  onClose: () => void;
}

export default function LocationPickerModal({
  open,
  initialAddress = '',
  initialLat = null,
  initialLng = null,
  onConfirm,
  onClose,
}: LocationPickerModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.Layer | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const [mapStyle, setMapStyle] = useState<MapTileStyle>('street');
  const [activeBarangay, setActiveBarangay] = useState<string | null>(null);
  const [selectedCoords, setSelectedCoords] = useState<[number, number]>(
    MATI_CENTER,
  );
  const lastValidCoordsRef = useRef<[number, number]>(MATI_CENTER);
  const [resolvedAddress, setResolvedAddress] = useState<string>('');
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimSearchResult[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [boundaryWarning, setBoundaryWarning] = useState<string | null>(null);

  const triggerReverseGeocode = useCallback(
    async (lat: number, lng: number, fallbackLabel?: string) => {
      reverseAbortRef.current?.abort();
      const controller = new AbortController();
      reverseAbortRef.current = controller;

      const coordsFallback =
        fallbackLabel || `Mati City, Davao Oriental (${formatCoordinates(lat, lng)})`;
      setResolvingAddress(true);
      try {
        const prettyAddress = await reverseGeocodeNominatim(
          lat,
          lng,
          controller.signal,
          10000,
        );
        if (controller.signal.aborted) return;
        setResolvedAddress(prettyAddress || coordsFallback);
      } catch {
        if (controller.signal.aborted) return;
        // Quietly keep formatted Mati City coordinates fallback without showing an error banner
        setResolvedAddress(coordsFallback);
      } finally {
        if (!controller.signal.aborted) {
          setResolvingAddress(false);
        }
      }
    },
    [],
  );

  // Sync initial modal state whenever opened
  useEffect(() => {
    if (!open) return;

    const hasExistingPin = isWithinMatiBounds(initialLat, initialLng);
    const startCoords: [number, number] = hasExistingPin
      ? [
          roundCoordinate(initialLat as number),
          roundCoordinate(initialLng as number),
        ]
      : MATI_CENTER;

    setSelectedCoords(startCoords);
    lastValidCoordsRef.current = startCoords;
    setActiveBarangay(null);
    setSearchQuery(initialAddress.trim());
    setSearchResults([]);
    setSearchDropdownOpen(false);
    setSearchNotice(null);
    setGpsError(null);
    setBoundaryWarning(null);

    if (initialAddress.trim()) {
      setResolvedAddress(initialAddress.trim());
      setResolvingAddress(false);
    } else if (hasExistingPin) {
      void triggerReverseGeocode(startCoords[0], startCoords[1]);
    } else {
      setResolvedAddress(
        'Mati City, Davao Oriental (drag pin or search to refine)',
      );
      setResolvingAddress(false);
    }
  }, [open, initialAddress, initialLat, initialLng, triggerReverseGeocode]);

  // Escape key handler
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Initialize and clean up pure Leaflet map instance (StrictMode safe)
  useEffect(() => {
    if (!open) return;
    const container = mapContainerRef.current;
    if (!container) return;

    const hasExistingPin = isWithinMatiBounds(initialLat, initialLng);
    const startCoords: [number, number] = hasExistingPin
      ? [
          roundCoordinate(initialLat as number),
          roundCoordinate(initialLng as number),
        ]
      : MATI_CENTER;
    const startZoom = hasExistingPin ? PINNED_MAP_ZOOM : DEFAULT_MAP_ZOOM;

    // Guard against any lingering instance on the DOM node
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(container, {
      center: startCoords,
      zoom: startZoom,
      minZoom: MATI_MIN_ZOOM,
      maxZoom: MATI_MAX_ZOOM,
      maxBounds: MATI_BOUNDS,
      maxBoundsViscosity: 1.0,
      zoomControl: true,
      attributionControl: true,
    });

    const tileLayer = createMapTileLayer(mapStyle).addTo(map);
    const marker = L.marker(startCoords, {
      draggable: true,
      icon: createApplePinIcon(),
      autoPan: true,
      zIndexOffset: 1000,
    }).addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      const nextLat = roundCoordinate(event.latlng.lat);
      const nextLng = roundCoordinate(event.latlng.lng);
      setSearchDropdownOpen(false);
      setGpsError(null);

      if (!isWithinMatiBounds(nextLat, nextLng)) {
        setBoundaryWarning(MATI_OUT_OF_BOUNDS_MESSAGE);
        return;
      }

      setBoundaryWarning(null);
      setActiveBarangay(null);
      lastValidCoordsRef.current = [nextLat, nextLng];
      marker.setLatLng([nextLat, nextLng]);
      setSelectedCoords([nextLat, nextLng]);
      void triggerReverseGeocode(nextLat, nextLng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = roundCoordinate(pos.lat);
      const nextLng = roundCoordinate(pos.lng);
      setSearchDropdownOpen(false);
      setGpsError(null);

      if (!isWithinMatiBounds(nextLat, nextLng)) {
        marker.setLatLng(lastValidCoordsRef.current);
        setBoundaryWarning(MATI_OUT_OF_BOUNDS_MESSAGE);
        return;
      }

      setBoundaryWarning(null);
      setActiveBarangay(null);
      lastValidCoordsRef.current = [nextLat, nextLng];
      setSelectedCoords([nextLat, nextLng]);
      void triggerReverseGeocode(nextLat, nextLng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;
    tileLayerRef.current = tileLayer;

    // Recalculate container bounds and re-center pin cleanly after Framer Motion entrance
    const syncMapCenter = () => {
      map.invalidateSize();
      map.setView(lastValidCoordsRef.current, startZoom, { animate: false });
    };
    const rafId = window.requestAnimationFrame(syncMapCenter);
    const t1 = window.setTimeout(syncMapCenter, 250);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      reverseAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      map.off();
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
      tileLayerRef.current = null;
    };
    // Map tile style switches are handled smoothly in the dedicated tile-swap effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialLat, initialLng, triggerReverseGeocode]);

  // Dynamically swap between keyless OpenStreetMap Street & Esri Satellite tiles
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!open || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = createMapTileLayer(mapStyle).addTo(map);
  }, [mapStyle, open]);

  const executeSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchDropdownOpen(false);
      setSearchNotice(null);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchNotice(null);
    setGpsError(null);

    try {
      const results = await searchNominatim(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(results);
      setSearchDropdownOpen(true);
      if (results.length === 0) {
        setSearchNotice(
          'No matching location found in Mati City. Try another barangay/street or tap directly on the map.',
        );
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setSearchResults([]);
      setSearchDropdownOpen(true);
      setSearchNotice(
        'Address search is temporarily unavailable. You can still tap or drag the pin inside Mati City.',
      );
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
      }
    }
  }, []);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void executeSearch(searchQuery);
  };

  const handleSelectSearchResult = (result: NominatimSearchResult) => {
    const lat = roundCoordinate(Number(result.lat));
    const lng = roundCoordinate(Number(result.lon));
    if (!isWithinMatiBounds(lat, lng)) {
      setBoundaryWarning(MATI_OUT_OF_BOUNDS_MESSAGE);
      setSearchDropdownOpen(false);
      return;
    }

    const cleanLabel = result.display_name
      .replace(/,\s*Philippines\s*$/i, '')
      .trim();

    setSelectedCoords([lat, lng]);
    lastValidCoordsRef.current = [lat, lng];
    setActiveBarangay(null);
    setResolvedAddress(cleanLabel);
    setSearchQuery(cleanLabel);
    setSearchDropdownOpen(false);
    setSearchNotice(null);
    setGpsError(null);
    setBoundaryWarning(null);

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lng], PINNED_MAP_ZOOM, {
        duration: 0.75,
      });
    }
  };

  const handleJumpToBarangay = (shortcut: MatiBarangayShortcut) => {
    const lat = roundCoordinate(shortcut.lat);
    const lng = roundCoordinate(shortcut.lng);

    reverseAbortRef.current?.abort();
    setResolvingAddress(false);
    setActiveBarangay(shortcut.name);
    setSelectedCoords([lat, lng]);
    lastValidCoordsRef.current = [lat, lng];
    setResolvedAddress(shortcut.address);
    setSearchDropdownOpen(false);
    setSearchNotice(null);
    setGpsError(null);
    setBoundaryWarning(null);

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lng], 15, { duration: 0.65 });
    }
  };

  const handleUseCurrentLocation = () => {
    setGpsError(null);
    setBoundaryWarning(null);
    setSearchDropdownOpen(false);

    if (!('geolocation' in navigator)) {
      setGpsError(
        'Location services are not supported by this browser. Tap on the map or use the search bar instead.',
      );
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocatingGps(false);
        const lat = roundCoordinate(position.coords.latitude);
        const lng = roundCoordinate(position.coords.longitude);

        if (!isWithinMatiBounds(lat, lng)) {
          setBoundaryWarning(MATI_OUT_OF_BOUNDS_MESSAGE);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.flyTo(lastValidCoordsRef.current, DEFAULT_MAP_ZOOM, {
              duration: 0.6,
            });
          }
          return;
        }

        setBoundaryWarning(null);
        setActiveBarangay(null);
        setSelectedCoords([lat, lng]);
        lastValidCoordsRef.current = [lat, lng];

        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        }
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([lat, lng], PINNED_MAP_ZOOM, {
            duration: 0.8,
          });
        }
        void triggerReverseGeocode(lat, lng);
      },
      (geoError) => {
        setLocatingGps(false);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setGpsError(
            'Location access was denied. Enable browser location permission, tap a Mati City barangay shortcut, or drag the blue pin directly onto your house.',
          );
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          setGpsError(
            'Could not detect your device location. Use a Mati City barangay chip below or tap directly on the map.',
          );
        } else {
          setGpsError(
            'Location lookup timed out on this device. Tap a Mati City barangay shortcut below or drag the pin directly onto your house.',
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  };

  const handleConfirm = () => {
    const [lat, lng] = selectedCoords;
    const finalAddress =
      resolvedAddress.trim() ||
      initialAddress.trim() ||
      `Pinned Location (${formatCoordinates(lat, lng)})`;
    onConfirm({
      address: finalAddress,
      lat,
      lng,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="location-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-2.5 backdrop-blur-md sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-picker-modal-title"
          onClick={onClose}
        >
          <motion.div
            key="location-picker-panel"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.15 } }
            }
            transition={SPRING_SNAPPY}
            className="glass-panel glass-panel-dense my-auto flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <MapPin className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="location-picker-modal-title"
                      className="font-display truncate text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg"
                    >
                      Pin Pick-Up &amp; Delivery Location
                    </h2>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/20">
                      Mati City, Davao Oriental Only
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                    Search a landmark, use GPS, or tap &amp; drag the pin to your exact house
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close map picker"
                className="shrink-0 rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F] active:scale-[0.96]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search & GPS Controls */}
            <div className="relative z-20 space-y-2.5 border-b border-slate-200/65 px-4 py-3 sm:px-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <form
                  onSubmit={handleSearchSubmit}
                  className="relative flex min-w-0 flex-1 items-center gap-2"
                >
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (!e.target.value.trim()) {
                          setSearchResults([]);
                          setSearchDropdownOpen(false);
                          setSearchNotice(null);
                        }
                      }}
                      placeholder="Search barangay, street, or landmark in Mati City..."
                      aria-label="Search barangay, street, or landmark in Mati City"
                      className="block w-full rounded-xl border border-slate-200/90 bg-white/95 py-2.5 pr-3 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching || !searchQuery.trim()}
                    className="btn-apple-blue inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {searching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>Search</span>
                  </button>
                </form>

                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={handleUseCurrentLocation}
                  className="glass-pill inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {locatingGps ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF]" />
                  ) : (
                    <Crosshair className="h-3.5 w-3.5 text-[#007AFF]" />
                  )}
                  <span>
                    {locatingGps ? 'Locating...' : 'Use My Current Location'}
                  </span>
                </button>
              </div>

              {/* 1-Click Mati City Barangay Quick-Jump Chips */}
              <div
                role="group"
                aria-label="Mati City barangay quick-jump shortcuts"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <span className="shrink-0 pr-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Quick Jump:
                </span>
                {MATI_BARANGAY_SHORTCUTS.map((brgy) => {
                  const isActive = activeBarangay === brgy.name;
                  return (
                    <button
                      key={brgy.name}
                      type="button"
                      onClick={() => handleJumpToBarangay(brgy)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-all active:scale-[0.97] ${
                        isActive
                          ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)]'
                          : 'glass-pill text-[#3A3A3C] hover:bg-white hover:text-[#1D1D1F]'
                      }`}
                    >
                      <MapPin
                        className={`h-2.5 w-2.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-[#007AFF]'
                        }`}
                      />
                      <span>{brgy.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Search Results Dropdown */}
              {searchDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Address search suggestions"
                  className="max-h-52 overflow-y-auto rounded-2xl border border-slate-200/85 bg-white/95 p-1.5 shadow-[0_14px_34px_rgba(15,23,42,0.14)] backdrop-blur-xl"
                >
                  {searchResults.length > 0 ? (
                    <ul className="space-y-0.5">
                      {searchResults.map((result) => (
                        <li key={result.place_id}>
                          <button
                            type="button"
                            onClick={() => handleSelectSearchResult(result)}
                            className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-[#1D1D1F] transition hover:bg-[#007AFF]/[0.08]"
                          >
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            <span className="line-clamp-2 leading-relaxed">
                              {result.display_name}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    searchNotice && (
                      <p className="px-3 py-2 text-xs text-[#6E6E73]">
                        {searchNotice}
                      </p>
                    )
                  )}
                </div>
              )}

              {/* Friendly GPS Error or Service Area Boundary Warning */}
              {(gpsError || boundaryWarning) && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-amber-200/85 bg-amber-50/85 px-3 py-2 text-xs text-amber-800"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{boundaryWarning ?? gpsError}</span>
                </div>
              )}
            </div>

            {/* Interactive Leaflet Map Canvas */}
            <div className="relative h-[300px] w-full shrink-0 overflow-hidden sm:h-[380px]">
              <div
                ref={mapContainerRef}
                data-testid="leaflet-location-picker-map"
                data-map-style={mapStyle}
                className="h-full w-full"
              />

              {/* Compact Frosted Street | Satellite Toggle Pill */}
              <div
                role="group"
                aria-label="Map layer style"
                className="glass-pill absolute top-3 right-3 z-[400] inline-flex items-center gap-0.5 rounded-full p-1 shadow-[0_8px_22px_rgba(15,23,42,0.16)]"
              >
                <button
                  type="button"
                  aria-pressed={mapStyle === 'street'}
                  onClick={() => setMapStyle('street')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all active:scale-[0.97] ${
                    mapStyle === 'street'
                      ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.32)]'
                      : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
                  }`}
                >
                  <MapIcon className="h-3 w-3 shrink-0" />
                  <span>Street</span>
                </button>
                <button
                  type="button"
                  aria-pressed={mapStyle === 'satellite'}
                  onClick={() => setMapStyle('satellite')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all active:scale-[0.97] ${
                    mapStyle === 'satellite'
                      ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.32)]'
                      : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Satellite className="h-3 w-3 shrink-0" />
                  <span>Satellite</span>
                </button>
              </div>

              {/* Subtle Floating Helper Pill */}
              <div className="pointer-events-none absolute bottom-3 left-3 z-[400] hidden max-w-[calc(100%-210px)] sm:block">
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] shadow-sm">
                  <Navigation className="h-3 w-3 shrink-0 text-[#007AFF]" />
                  <span className="truncate">
                    Click anywhere on the map or drag the pin
                  </span>
                </span>
              </div>
            </div>

            {/* Modal Footer: Resolved Address + Coordinates + Confirm */}
            <div className="flex flex-col gap-3 border-t border-slate-200/70 bg-white/55 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    <MapPin className="h-3 w-3 text-[#007AFF]" />
                    Selected Pin
                  </span>
                  <span className="rounded-full bg-[#007AFF]/10 px-2 py-0.5 font-sans text-[11px] font-semibold text-[#007AFF] tabular-nums">
                    {formatCoordinates(selectedCoords[0], selectedCoords[1])}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed font-medium text-[#1D1D1F] sm:text-[13px]">
                  {resolvingAddress ? (
                    <span className="inline-flex items-center gap-1.5 text-[#6E6E73]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF]" />
                      Resolving street address...
                    </span>
                  ) : (
                    resolvedAddress ||
                    `Pinned Location (${formatCoordinates(selectedCoords[0], selectedCoords[1])})`
                  )}
                </p>
              </div>

              <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-white active:scale-[0.97] sm:text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="btn-apple-blue inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold active:scale-[0.97] sm:text-sm"
                >
                  <Check className="h-4 w-4" />
                  <span>Confirm House Location</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
