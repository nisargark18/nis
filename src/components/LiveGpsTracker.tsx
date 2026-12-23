import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Compass,
  Crosshair,
  Hospital,
  MapPin,
  Navigation,
  Route,
  Square,
  Trash2,
  X,
} from 'lucide-react';

export interface RouteDestinationTarget {
  id: string;
  label: string;
  address: string;
  location?: google.maps.LatLngLiteral;
  source: 'nearby' | 'directory';
}

interface NearbyHospitalItem {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  distanceMeters: number;
}

interface GpsTelemetry {
  lat: number;
  lng: number;
  accuracy: number;
  speedMps: number | null;
  heading: number | null;
  timestamp: number;
  source: 'gps' | 'manual';
}

interface RouteSummary {
  destinationLabel: string;
  distanceMeters: number;
  durationMillis: number;
}

export interface LiveGpsFix {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
  source: 'gps' | 'manual';
}

interface LiveGpsTrackerProps {
  selectedDestination: RouteDestinationTarget | null;
  onClearDestination: () => void;
  onSelectDestination: (dest: RouteDestinationTarget | null) => void;
  onPositionChange?: (fix: LiveGpsFix | null) => void;
}

const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 12.9716, lng: 77.5946 }; // Bengaluru general center
const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('OVER_QUERY_LIMIT') ||
    raw.includes('QuotaExceededError') ||
    raw.includes('OverQuotaMapError') ||
    raw.includes('429')
  );
}

