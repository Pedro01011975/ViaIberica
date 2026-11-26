import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertTriangle } from 'lucide-react';
import type {
  AlertCategory,
  AppLocale,
  AppSettings,
  CountryCode,
  FavoriteDestination,
  IberianHub,
  LatLngPoint,
  RoadAlert,
  RouteModifiers,
  RouteOption,
  SelectedPlace,
  TollComparison,
  VoiceProfileId,
} from './types/navigation';
import {
  DEFAULT_FAVORITE_DESTINATIONS,
  IBERIAN_CENTER,
  IBERIA_MAP_BOUNDS,
  UI_TEXT,
  inferIberiaCountry,
  isWithinIberia,
} from './data/iberia';
import {
  setVoiceProfile as syncGlobalVoiceProfile,
  speakPortugueseOrSpanish,
  stopSpeech,
  unlockNavigationAudio,
} from './utils/voice';
import { SidebarPanel, type SidebarTab } from './components/SidebarPanel';
import { AutoLauncherDock } from './components/AutoLauncherDock';
import { RouteLayer } from './components/RouteLayer';
import { AlertMarkers } from './components/AlertMarkers';
import { MapControlsHud } from './components/MapControlsHud';
import {
  CarMarkerOverlay,
  NavigationSimulator,
} from './components/NavigationSimulator';
import { ReportAlertModal } from './components/ReportAlertModal';
import { SettingsModal } from './components/SettingsModal';

const SETTINGS_STORAGE_KEY = 'viaiberica_settings_v1';
const RECENT_SEARCHES_STORAGE_KEY = 'viaiberica_recent_searches_v1';

function loadInitialSettings(): AppSettings {
  const fallback: AppSettings = {
    favorites: DEFAULT_FAVORITE_DESTINATIONS,
    avoidTolls: false,
    avoidHighways: false,
    voiceProfile: 'pt-pt-clara',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      favorites: Array.isArray(parsed.favorites)
        ? parsed.favorites
        : fallback.favorites,
      avoidTolls: Boolean(parsed.avoidTolls),
      avoidHighways: Boolean(parsed.avoidHighways),
      voiceProfile: parsed.voiceProfile ?? fallback.voiceProfile,
    };
  } catch {
    return fallback;
  }
}

function loadRecentSearches(): SelectedPlace[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SelectedPlace[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p) =>
          p &&
          typeof p.name === 'string' &&
          p.location &&
          typeof p.location.lat === 'number' &&
          typeof p.location.lng === 'number'
      )
      .slice(0, 5);
  } catch {
    return [];
  }
}

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

