import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {AlertTriangle, Crosshair, EyeOff, LocateFixed, Radar} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {ClientPlayerView, RevealedTargetMarker, Role} from '../shared/types';

const DEFAULT_SECTOR_CENTER = {lat: 37.7749, lng: -122.4194};

interface TacticalMapProps {
  role: Role;
  trackingEnabled: boolean;
  playZoneCenter: {lat: number; lng: number} | null;
  playZoneRadiusMeters: number;
  revealedTargets: RevealedTargetMarker[];
  isHostSpectator?: boolean;
  hostPlayers?: ClientPlayerView[];
  onLocationUpdate?: (lat: number, lng: number) => void;
  onTrackingStatusChange?: (status: 'inactive' | 'active' | 'denied') => void;
}

function haversineMeters(
  a: {lat: number; lng: number},
  b: {lat: number; lng: number},
): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface GoogleCircleInstance {
  setMap: (map: unknown) => void;
  setCenter: (center: {lat: number; lng: number}) => void;
  setRadius: (radius: number) => void;
}

interface GoogleMapsGlobal {
  maps?: {
    Circle?: new (opts: {
      map: unknown;
      center: {lat: number; lng: number};
      radius: number;
      strokeColor: string;
      strokeOpacity: number;
      strokeWeight: number;
      fillColor: string;
      fillOpacity: number;
      clickable: boolean;
    }) => GoogleCircleInstance;
  };
}

const SafeZoneCircleOverlay: React.FC<{
  center: {lat: number; lng: number};
  radiusMeters: number;
  accentColor: string;
}> = ({center, radiusMeters, accentColor}) => {
  const map = useMap();
  const circleRef = useRef<GoogleCircleInstance | null>(null);

  useEffect(() => {
    const gMaps = (window as unknown as {google?: GoogleMapsGlobal}).google?.maps;
    if (!map || !gMaps?.Circle) return;
    const circle = new gMaps.Circle({
      map,
      center,
      radius: radiusMeters,
      strokeColor: accentColor,
      strokeOpacity: 0.7,
      strokeWeight: 2,
      fillColor: accentColor,
      fillOpacity: 0.08,
      clickable: false,
    });
    circleRef.current = circle;
    return () => {
      circle.setMap(null);
      circleRef.current = null;
    };
  }, [map, accentColor, center, radiusMeters]);

  useEffect(() => {
    if (circleRef.current) {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radiusMeters);
    }
  }, [center, radiusMeters]);

  return null;
};