function haversineMeters(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatDuration(millis: number): string {
  const totalMins = Math.max(1, Math.round(millis / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

function formatHeading(deg: number | null): string {
  if (deg === null || Number.isNaN(deg)) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return `${Math.round(deg)}° ${dirs[idx]}`;
}

function formatFixTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function serializeEndpoint(value: google.maps.LatLngLiteral | string): string {
  if (typeof value === 'string') return value.trim();
  return `${value.lat.toFixed(5)},${value.lng.toFixed(5)}`;
}

interface HospitalMarkerProps {
  hospital: NearbyHospitalItem;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  onRouteHere: (hospital: NearbyHospitalItem) => void;
}

function HospitalMarker({
  hospital,
  isSelected,
  onSelect,
  onRouteHere,
}: HospitalMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={hospital.location}
        title={hospital.name}
        onClick={() => onSelect(isSelected ? null : hospital.id)}
      >
        <Pin
          background={isSelected ? '#0b63ce' : '#dc2626'}
          borderColor={isSelected ? '#1e3a8a' : '#991b1b'}
          glyphColor="#ffffff"
          scale={isSelected ? 1.15 : 0.95}
        >
          <span className="text-[11px] font-bold leading-none">H</span>
        </Pin>
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 text-slate-900">
            <h4 className="font-semibold text-sm leading-snug">{hospital.name}</h4>
            {hospital.address && (
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {hospital.address}
              </p>
            )}
            <p className="mt-1 text-xs font-medium text-blue-700">
              {formatDistance(hospital.distanceMeters)} away (straight line)
            </p>
            <button
              type="button"
              onClick={() => onRouteHere(hospital)}
              className="mt-2 w-full h-8 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Get Driving Route
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface MapOverlaysProps {
  currentPos: GpsTelemetry | null;
  trail: google.maps.LatLngLiteral[];
  followMe: boolean;
  recenterNonce: number;
  selectedDestination: RouteDestinationTarget | null;
  nearbyHospitals: NearbyHospitalItem[];
  onNearbyFound: (items: NearbyHospitalItem[]) => void;
  onNearbyError: (msg: string | null) => void;
  onNearbyLoading: (loading: boolean) => void;
  nearbySearchTrigger: number;
  onRouteSummary: (summary: RouteSummary | null) => void;
  onRouteError: (msg: string | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onUserDrag: () => void;
  onMapClickSetPin: (pos: google.maps.LatLngLiteral) => void;
  pickMode: boolean;
}

function MapOverlaysController({
  currentPos,
  trail,
  followMe,
  recenterNonce,
  selectedDestination,
  nearbyHospitals,
  onNearbyFound,
  onNearbyError,
  onNearbyLoading,
  nearbySearchTrigger,
  onRouteSummary,
  onRouteError,
  onRouteLoading,
  onUserDrag,
  onMapClickSetPin,
  pickMode,
}: MapOverlaysProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const trailPolylineRef = useRef<google.maps.Polyline | null>(null);
  const accuracyCircleRef = useRef<google.maps.Circle | null>(null);
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const lastNearbyTriggerRef = useRef(0);

  const onRouteSummaryRef = useRef(onRouteSummary);
  const onRouteErrorRef = useRef(onRouteError);
  const onRouteLoadingRef = useRef(onRouteLoading);
  const onNearbyFoundRef = useRef(onNearbyFound);
  const onNearbyErrorRef = useRef(onNearbyError);
  const onNearbyLoadingRef = useRef(onNearbyLoading);
  const onUserDragRef = useRef(onUserDrag);
  const onMapClickSetPinRef = useRef(onMapClickSetPin);
  const pickModeRef = useRef(pickMode);
  const currentPosRef = useRef(currentPos);
  const selectedDestRef = useRef(selectedDestination);

  useEffect(() => {
    onRouteSummaryRef.current = onRouteSummary;
    onRouteErrorRef.current = onRouteError;
    onRouteLoadingRef.current = onRouteLoading;
    onNearbyFoundRef.current = onNearbyFound;
    onNearbyErrorRef.current = onNearbyError;
    onNearbyLoadingRef.current = onNearbyLoading;
    onUserDragRef.current = onUserDrag;
    onMapClickSetPinRef.current = onMapClickSetPin;
    pickModeRef.current = pickMode;
    currentPosRef.current = currentPos;
    selectedDestRef.current = selectedDestination;
  });

  // Pause Follow Me when user drags map; support manual starting pin selection
  useEffect(() => {
    if (!map) return;
    const dragListener = map.addListener('dragstart', () => {
      onUserDragRef.current();
    });
    const clickListener = map.addListener('click', (e: google.maps.MapMouseEvent) => {
      if (!pickModeRef.current || !e.latLng) return;
      onMapClickSetPinRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
    });
    return () => {
      dragListener.remove();
      clickListener.remove();
    };
  }, [map]);

  // Follow user position or explicit Recenter action
  useEffect(() => {
    if (!map || !currentPos) return;
    if (followMe) {
      map.panTo({ lat: currentPos.lat, lng: currentPos.lng });
    }
  }, [map, currentPos?.lat, currentPos?.lng, followMe, currentPos]);

  useEffect(() => {
    if (!map || !currentPos || recenterNonce === 0) return;
    map.panTo({ lat: currentPos.lat, lng: currentPos.lng });
    if ((map.getZoom() ?? 0) < 15) {
      map.setZoom(15);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, recenterNonce]);

  // Breadcrumb trail polyline stored in useRef
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (trail.length < 2) {
      trailPolylineRef.current?.setMap(null);
      trailPolylineRef.current = null;
      return;
    }
    if (!trailPolylineRef.current) {
      trailPolylineRef.current = new mapsLib.Polyline({
        path: trail,
        geodesic: true,
        strokeColor: '#0284c7',
        strokeOpacity: 0.85,
        strokeWeight: 4,
        map,
      });
    } else {
      trailPolylineRef.current.setPath(trail);
      if (trailPolylineRef.current.getMap() !== map) {
        trailPolylineRef.current.setMap(map);
      }
    }
  }, [map, mapsLib, trail]);

  // Accuracy radius circle stored in useRef
  useEffect(() => {
    if (!map || !mapsLib || !currentPos || currentPos.source !== 'gps') {
      accuracyCircleRef.current?.setMap(null);
      accuracyCircleRef.current = null;
      return;
    }
    const center = { lat: currentPos.lat, lng: currentPos.lng };
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = new mapsLib.Circle({
        center,
        radius: Math.max(10, currentPos.accuracy),
        fillColor: '#2563eb',
        fillOpacity: 0.12,
        strokeColor: '#2563eb',
        strokeOpacity: 0.45,
        strokeWeight: 1,
        clickable: false,
        map,
      });
    } else {
      accuracyCircleRef.current.setCenter(center);
      accuracyCircleRef.current.setRadius(Math.max(10, currentPos.accuracy));
      if (accuracyCircleRef.current.getMap() !== map) {
        accuracyCircleRef.current.setMap(map);
      }
    }
  }, [map, mapsLib, currentPos]);

  // Nearby Hospitals search via Places API (New) — triggered strictly by user button press
  useEffect(() => {
    if (
      nearbySearchTrigger === 0 ||
      nearbySearchTrigger === lastNearbyTriggerRef.current
    ) {
      return;
    }
    const origin = currentPosRef.current;
    if (!placesLib || !origin) return;

    lastNearbyTriggerRef.current = nearbySearchTrigger;
    let cancelled = false;
    onNearbyLoadingRef.current(true);
    onNearbyErrorRef.current(null);

    const center = { lat: origin.lat, lng: origin.lng };
    placesLib.Place.searchNearby({
      fields: ['id', 'displayName', 'location', 'formattedAddress'],
      locationRestriction: { center, radius: 5000 },
      includedPrimaryTypes: ['hospital'],
      maxResultCount: 12,
      rankPreference: 'DISTANCE',
      internalUsageAttributionIds: [ATTRIBUTION_ID],
    })
      .then(({ places }) => {
        if (cancelled) return;
        const mapped: NearbyHospitalItem[] = [];
        for (const place of places ?? []) {
          const loc = place.location;
          if (!loc || !place.id) continue;
          const pos = { lat: loc.lat(), lng: loc.lng() };
          mapped.push({
            id: place.id,
            name: place.displayName || 'Hospital',
            address: place.formattedAddress || '',
            location: pos,
            distanceMeters: haversineMeters(center, pos),
          });
        }
        mapped.sort((a, b) => a.distanceMeters - b.distanceMeters);
        onNearbyFoundRef.current(mapped);
        onNearbyLoadingRef.current(false);

        if (mapped.length === 0) {
          onNearbyErrorRef.current('No hospitals were found within 5 km of this location.');
        } else if (map) {
          const bounds = new google.maps.LatLngBounds();
          bounds.extend(center);
          mapped.slice(0, 6).forEach((item) => bounds.extend(item.location));
          map.fitBounds(bounds, 56);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onNearbyLoadingRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onNearbyErrorRef.current(
            'Unable to search nearby hospitals right now because the maps service quota was reached.'
          );
          return;
        }
        console.error('Nearby hospital search failed:', err);
        onNearbyErrorRef.current(
          'Could not load nearby hospitals for this location. Please check your connection and try again.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [nearbySearchTrigger, placesLib, map]);

  // Primitive keys for Route.computeRoutes to prevent infinite useEffect loops
  const originKey = currentPos
    ? `${currentPos.lat.toFixed(4)},${currentPos.lng.toFixed(4)}`
    : '';
  const destEndpoint = selectedDestination
    ? selectedDestination.location || selectedDestination.address
    : '';
  const destKey = destEndpoint ? serializeEndpoint(destEndpoint) : '';

  useEffect(() => {
    if (!originKey || !destKey) {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastRouteKeyRef.current = null;
      inFlightRouteRef.current = null;
      onRouteSummaryRef.current(null);
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${destKey}:DRIVING`;
    if (lastRouteKeyRef.current === requestKey) {
      routePolylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRouteRef.current?.key === requestKey) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastRouteKeyRef.current = null;

      const originObj = currentPosRef.current;
      const destObj = selectedDestRef.current;
      if (!originObj || !destObj) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originObj.lat, lng: originObj.lng },
        destination: destObj.location || destObj.address,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        internalUsageAttributionIds: [ATTRIBUTION_ID],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteLoadingRef.current(true);
    onRouteErrorRef.current(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteSummaryRef.current(null);
          onRouteErrorRef.current('No driving route was found to that destination.');
          return;
        }

        const polylines = primaryRoute.createPolylines();
        polylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0b63ce',
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        routePolylinesRef.current = polylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        onRouteSummaryRef.current({
          destinationLabel: selectedDestRef.current?.label || 'Selected Hospital',
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        // Latch failed key so errors never trigger auto-retry loops
        lastRouteKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);
        onRouteSummaryRef.current(null);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onRouteErrorRef.current(
            'Unable to calculate the route right now because the maps service quota was reached.'
          );
          return;
        }
        console.error('Route calculation failed:', err);
        onRouteErrorRef.current(
          'Could not calculate a driving route to that hospital. Please try a nearby hospital pin.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey]);

  // Cleanup imperative overlays on unmount
  useEffect(() => {
    return () => {
      trailPolylineRef.current?.setMap(null);
      accuracyCircleRef.current?.setMap(null);
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, []);

  // Re-fit nearby list safely without unused warnings
  void nearbyHospitals;

  return null;
}

export function LiveGpsTracker({
  selectedDestination,
  onClearDestination,
  onSelectDestination,
  onPositionChange,
}: LiveGpsTrackerProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [isTracking, setIsTracking] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [currentPos, setCurrentPos] = useState<GpsTelemetry | null>(null);
  const [trail, setTrail] = useState<google.maps.LatLngLiteral[]>([]);
  const [trailDistanceMeters, setTrailDistanceMeters] = useState(0);
  const [followMe, setFollowMe] = useState(true);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [pickMode, setPickMode] = useState(false);

  const [nearbyHospitals, setNearbyHospitals] = useState<NearbyHospitalItem[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbySearchTrigger, setNearbySearchTrigger] = useState(0);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
  }, []);

  const handlePositionUpdate = useCallback((pos: GeolocationPosition) => {
    const nextPoint: google.maps.LatLngLiteral = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    };
    setGpsError(null);
    setPickMode(false);
    const nextTelemetry: GpsTelemetry = {
      lat: nextPoint.lat,
      lng: nextPoint.lng,
      accuracy: pos.coords.accuracy,
      speedMps: pos.coords.speed,
      heading: pos.coords.heading,
      timestamp: pos.timestamp,
      source: 'gps',
    };
    setCurrentPos(nextTelemetry);
    onPositionChange?.({
      lat: nextPoint.lat,
      lng: nextPoint.lng,
      accuracy: pos.coords.accuracy,
      timestamp: pos.timestamp,
      source: 'gps',
    });

    setTrail((prev) => {
      if (prev.length === 0) return [nextPoint];
      const last = prev[prev.length - 1];
      const moved = haversineMeters(last, nextPoint);
      if (moved < 5) return prev;
      setTrailDistanceMeters((dist) => dist + moved);
      return [...prev, nextPoint].slice(-250);
    });
  }, [onPositionChange]);

  const startTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError(
        'Live GPS is not supported in this browser. You can still set a manual starting point on the map.'
      );
      return;
    }
    setGpsError(null);
    setPickMode(false);
    setFollowMe(true);
    setIsTracking(true);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      handlePositionUpdate,
      (error) => {
        stopTracking();
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. Allow location access in your browser, or use "Set Point on Map" to choose a starting location.'
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGpsError(
            'GPS position is currently unavailable on this device. Try moving near a window or set a starting point on the map.'
          );
        } else {
          setGpsError(
            'GPS lookup timed out. Please try again or set a starting point on the map.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );
  }, [handlePositionUpdate, stopTracking]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleClearTrail = () => {
    setTrail(currentPos && currentPos.source === 'gps' ? [{ lat: currentPos.lat, lng: currentPos.lng }] : []);
    setTrailDistanceMeters(0);
  };

  const handleRecenter = () => {
    setFollowMe(true);
    setRecenterNonce((n) => n + 1);
  };

  const handleManualPoint = useCallback(
    (pos: google.maps.LatLngLiteral) => {
      stopTracking();
      setGpsError(null);
      setPickMode(false);
      const ts = Date.now();
      setCurrentPos({
        lat: pos.lat,
        lng: pos.lng,
        accuracy: 0,
        speedMps: null,
        heading: null,
        timestamp: ts,
        source: 'manual',
      });
      onPositionChange?.({
        lat: pos.lat,
        lng: pos.lng,
        accuracy: 0,
        timestamp: ts,
        source: 'manual',
      });
      setTrail([]);
      setTrailDistanceMeters(0);
      setFollowMe(true);
    },
    [stopTracking, onPositionChange]
  );

  const handleRouteNearby = (hospital: NearbyHospitalItem) => {
    setFollowMe(false);
    setSelectedMarkerId(hospital.id);
    onSelectDestination({
      id: hospital.id,
      label: hospital.name,
      address: hospital.address,
      location: hospital.location,
      source: 'nearby',
    });
  };

  const handleFindNearby = () => {
    if (!currentPos) {
      setGpsError('Start Live GPS or set a starting point on the map before searching nearby hospitals.');
      return;
    }
    setGpsError(null);
    setFollowMe(false);
    setNearbySearchTrigger((n) => n + 1);
  };

  return (
    <section
      id="live-gps"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-blue-700">Live GPS &amp; Directions</p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Track your location and route to nearby hospitals
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Share your location only while tracking is active. Find real nearby hospitals on the map and check estimated driving distance and travel time from your current spot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isTracking ? (
            <button
              type="button"
              onClick={startTracking}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              Start Live GPS
            </button>
          ) : (
            <button
              type="button"
              onClick={stopTracking}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Stop Tracking
            </button>
          )}

          <button
            type="button"
            onClick={handleFindNearby}
            disabled={nearbyLoading || !currentPos}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-medium whitespace-nowrap cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <Hospital className="w-4 h-4 text-blue-700" aria-hidden="true" />
            {nearbyLoading ? 'Searching...' : 'Find Nearby Hospitals'}
          </button>
        </div>
      </div>

      {/* Live Telemetry Bar */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Tracking Status</div>
          <div className="mt-1 flex items-center gap-2 font-display text-base font-semibold text-slate-900">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isTracking
                  ? 'bg-emerald-500'
                  : currentPos?.source === 'manual'
                    ? 'bg-amber-500'
                    : 'bg-slate-300'
              }`}
              aria-hidden="true"
            />
            {isTracking
              ? 'Live GPS Active'
              : currentPos?.source === 'manual'
                ? 'Manual Starting Point'
                : 'Not Tracking'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {currentPos ? `Updated ${formatFixTime(currentPos.timestamp)}` : 'Waiting for start'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Current Coordinates</div>
          <div className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-slate-900">
            {currentPos
              ? `${currentPos.lat.toFixed(5)}, ${currentPos.lng.toFixed(5)}`
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {currentPos?.source === 'manual' ? 'User-picked map pin' : 'Latitude, Longitude'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Accuracy &amp; Heading</div>
          <div className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-slate-900">
            {currentPos && currentPos.source === 'gps'
              ? `±${Math.round(currentPos.accuracy)} m`
              : '—'}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <Compass className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>
              {currentPos?.speedMps != null && currentPos.speedMps >= 0
                ? `${(currentPos.speedMps * 3.6).toFixed(1)} km/h`
                : 'Speed —'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatHeading(currentPos?.heading ?? null)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Trail Distance</div>
          <div className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-blue-700">
            {formatDistance(trailDistanceMeters)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {trail.length} {trail.length === 1 ? 'point' : 'points'} recorded locally
          </div>
        </div>
      </div>

      {/* Controls & Alerts */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => setPickMode((v) => !v)}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border font-medium cursor-pointer transition-colors ${
            pickMode
              ? 'bg-amber-50 border-amber-400 text-amber-900'
              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          {pickMode ? 'Tap anywhere on the map...' : 'Set Point on Map'}
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          disabled={!currentPos}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-medium cursor-pointer disabled:cursor-not-allowed"
        >
          <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
          Recenter on Me
        </button>

        <button
          type="button"
          onClick={handleClearTrail}
          disabled={trail.length <= 1}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-medium cursor-pointer disabled:cursor-not-allowed"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          Clear Trail
        </button>

        {selectedDestination && (
          <button
            type="button"
            onClick={onClearDestination}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-medium cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Route
          </button>
        )}
      </div>

      {gpsError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <span>{gpsError}</span>
        </div>
      )}

      {selectedDestination && !currentPos && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950"
        >
          <span>
            Ready to route to <strong>{selectedDestination.label}</strong>. Start Live GPS or pick a starting point on the map to see the route and travel time.
          </span>
          <button
            type="button"
            onClick={startTracking}
            className="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Start Live GPS
          </button>
        </div>
      )}

      {/* Map + Nearby Sidebar */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {!apiKey ? (
            <div className="h-[460px] flex flex-col items-center justify-center p-8 text-center bg-slate-50">
              <MapPin className="w-10 h-10 text-slate-300 mb-3" aria-hidden="true" />
              <p className="font-display text-base font-semibold text-slate-800">
                Map view unavailable
              </p>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md">
                Google Maps is not configured yet for this app. Live GPS coordinates above still work directly in your browser.
              </p>
            </div>
          ) : (
            <APIProvider apiKey={apiKey} language="en" region="IN">
              <div className="relative h-[460px] sm:h-[500px] w-full">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={DEFAULT_CENTER}
                  defaultZoom={12}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl={true}
                  internalUsageAttributionIds={[ATTRIBUTION_ID]}
                  className="w-full h-full"
                >
                  {currentPos && (
                    <AdvancedMarker
                      position={{ lat: currentPos.lat, lng: currentPos.lng }}
                      title={
                        currentPos.source === 'gps'
                          ? 'Your live GPS location'
                          : 'Manual starting point'
                      }
                      zIndex={100}
                    >
                      <div className="relative flex items-center justify-center">
                        {isTracking && (
                          <span className="absolute w-8 h-8 rounded-full bg-blue-500/30 animate-ping" />
                        )}
                        <span
                          className={`relative w-4 h-4 rounded-full border-2 border-white shadow-md ${
                            currentPos.source === 'gps' ? 'bg-blue-600' : 'bg-amber-500'
                          }`}
                        />
                      </div>
                    </AdvancedMarker>
                  )}

                  {nearbyHospitals.map((hospital) => (
                    <HospitalMarker
                      key={hospital.id}
                      hospital={hospital}
                      isSelected={selectedMarkerId === hospital.id}
                      onSelect={setSelectedMarkerId}
                      onRouteHere={handleRouteNearby}
                    />
                  ))}

                  <MapOverlaysController
                    currentPos={currentPos}
                    trail={trail}
                    followMe={followMe}
                    recenterNonce={recenterNonce}
                    selectedDestination={selectedDestination}
                    nearbyHospitals={nearbyHospitals}
                    onNearbyFound={setNearbyHospitals}
                    onNearbyError={setNearbyError}
                    onNearbyLoading={setNearbyLoading}
                    nearbySearchTrigger={nearbySearchTrigger}
                    onRouteSummary={setRouteSummary}
                    onRouteError={setRouteError}
                    onRouteLoading={setRouteLoading}
                    onUserDrag={() => setFollowMe(false)}
                    onMapClickSetPin={handleManualPoint}
                    pickMode={pickMode}
                  />
                </GoogleMap>

                {pickMode && (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-md">
                    Click anywhere on the map to set your starting point
                  </div>
                )}
              </div>
            </APIProvider>
          )}
        </div>

        {/* Route & Nearby Hospitals Panel */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Route className="w-4 h-4 text-blue-700" aria-hidden="true" />
              Active Route
            </div>

            {routeLoading ? (
              <p className="mt-2.5 text-sm text-slate-600">Calculating driving route...</p>
            ) : routeError ? (
              <p role="alert" className="mt-2.5 text-xs text-red-700 leading-relaxed">
                {routeError}
              </p>
            ) : routeSummary ? (
              <div className="mt-3 space-y-2">
                <div className="text-sm font-semibold text-slate-900 leading-snug">
                  {routeSummary.destinationLabel}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                    <div className="text-[11px] text-slate-500">Distance</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                      {formatDistance(routeSummary.distanceMeters)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-blue-50 border border-blue-100 p-2.5">
                    <div className="text-[11px] text-blue-700">Est. Drive</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-blue-900">
                      {formatDuration(routeSummary.durationMillis)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearDestination}
                  className="mt-1 w-full h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Clear Route
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                Select a nearby hospital pin or click <strong>Route</strong> on any hospital card to calculate driving distance and travel time from your position.
              </p>
            )}
          </div>

          <div className="flex-1 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col min-h-[260px] max-h-[340px]">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Hospital className="w-4 h-4 text-red-600" aria-hidden="true" />
                Nearby Hospitals (5 km)
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {nearbyHospitals.length}
              </span>
            </div>

            <div className="mt-2.5 flex-1 overflow-y-auto space-y-2 pr-1">
              {nearbyLoading && (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Finding nearby hospitals...
                </p>
              )}

              {!nearbyLoading && nearbyError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                  {nearbyError}
                </p>
              )}

              {!nearbyLoading && !nearbyError && nearbyHospitals.length === 0 && (
                <p className="text-xs text-slate-500 py-6 text-center leading-relaxed">
                  Start Live GPS (or pick a point on the map) and click <strong>Find Nearby Hospitals</strong> to list real hospitals around you.
                </p>
              )}

              {nearbyHospitals.map((item) => {
                const isActive = selectedDestination?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isActive
                        ? 'border-blue-400 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMarkerId(item.id)}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 leading-snug">
                          {item.name}
                        </div>
                        {item.address && (
                          <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                            {item.address}
                          </div>
                        )}
                      </button>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-blue-700 shrink-0">
                        {formatDistance(item.distanceMeters)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRouteNearby(item)}
                      className="mt-2 h-7 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Get Route
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Consent & Emergency Disclaimer */}
      <p className="mt-4 text-xs text-slate-500 leading-relaxed">
        Live GPS runs only inside your browser session after you press <strong>Start Live GPS</strong> and stops immediately when you press <strong>Stop Tracking</strong>. Coordinates are not stored on our server. Map directions and hospital availability are informational only and are <strong>not</strong> a substitute for emergency services—during a medical emergency, call your local emergency number immediately (such as 108 or 112 in India).
      </p>
    </section>
  );
}