function MapCameraBridge({
  onMapReady,
  onVectorSupportChange,
  is3D,
  isNavigating,
}: {
  onMapReady: (map: google.maps.Map) => void;
  onVectorSupportChange: (isVector: boolean) => void;
  is3D: boolean;
  isNavigating: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    onMapReady(map);

    const checkVector = () => {
      const rt = map.getRenderingType?.();
      onVectorSupportChange(rt === 'VECTOR');
    };
    checkVector();
    const listener = map.addListener('renderingtype_changed', checkVector);
    return () => {
      listener.remove();
    };
  }, [map, onMapReady, onVectorSupportChange]);

  useEffect(() => {
    if (!map || (!is3D && !isNavigating)) return;
    const timer = window.setTimeout(() => {
      if ((map.getTilt() ?? 0) < 5 && is3D) {
        onVectorSupportChange(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [map, is3D, isNavigating, onVectorSupportChange]);

  return null;
}

export default function App() {
  const [initialSettings] = useState<AppSettings>(() => loadInitialSettings());
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [locale, setLocale] = useState<AppLocale>('pt');
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<SidebarTab>('routes');

  const [favorites, setFavorites] = useState<FavoriteDestination[]>(
    initialSettings.favorites
  );
  const [recentSearches, setRecentSearches] = useState<SelectedPlace[]>(() =>
    loadRecentSearches()
  );
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfileId>(
    initialSettings.voiceProfile
  );
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [origin, setOrigin] = useState<SelectedPlace | null>(null);
  const [destination, setDestination] = useState<SelectedPlace | null>(null);
  const [waypoints, setWaypoints] = useState<SelectedPlace[]>([]);
  const [deviceLocation, setDeviceLocation] = useState<LatLngPoint | null>(null);
  const [modifiers, setModifiers] = useState<RouteModifiers>({
    avoidTolls: initialSettings.avoidTolls,
    avoidHighways: initialSettings.avoidHighways,
    avoidFerries: false,
  });

  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [tollComparison, setTollComparison] = useState<TollComparison | null>(
    null
  );
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingError, setRoutingError] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  const [alerts, setAlerts] = useState<RoadAlert[]>([]);
  const [countryFilter, setCountryFilter] = useState<'ALL' | CountryCode>('ALL');
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);

  const [trafficEnabled, setTrafficEnabled] = useState(true);
  const [is3D, setIs3D] = useState(false);
  const [isVectorMap, setIsVectorMap] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [pickingMapLocation, setPickingMapLocation] = useState(false);
  const [pickedAlertLocation, setPickedAlertLocation] =
    useState<LatLngPoint | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const mapStageRef = useRef<HTMLDivElement | null>(null);
  const carMarkerElemRef =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const carArrowRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const originSetManuallyRef = useRef<boolean>(false);
  const initialPanDoneRef = useRef<boolean>(false);
  const localeRef = useRef<AppLocale>(locale);
  localeRef.current = locale;
  const copy = UI_TEXT[locale];

  // Sync voice profile with TTS engine & persist settings in localStorage
  useEffect(() => {
    syncGlobalVoiceProfile(voiceProfile);
    try {
      const toStore: AppSettings = {
        favorites,
        avoidTolls: modifiers.avoidTolls,
        avoidHighways: modifiers.avoidHighways,
        voiceProfile,
      };
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites, modifiers.avoidTolls, modifiers.avoidHighways, voiceProfile]);

  // Automatic initial origin & camera centering from device geolocation
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!isWithinIberia(pt.lat, pt.lng)) return;
        setDeviceLocation(pt);
        if (!originSetManuallyRef.current) {
          const activeLocale = localeRef.current;
          setOrigin({
            name:
              activeLocale === 'pt'
                ? 'A minha localização'
                : 'Mi ubicación actual',
            address: `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`,
            location: pt,
            country: inferIberiaCountry(pt.lat, pt.lng),
          });
        }
        if (mapInstanceRef.current && !initialPanDoneRef.current) {
          initialPanDoneRef.current = true;
          mapInstanceRef.current.moveCamera({
            center: pt,
            zoom: 13,
          });
        }
      },
      () => {
        // Geolocation unavailable or denied; user can type origin manually
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }, []);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Listen for Demo Key quota exhaustion events
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Load community road alerts from Express backend
  const fetchAlerts = useCallback(async () => {
    try {
      const res = await fetch('/api/alerts');
      if (!res.ok) return;
      const data = (await res.json()) as { alerts: RoadAlert[] };
      setAlerts(data.alerts ?? []);
    } catch {
      // Non-fatal network error
    }
  }, []);

  useEffect(() => {
    void fetchAlerts();
    const timer = window.setInterval(() => void fetchAlerts(), 30000);
    return () => window.clearInterval(timer);
  }, [fetchAlerts]);

  const showTemporaryNotice = useCallback((msg: string) => {
    setBannerNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setBannerNotice(null);
    }, 2500);
  }, []);

  const handleRoutesComputed = useCallback((computed: RouteOption[]) => {
    setRoutes(computed);
    setSelectedRouteIndex(0);
  }, []);

  const handleRoutingStateChange = useCallback(
    (loading: boolean, error: string | null) => {
      setRoutingLoading(loading);
      setRoutingError(error);
    },
    []
  );

  const handleStartNavigation = useCallback(() => {
    unlockNavigationAudio();
    setIsNavigating(true);
    setIs3D(true);
    if (voiceEnabled) {
      void speakPortugueseOrSpanish(
        locale === 'pt' ? 'Navegação iniciada.' : 'Navegación iniciada.',
        locale
      );
    }
  }, [locale, voiceEnabled]);

  const handleStopNavigation = useCallback(() => {
    stopSpeech();
    setIsNavigating(false);
    setIs3D(false);
    setActiveTab('routes');
    setDestination(null);
    setWaypoints([]);
    setRoutes([]);
    setTollComparison(null);
    setSelectedRouteIndex(0);
    setRoutingLoading(false);
    setRoutingError(null);
    setSelectedAlertId(null);
    originSetManuallyRef.current = false;

    if (deviceLocation && isWithinIberia(deviceLocation.lat, deviceLocation.lng)) {
      setOrigin({
        name:
          locale === 'pt' ? 'A minha localização' : 'Mi ubicación actual',
        address: `${deviceLocation.lat.toFixed(4)}, ${deviceLocation.lng.toFixed(4)}`,
        location: deviceLocation,
        country: inferIberiaCountry(deviceLocation.lat, deviceLocation.lng),
      });
      if (mapInstanceRef.current) {
        mapInstanceRef.current.moveCamera({
          center: deviceLocation,
          zoom: 13,
          tilt: 0,
          heading: 0,
        });
      }
    } else {
      setOrigin(null);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.moveCamera({
          center: IBERIAN_CENTER,
          zoom: 6,
          tilt: 0,
          heading: 0,
        });
      }
    }
  }, [deviceLocation, locale]);

  const handleToggleVoice = useCallback(() => {
    unlockNavigationAudio();
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
      } else {
        void speakPortugueseOrSpanish(
          locale === 'pt' ? 'Voz ativa.' : 'Voz activa.',
          locale
        );
      }
      return next;
    });
  }, [locale]);

  const handleRecenterCar = useCallback(() => {
    setRecenterSignal((n) => n + 1);
  }, []);

  const handleUseGpsOrigin = useCallback(() => {
    if (!navigator.geolocation) return;
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!isWithinIberia(pt.lat, pt.lng)) {
          showTemporaryNotice(copy.outsideIberiaError);
          return;
        }
        setDeviceLocation(pt);
        originSetManuallyRef.current = true;
        const country = inferIberiaCountry(pt.lat, pt.lng);
        setOrigin({
          name: locale === 'pt' ? 'A minha localização' : 'Mi ubicación actual',
          address: `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`,
          location: pt,
          country,
        });
      },
      () => {
        setGpsLoading(false);
        showTemporaryNotice(
          locale === 'pt'
            ? 'Não foi possível obter o GPS. Escolhe uma cidade ou endereço.'
            : 'No se pudo obtener el GPS. Elige una ciudad o dirección.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }, [copy.outsideIberiaError, locale, showTemporaryNotice]);

  const handleSwapPlaces = useCallback(() => {
    originSetManuallyRef.current = true;
    setIsNavigating(false);
    setWaypoints([]);
    setOrigin(destination);
    setDestination(origin);
  }, [origin, destination]);

  const recordRecentSearch = useCallback((place: SelectedPlace) => {
    setRecentSearches((prev) => {
      const normalized = place.name.trim().toLowerCase();
      const filtered = prev.filter((item) => {
        if (place.id && item.id && place.id === item.id) return false;
        if (item.name.trim().toLowerCase() === normalized) return false;
        return true;
      });
      const next = [place, ...filtered].slice(0, 5);
      try {
        window.localStorage.setItem(
          RECENT_SEARCHES_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleSelectRecentSearch = useCallback(
    (place: SelectedPlace) => {
      setIsNavigating(false);
      setWaypoints([]);
      setDestination(place);
      setActiveTab('routes');
      recordRecentSearch(place);
      if (
        !origin &&
        deviceLocation &&
        isWithinIberia(deviceLocation.lat, deviceLocation.lng)
      ) {
        setOrigin({
          name:
            locale === 'pt' ? 'A minha localização' : 'Mi ubicación actual',
          address: `${deviceLocation.lat.toFixed(4)}, ${deviceLocation.lng.toFixed(4)}`,
          location: deviceLocation,
          country: inferIberiaCountry(deviceLocation.lat, deviceLocation.lng),
        });
      }
    },
    [deviceLocation, locale, origin, recordRecentSearch]
  );

  const handleSelectFavorite = useCallback(
    (fav: FavoriteDestination) => {
      setIsNavigating(false);
      setWaypoints([]);
      setDestination(fav.place);
      setActiveTab('routes');
      recordRecentSearch(fav.place);
      if (
        !origin &&
        deviceLocation &&
        isWithinIberia(deviceLocation.lat, deviceLocation.lng)
      ) {
        setOrigin({
          name:
            locale === 'pt' ? 'A minha localização' : 'Mi ubicación actual',
          address: `${deviceLocation.lat.toFixed(4)}, ${deviceLocation.lng.toFixed(4)}`,
          location: deviceLocation,
          country: inferIberiaCountry(deviceLocation.lat, deviceLocation.lng),
        });
      }
    },
    [deviceLocation, locale, origin, recordRecentSearch]
  );

  const handleSelectHub = useCallback((hub: IberianHub) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.moveCamera({
        center: hub.location,
        zoom: hub.zoom,
      });
    }
  }, []);

  const handleFocusAlert = useCallback((alert: RoadAlert) => {
    setSelectedAlertId(alert.id);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo(alert.location);
      if ((mapInstanceRef.current.getZoom() ?? 6) < 12) {
        mapInstanceRef.current.setZoom(13);
      }
    }
  }, []);

  const handleConfirmAlert = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}/confirm`, {
        method: 'POST',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { alert: RoadAlert };
      setAlerts((prev) => prev.map((a) => (a.id === id ? data.alert : a)));
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const handleDismissAlert = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}/dismiss`, {
        method: 'POST',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        removed: boolean;
        id?: string;
        alert?: RoadAlert;
      };
      if (data.removed) {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
        setSelectedAlertId((curr) => (curr === id ? null : curr));
      } else if (data.alert) {
        setAlerts((prev) => prev.map((a) => (a.id === id ? data.alert! : a)));
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const handleCreateAlert = useCallback(
    async (payload: {
      category: AlertCategory;
      road: string;
      description: string;
      location: LatLngPoint;
    }): Promise<RoadAlert> => {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error || 'Failed to publish alert');
      }
      const data = (await res.json()) as { alert: RoadAlert };
      setAlerts((prev) => [data.alert, ...prev]);
      if (!isNavigating) {
        setSelectedAlertId(data.alert.id);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.panTo(data.alert.location);
          mapInstanceRef.current.setZoom(13);
        }
      }
      showTemporaryNotice(
        locale === 'pt'
          ? `Alerta reportado: ${data.alert.road}`
          : `¡Alerta reportada: ${data.alert.road}!`
      );
      return data.alert;
    },
    [isNavigating, locale, showTemporaryNotice]
  );

  const visibleAlerts =
    countryFilter === 'ALL'
      ? alerts
      : alerts.filter((a) => a.country === countryFilter);

  const activeRoute = routes[selectedRouteIndex] ?? routes[0] ?? null;

  // GPU 3D / Heading-Up Map Stage Style (places stage center at 50% X, 75% Y = 1/4 screen below center)
  // Transform itself is driven at 60 FPS via mapStageRef inside NavigationSimulator when navigating!
  const mapStageStyle: CSSProperties =
    !isVectorMap && isNavigating
      ? {
          position: 'absolute',
          width: '280%',
          height: '320%',
          left: '-90%',
          top: '-85%',
          transformOrigin: '50% 50%',
          willChange: 'transform',
        }
      : !isVectorMap && !isNavigating && is3D
        ? {
            position: 'absolute',
            width: '180%',
            height: '220%',
            left: '-40%',
            top: '-55%',
            transformOrigin: '50% 50%',
            transform: 'perspective(1200px) rotateX(32deg)',
            transition: 'transform 320ms ease-out',
          }
        : {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transition: 'transform 260ms ease-out',
          };

  return (
    <div className="flex h-dvh w-full flex-col bg-slate-100 dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Mandatory Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-700/60 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-200 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Main Split AutoLauncher Cockpit Workspace */}
      {API_KEY ? (
        <APIProvider
          apiKey={API_KEY}
          language={locale === 'pt' ? 'pt-PT' : 'es-ES'}
          region={locale === 'pt' ? 'PT' : 'ES'}
          libraries={['places', 'routes', 'marker']}
        >
          <div className="relative flex flex-1 min-h-0 flex-col lg:flex-row">
            <AutoLauncherDock
              activeTab={activeTab}
              onTabChange={(tab) => {
                setActiveTab(tab);
              }}
              alertCount={alerts.length}
              locale={locale}
              onLocaleChange={setLocale}
              isDark={isDark}
              onToggleDark={() => setIsDark((d) => !d)}
              onOpenReport={() => {
                const center = mapInstanceRef.current?.getCenter();
                if (center) {
                  setPickedAlertLocation({ lat: center.lat(), lng: center.lng() });
                }
                setReportModalOpen(true);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
              isNavigating={isNavigating}
              trafficEnabled={trafficEnabled}
              onToggleTraffic={() => setTrafficEnabled((t) => !t)}
              is3D={is3D}
              onToggle3D={() => setIs3D((v) => !v)}
              onRecenterCar={handleRecenterCar}
              voiceEnabled={voiceEnabled}
              onToggleVoice={handleToggleVoice}
            />

            <SidebarPanel
              activeTab={activeTab}
              onTabChange={setActiveTab}
              locale={locale}
              onLocaleChange={setLocale}
              isDark={isDark}
              onToggleDark={() => setIsDark((d) => !d)}
              origin={origin}
              destination={destination}
              waypoints={waypoints}
              onOriginChange={(p) => {
                originSetManuallyRef.current = true;
                setIsNavigating(false);
                setWaypoints([]);
                setOrigin(p);
              }}
              onDestinationChange={(p) => {
                setIsNavigating(false);
                setWaypoints([]);
                setDestination(p);
                if (p) recordRecentSearch(p);
              }}
              onAddWaypoint={(stop) => {
                setIsNavigating(false);
                setWaypoints((prev) => [...prev, stop]);
              }}
              onRemoveWaypoint={(idx) => {
                setIsNavigating(false);
                setWaypoints((prev) => prev.filter((_, i) => i !== idx));
              }}
              onSwapPlaces={handleSwapPlaces}
              onUseGpsOrigin={handleUseGpsOrigin}
              gpsLoading={gpsLoading}
              modifiers={modifiers}
              onModifiersChange={(m) => {
                setIsNavigating(false);
                setModifiers(m);
              }}
              routes={routes}
              tollComparison={tollComparison}
              selectedRouteIndex={selectedRouteIndex}
              onSelectRouteIndex={(idx) => {
                setIsNavigating(false);
                setSelectedRouteIndex(idx);
              }}
              routingLoading={routingLoading}
              routingError={routingError}
              isNavigating={isNavigating}
              onStartNavigation={handleStartNavigation}
              alerts={alerts}
              countryFilter={countryFilter}
              onCountryFilterChange={setCountryFilter}
              onFocusAlert={handleFocusAlert}
              onConfirmAlert={(id) => void handleConfirmAlert(id)}
              onDismissAlert={(id) => void handleDismissAlert(id)}
              onSelectHub={handleSelectHub}
              favorites={favorites}
              recentSearches={recentSearches}
              onSelectFavorite={handleSelectFavorite}
              onSelectRecentSearch={handleSelectRecentSearch}
              onOpenSettings={() => setSettingsOpen(true)}
            />

            {/* Map Viewport Container */}
            <main className="relative flex-1 min-h-0 h-full w-full overflow-hidden">
              {/* 3D / Heading-Up Stage (only the map & markers rotate/tilt; HUD stays horizontal!) */}
              <div ref={mapStageRef} style={mapStageStyle}>
                <GoogleMap
                  id="viaiberica"
                  mapId="DEMO_MAP_ID"
                  renderingType="VECTOR"
                  defaultCenter={IBERIAN_CENTER}
                  defaultZoom={6}
                  minZoom={5}
                  maxZoom={20}
                  gestureHandling="greedy"
                  disableDefaultUI
                  colorScheme={isDark ? 'DARK' : 'LIGHT'}
                  restriction={{
                    latLngBounds: IBERIA_MAP_BOUNDS,
                    strictBounds: false,
                  }}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  onClick={(ev) => {
                    if (pickingMapLocation && ev.detail.latLng) {
                      const pt = ev.detail.latLng;
                      if (!isWithinIberia(pt.lat, pt.lng)) {
                        showTemporaryNotice(copy.outsideIberiaError);
                        return;
                      }
                      setPickedAlertLocation(pt);
                      setPickingMapLocation(false);
                      setReportModalOpen(true);
                    } else {
                      setSelectedAlertId(null);
                    }
                  }}
                  className="h-full w-full"
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCameraBridge
                    onMapReady={(m) => {
                      mapInstanceRef.current = m;
                      if (
                        deviceLocation &&
                        !initialPanDoneRef.current &&
                        !destination &&
                        !isNavigating
                      ) {
                        initialPanDoneRef.current = true;
                        m.moveCamera({ center: deviceLocation, zoom: 13 });
                      }
                    }}
                    onVectorSupportChange={setIsVectorMap}
                    is3D={is3D}
                    isNavigating={isNavigating}
                  />

                  <RouteLayer
                    origin={origin}
                    destination={destination}
                    waypoints={waypoints}
                    modifiers={modifiers}
                    locale={locale}
                    selectedRouteIndex={selectedRouteIndex}
                    isNavigating={isNavigating}
                    onRoutesComputed={handleRoutesComputed}
                    onTollComparisonChange={setTollComparison}
                    onRoutingStateChange={handleRoutingStateChange}
                  />

                  <AlertMarkers
                    alerts={visibleAlerts}
                    selectedAlertId={selectedAlertId}
                    onSelectAlert={setSelectedAlertId}
                    onConfirmAlert={(id) => void handleConfirmAlert(id)}
                    onDismissAlert={(id) => void handleDismissAlert(id)}
                    locale={locale}
                  />

                  {!isNavigating && deviceLocation && (
                    <AdvancedMarker position={deviceLocation} zIndex={25}>
                      <div
                        title={
                          locale === 'pt'
                            ? 'A sua localização atual'
                            : 'Tu ubicación actual'
                        }
                        className="relative flex h-5 w-5 items-center justify-center rounded-full bg-sky-500 ring-4 ring-sky-400/30 shadow-md border-2 border-white"
                      />
                    </AdvancedMarker>
                  )}

                  <CarMarkerOverlay
                    visible={isNavigating && Boolean(activeRoute?.path.length)}
                    initialPosition={activeRoute?.path[0] ?? null}
                    onMarkerReady={(m) => {
                      carMarkerElemRef.current = m;
                    }}
                    arrowRef={carArrowRef}
                  />
                </GoogleMap>
              </div>

              {/* Screen-locked HUD Controls (outside transformed stage) */}
              <MapControlsHud
                trafficEnabled={trafficEnabled}
                onToggleTraffic={() => setTrafficEnabled((t) => !t)}
                is3D={is3D}
                onToggle3D={() => setIs3D((v) => !v)}
                isVectorMap={isVectorMap}
                isNavigating={isNavigating}
                locale={locale}
                onGpsLocation={(pt) => {
                  if (!origin) {
                    setOrigin({
                      name:
                        locale === 'pt'
                          ? 'A minha localização'
                          : 'Mi ubicación actual',
                      address: `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`,
                      location: pt,
                      country: inferIberiaCountry(pt.lat, pt.lng),
                    });
                  }
                }}
                onOutsideIberiaNotice={() =>
                  showTemporaryNotice(copy.outsideIberiaError)
                }
                onOpenReport={() => {
                  const center = mapInstanceRef.current?.getCenter();
                  if (center) {
                    setPickedAlertLocation({ lat: center.lat(), lng: center.lng() });
                  }
                  setReportModalOpen(true);
                }}
              />

              <NavigationSimulator
                activeRoute={activeRoute}
                destinationCountry={destination?.country}
                alerts={alerts}
                isNavigating={isNavigating}
                is3D={is3D}
                onToggle3D={() => setIs3D((v) => !v)}
                trafficEnabled={trafficEnabled}
                onToggleTraffic={() => setTrafficEnabled((t) => !t)}
                voiceEnabled={voiceEnabled}
                onToggleVoice={handleToggleVoice}
                recenterSignal={recenterSignal}
                isVectorMap={isVectorMap}
                mapStageRef={mapStageRef}
                carMarkerElemRef={carMarkerElemRef}
                carArrowRef={carArrowRef}
                locale={locale}
                onStopNavigation={handleStopNavigation}
                onConfirmAlert={(id) => void handleConfirmAlert(id)}
                onDismissAlert={(id) => void handleDismissAlert(id)}
                onQuickReport={handleCreateAlert}
              />

              {/* Pick-on-Map Instruction Banner */}
              {pickingMapLocation && (
                <div className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-2xl border border-white/15 bg-[#0A0E17]/95 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-xl">
                  <span>{copy.clickMapToPick}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingMapLocation(false);
                      setReportModalOpen(true);
                    }}
                    className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* Temporary Iberian Scope / GPS / Quick-Report Notice (auto-hides after 2.5s) */}
              {bannerNotice && (
                <div className="pointer-events-none absolute bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] truncate rounded-2xl bg-[#0A0E17]/95 border border-emerald-400/50 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-xl">
                  {bannerNotice}
                </div>
              )}
            </main>
          </div>

          <SettingsModal
            isOpen={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            locale={locale}
            favorites={favorites}
            onChangeFavorites={setFavorites}
            onSelectFavoriteAsDestination={handleSelectFavorite}
            modifiers={modifiers}
            onModifiersChange={(m) => {
              setModifiers(m);
            }}
            voiceProfile={voiceProfile}
            onVoiceProfileChange={(nextProfile) => {
              setVoiceProfile(nextProfile);
            }}
          />
        </APIProvider>
      ) : (
        <div className="flex flex-1 w-full items-center justify-center p-6 text-center bg-slate-100 dark:bg-[#070A0F]">
          <div className="max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D121B] p-6 shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-500 mb-3" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {locale === 'pt'
                ? 'Chave Google Maps não configurada'
                : 'Clave de Google Maps no configurada'}
            </h2>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {locale === 'pt'
                ? 'Adiciona VITE_GOOGLE_MAPS_API_KEY ao ambiente e reinicia o servidor.'
                : 'Añade VITE_GOOGLE_MAPS_API_KEY al entorno y reinicia el servidor.'}
            </p>
          </div>
        </div>
      )}

      <ReportAlertModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        locale={locale}
        pickedLocation={pickedAlertLocation}
        onRequestMapPick={() => {
          setReportModalOpen(false);
          setPickingMapLocation(true);
        }}
        onSubmit={handleCreateAlert}
      />
    </div>
  );
}