const MapContent: React.FC<TacticalMapProps> = ({
  role,
  trackingEnabled,
  playZoneCenter,
  playZoneRadiusMeters,
  revealedTargets,
  isHostSpectator = false,
  hostPlayers = [],
  onLocationUpdate,
  onTrackingStatusChange,
}) => {
  const status = useApiLoadingStatus();
  const map = useMap();
  const [myCoords, setMyCoords] = useState<{lat: number; lng: number}>(
    playZoneCenter ?? DEFAULT_SECTOR_CENTER,
  );
  const [gpsStatus, setGpsStatus] = useState<'inactive' | 'active' | 'denied'>(
    'inactive',
  );
  const [locating, setLocating] = useState(false);

  const onLocationUpdateRef = useRef(onLocationUpdate);
  onLocationUpdateRef.current = onLocationUpdate;
  const onStatusRef = useRef(onTrackingStatusChange);
  onStatusRef.current = onTrackingStatusChange;

  useEffect(() => {
    if (isHostSpectator || !trackingEnabled) {
      setGpsStatus('inactive');
      onStatusRef.current?.('inactive');
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      onStatusRef.current?.('denied');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setMyCoords(next);
        setGpsStatus('active');
        onStatusRef.current?.('active');
        onLocationUpdateRef.current?.(next.lat, next.lng);
      },
      () => {
        setGpsStatus('denied');
        onStatusRef.current?.('denied');
      },
      {enableHighAccuracy: true, maximumAge: 3000, timeout: 10000},
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [trackingEnabled, isHostSpectator]);

  const handleCenterGps = () => {
    if (isHostSpectator || !trackingEnabled || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setMyCoords(next);
        setGpsStatus('active');
        setLocating(false);
        map?.panTo(next);
        map?.setZoom(16);
        onLocationUpdateRef.current?.(next.lat, next.lng);
      },
      () => {
        setGpsStatus('denied');
        setLocating(false);
      },
      {enableHighAccuracy: true, timeout: 6000},
    );
  };

  const zoneCenter = playZoneCenter ?? myCoords;
  const outsidePlayZone = useMemo(() => {
    if (isHostSpectator || gpsStatus !== 'active' || !playZoneCenter) return false;
    return haversineMeters(myCoords, playZoneCenter) > playZoneRadiusMeters;
  }, [isHostSpectator, gpsStatus, myCoords, playZoneCenter, playZoneRadiusMeters]);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#080D1A] p-6 text-center">
        <Radar className="h-8 w-8 text-slate-500" />
        <p className="mt-3 text-sm font-semibold text-slate-200">
          Tactical Sector Map Unavailable
        </p>
        <p className="mt-1 max-w-xs text-xs text-slate-400">
          Check your network or Google Maps API quota to restore live sector tiles.
        </p>
      </div>
    );
  }

  const accentBorder = isHostSpectator
    ? 'border-amber-400/35'
    : role === 'HUNTER'
      ? 'border-[#FF2A4B]/30'
      : 'border-[#00D2FF]/30';
  const myColor = isHostSpectator
    ? '#F59E0B'
    : role === 'HUNTER'
      ? '#FF2A4B'
      : '#00D2FF';
  const enemyRevealColor = role === 'HUNTER' ? '#00D2FF' : '#FF2A4B';

  const hostVisiblePlayers = isHostSpectator
    ? hostPlayers.filter(
        (p) =>
          p.status === 'ALIVE' &&
          !p.pendingNextRound &&
          typeof p.lat === 'number' &&
          typeof p.lng === 'number',
      )
    : [];

  return (
    <div
      className={`relative h-full min-h-[320px] w-full overflow-hidden rounded-xl border ${accentBorder} bg-[#080D1A]`}
    >
      <GoogleMap
        defaultCenter={zoneCenter}
        defaultZoom={15}
        mapId="DEMO_MAP_ID"
        colorScheme={ColorScheme.DARK}
        gestureHandling="greedy"
        disableDefaultUI
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="h-full w-full"
      >
        <SafeZoneCircleOverlay
          center={zoneCenter}
          radiusMeters={playZoneRadiusMeters}
          accentColor={myColor}
        />

        {/* Host Spectator Private Markers (All GPS-consented players + roles) */}
        {isHostSpectator &&
          hostVisiblePlayers.map((p) => {
            const isHunter = p.role === 'HUNTER';
            const color = isHunter ? '#FF2A4B' : '#00D2FF';
            return (
              <AdvancedMarker
                key={p.id}
                position={{lat: p.lat!, lng: p.lng!}}
                title={`${p.username} (${p.role})`}
              >
                <div className="flex flex-col items-center">
                  <div
                    className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-lg"
                    style={{backgroundColor: color}}
                  >
                    {isHunter ? (
                      <Crosshair className="h-3.5 w-3.5 text-white" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-white" />
                    )}
                  </div>
                  <span className="mt-1 rounded bg-[#060A14]/95 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                    {p.username} [{isHunter ? 'H' : 'S'}]
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

        {/* Own Position Marker */}
        {!isHostSpectator && gpsStatus === 'active' && (
          <AdvancedMarker position={myCoords} title="Your Position">
            <div className="flex flex-col items-center">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-lg"
                style={{backgroundColor: myColor}}
              >
                <Crosshair className="h-4 w-4 text-white" />
              </div>
              <span className="mt-1 rounded bg-[#060A14]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow">
                YOU
              </span>
            </div>
          </AdvancedMarker>
        )}

        {/* Temporary Revealed Approximate Enemy Markers */}
        {!isHostSpectator &&
          revealedTargets.map((target) => (
            <AdvancedMarker
              key={target.id}
              position={{lat: target.lat, lng: target.lng}}
              title={`${target.username} (Approx. Signal)`}
            >
              <div className="flex flex-col items-center">
                <div className="relative flex h-9 w-9 items-center justify-center">
                  <span
                    className="animate-pulse-ring absolute inset-0 rounded-full border-2"
                    style={{borderColor: enemyRevealColor}}
                  />
                  <div
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-white text-white shadow"
                    style={{backgroundColor: enemyRevealColor}}
                  >
                    <Radar className="h-3.5 w-3.5" />
                  </div>
                </div>
                <span className="mt-1 rounded bg-[#060A14]/95 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                  {target.username} (Approx)
                </span>
              </div>
            </AdvancedMarker>
          ))}
      </GoogleMap>

      {/* Top Radar Status & Recenter */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto rounded-lg border border-slate-700/80 bg-[#060A14]/90 px-3 py-1.5 text-xs text-slate-300 shadow-md">
          <span className="font-semibold text-white">
            Safe Zone: {playZoneRadiusMeters}m
          </span>
          <span className="mx-1.5 text-slate-600">·</span>
          {isHostSpectator ? (
            <span className="text-amber-300">
              Host Map ({hostVisiblePlayers.length} sharing GPS)
            </span>
          ) : (
            <span
              className={
                gpsStatus === 'active'
                  ? 'text-emerald-400'
                  : gpsStatus === 'denied'
                    ? 'text-amber-300'
                    : 'text-slate-400'
              }
            >
              {gpsStatus === 'active'
                ? 'Active-Match GPS On'
                : gpsStatus === 'denied'
                  ? 'GPS Denied / Fallback'
                  : 'GPS Paused'}
            </span>
          )}
        </div>

        {!isHostSpectator && trackingEnabled && (
          <button
            type="button"
            onClick={handleCenterGps}
            disabled={locating}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#060A14]/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#00D2FF]" />
            {locating ? 'Locating...' : 'Center GPS'}
          </button>
        )}
      </div>

      {/* Out-of-Play-Zone Safety Alert */}
      {outsidePlayZone && (
        <div className="pointer-events-none absolute inset-x-3 top-14 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-950/90 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>Outside {playZoneRadiusMeters}m safe play boundary — return to zone</span>
          </div>
        </div>
      )}

      {/* Bottom Privacy Status */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-lg border border-slate-800/90 bg-[#060A14]/90 px-3 py-2 text-[11px] text-slate-300">
        {isHostSpectator ? (
          <span className="text-amber-200">
            HOST SPECTATOR VIEW: Displaying live positions for all GPS-consented
            operatives.
          </span>
        ) : revealedTargets.length > 0 ? (
          <span className="font-semibold text-amber-300">
            TEMPORARY REVEAL ACTIVE: Showing {revealedTargets.length} approximate signal
            {revealedTargets.length === 1 ? '' : 's'}.
          </span>
        ) : (
          <span>
            Enemy locations stay strictly hidden outside temporary reveal windows.
          </span>
        )}
      </div>
    </div>
  );
};

export const TacticalMap: React.FC<TacticalMapProps> = (props) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey || apiKey === 'MY_GOOGLE_MAPS_API_KEY') {
    return (
      <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#080D1A] p-6 text-center">
        <Radar className="h-8 w-8 text-slate-500" />
        <p className="mt-3 text-sm font-semibold text-slate-200">
          Tactical Arena Map Placeholder
        </p>
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          Google Maps API key is not configured in this environment. Sector positioning and
          temporary reveal pins activate once VITE_GOOGLE_MAPS_API_KEY is available.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="US">
      <MapContent {...props} />
    </APIProvider>
  );
};
