import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowUpDown,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  History,
  Home,
  Info,
  Loader2,
  MapPin,
  Moon,
  Navigation,
  Plane,
  Route as RouteIcon,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  AppLocale,
  CountryCode,
  FavoriteDestination,
  IberianHub,
  RoadAlert,
  RouteModifiers,
  RouteOption,
  SelectedPlace,
  TollComparison,
} from '../types/navigation';
import {
  ALERT_CATEGORIES,
  IBERIAN_HUBS,
  UI_TEXT,
  formatDistance,
  formatDuration,
  formatRelativeTime,
} from '../data/iberia';
import {
  formatArrivalClock,
  getIberianRouteAdvisories,
  scanAlertsAlongRoute,
} from '../utils/quota';
import { resolveTextToIberianPlace } from '../hooks/useAutocompleteSuggestions';
import { PlaceSearchInput } from './PlaceSearchInput';
import { AlertCategoryIcon } from './AlertMarkers';
import { FuelEvFinder } from './FuelEvFinder';

export type SidebarTab = 'routes' | 'alerts' | 'iberia';

interface SidebarPanelProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  locale: AppLocale;
  onLocaleChange: (loc: AppLocale) => void;
  isDark: boolean;
  onToggleDark: () => void;
  origin: SelectedPlace | null;
  destination: SelectedPlace | null;
  waypoints: SelectedPlace[];
  onOriginChange: (p: SelectedPlace | null) => void;
  onDestinationChange: (p: SelectedPlace | null) => void;
  onAddWaypoint: (stop: SelectedPlace) => void;
  onRemoveWaypoint: (index: number) => void;
  onSwapPlaces: () => void;
  onUseGpsOrigin: () => void;
  gpsLoading: boolean;
  modifiers: RouteModifiers;
  onModifiersChange: (m: RouteModifiers) => void;
  routes: RouteOption[];
  tollComparison: TollComparison | null;
  selectedRouteIndex: number;
  onSelectRouteIndex: (idx: number) => void;
  routingLoading: boolean;
  routingError: string | null;
  isNavigating: boolean;
  onStartNavigation: () => void;
  alerts: RoadAlert[];
  countryFilter: 'ALL' | CountryCode;
  onCountryFilterChange: (f: 'ALL' | CountryCode) => void;
  onFocusAlert: (alert: RoadAlert) => void;
  onConfirmAlert: (id: string) => void;
  onDismissAlert: (id: string) => void;
  onSelectHub: (hub: IberianHub) => void;
  favorites: FavoriteDestination[];
  recentSearches: SelectedPlace[];
  onSelectFavorite: (fav: FavoriteDestination) => void;
  onSelectRecentSearch: (place: SelectedPlace) => void;
  onOpenSettings: () => void;
}

export function SidebarPanel({
  activeTab,
  onTabChange,
  locale,
  onLocaleChange,
  isDark,
  onToggleDark,
  origin,
  destination,
  waypoints,
  onOriginChange,
  onDestinationChange,
  onAddWaypoint,
  onRemoveWaypoint,
  onSwapPlaces,
  onUseGpsOrigin,
  gpsLoading,
  modifiers,
  onModifiersChange,
  routes,
  tollComparison,
  selectedRouteIndex,
  onSelectRouteIndex,
  routingLoading,
  routingError,
  isNavigating,
  onStartNavigation,
  alerts,
  countryFilter,
  onCountryFilterChange,
  onFocusAlert,
  onConfirmAlert,
  onDismissAlert,
  onSelectHub,
  favorites,
  recentSearches,
  onSelectFavorite,
  onSelectRecentSearch,
  onOpenSettings,
}: SidebarPanelProps) {
  const placesLib = useMapsLibrary('places');
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [recentExpanded, setRecentExpanded] = useState(false);
  const [routeOptionsExpanded, setRouteOptionsExpanded] = useState(false);
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [originRawText, setOriginRawText] = useState(origin?.name ?? '');
  const [destRawText, setDestRawText] = useState(destination?.name ?? '');
  const [resolvingRoute, setResolvingRoute] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const copy = UI_TEXT[locale];
  const activeRoute = routes[selectedRouteIndex] ?? routes[0] ?? null;

  const isOpeningLauncher =
    activeTab === 'routes' &&
    !activeRoute &&
    !routingLoading &&
    !routingError &&
    !(destination && !origin);

  useEffect(() => {
    if (activeRoute || routingError || (destination && !origin)) {
      setMobileExpanded(true);
    }
  }, [activeRoute, routingError, destination, origin]);

  useEffect(() => {
    if (isOpeningLauncher) {
      setMobileExpanded(false);
      setRecentExpanded(false);
      setRouteOptionsExpanded(false);
      setStepsExpanded(false);
      setResolveError(null);
    }
  }, [isOpeningLauncher]);

  useEffect(() => {
    const onWinPointerMove = (e: PointerEvent) => {
      if (dragStartYRef.current === null) return;
      const dy = e.clientY - dragStartYRef.current;
      if (dy <= -20) {
        setRecentExpanded(true);
        didDragRef.current = true;
        dragStartYRef.current = e.clientY;
      } else if (dy >= 20) {
        setRecentExpanded(false);
        didDragRef.current = true;
        dragStartYRef.current = e.clientY;
      }
    };
    const onWinPointerUp = () => {
      dragStartYRef.current = null;
    };
    window.addEventListener('pointermove', onWinPointerMove);
    window.addEventListener('pointerup', onWinPointerUp);
    window.addEventListener('pointercancel', onWinPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerUp);
      window.removeEventListener('pointercancel', onWinPointerUp);
    };
  }, []);

  const handleLauncherPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, [role="listbox"]')) {
        dragStartYRef.current = null;
        return;
      }
      dragStartYRef.current = e.clientY;
      didDragRef.current = false;
    },
    []
  );

  const routeAlerts = useMemo(() => {
    if (!activeRoute || activeRoute.path.length < 2) return [];
    return scanAlertsAlongRoute(
      alerts,
      activeRoute.path,
      activeRoute.distanceMeters
    );
  }, [alerts, activeRoute]);

  const advisories = useMemo(
    () => getIberianRouteAdvisories(origin, destination, locale),
    [origin, destination, locale]
  );

  const filteredAlerts =
    countryFilter === 'ALL'
      ? alerts
      : alerts.filter((a) => a.country === countryFilter);

  const handleCalculateRouteClick = useCallback(async () => {
    setResolveError(null);
    setResolvingRoute(true);

    try {
      let nextOrigin = origin;
      let nextDest = destination;

      if (!nextOrigin && originRawText.trim().length >= 2) {
        nextOrigin = await resolveTextToIberianPlace(
          placesLib,
          originRawText,
          locale
        );
        if (nextOrigin) onOriginChange(nextOrigin);
      }

      if (!nextDest && destRawText.trim().length >= 2) {
        nextDest = await resolveTextToIberianPlace(
          placesLib,
          destRawText,
          locale
        );
        if (nextDest) onDestinationChange(nextDest);
      }

      if (!nextOrigin || !nextDest) {
        setResolveError(
          locale === 'pt'
            ? 'Indica uma origem e um destino válidos em Portugal ou Espanha.'
            : 'Indica un origen y un destino válidos en Portugal o España.'
        );
      }
    } catch {
      setResolveError(
        locale === 'pt'
          ? 'Não foi possível validar os locais indicados.'
          : 'No se pudieron validar los lugares indicados.'
      );
    } finally {
      setResolvingRoute(false);
    }
  }, [
    placesLib,
    origin,
    destination,
    originRawText,
    destRawText,
    locale,
    onOriginChange,
    onDestinationChange,
  ]);

  const needsCalculateCta =
    destRawText.trim().length >= 2 &&
    (!destination || (!origin && originRawText.trim().length >= 2));

  return (
    <aside
      className={`z-20 flex-col bg-white dark:bg-[#0D121B]/95 backdrop-blur-xl border-slate-200 dark:border-white/[0.08] transition-transform duration-200
        ${isNavigating ? 'hidden lg:flex' : 'flex'}
        fixed bottom-0 left-0 right-0 rounded-t-3xl border-t shadow-2xl
        ${
          isOpeningLauncher
            ? 'overflow-visible max-h-none lg:fixed lg:bottom-4 lg:left-[102px] lg:right-4 lg:mx-auto lg:w-full lg:max-w-[520px] lg:h-auto lg:rounded-3xl lg:border lg:shadow-2xl'
            : `lg:static lg:w-[400px] xl:w-[420px] lg:shrink-0 lg:rounded-none lg:border-t-0 lg:border-r lg:shadow-none lg:h-full ${
                mobileExpanded ? 'max-h-[76dvh]' : 'max-h-[64px] lg:max-h-none'
              }`
        }`}
    >
      {/* Mobile Compact Handle (shown when route is active or in secondary tabs) */}
      {!isOpeningLauncher && (
        <div className="flex lg:hidden items-center justify-between gap-2 px-4 py-2.5 w-full">
        <button
          type="button"
          onClick={() => setMobileExpanded((v) => !v)}
          className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left"
        >
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate tabular-nums">
              {activeRoute
                ? `${formatDuration(activeRoute.durationMillis, locale)} · ${formatDistance(activeRoute.distanceMeters)}`
                : locale === 'pt'
                  ? 'Planear rota (PT / ES)'
                  : 'Planificar ruta (PT / ES)'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {activeRoute
                ? `${routeAlerts.length} ${locale === 'pt' ? 'alertas no percurso' : 'alertas en ruta'}`
                : `${filteredAlerts.length} ${locale === 'pt' ? 'alertas ativos na Ibéria' : 'alertas activas en Iberia'}`}
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-[#161E2E] text-slate-700 dark:text-slate-200">
            {mobileExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </span>
        </button>

        {activeRoute && !isNavigating && (
          <button
            type="button"
            onClick={() => {
              onStartNavigation();
              setMobileExpanded(false);
            }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 text-xs font-bold text-white shadow-sm transition-colors"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>{locale === 'pt' ? 'Iniciar' : 'Iniciar'}</span>
          </button>
        )}
        </div>
      )}

      {/* Desktop Head-Unit Module Header (hidden on clean bottom opening screen) */}
      {!isOpeningLauncher && (
        <div className="hidden lg:flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-white/[0.08]">
        <div>
          <h2 className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            {activeTab === 'routes'
              ? locale === 'pt'
                ? 'Navegação & Rotas'
                : 'Navegación y Rutas'
              : activeTab === 'alerts'
                ? `${copy.alertsTab} (${alerts.length})`
                : locale === 'pt'
                  ? 'Launcher Ibéria'
                  : 'Launcher Iberia'}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeTab === 'routes'
              ? locale === 'pt'
                ? 'Portugal & Espanha · Trânsito em tempo real'
                : 'Portugal y España · Tráfico en tiempo real'
              : activeTab === 'alerts'
                ? locale === 'pt'
                  ? 'Radar, obras e ocorrências da comunidade'
                  : 'Radares, obras e incidencias comunitarias'
                : locale === 'pt'
                  ? 'Centros urbanos e regras rodoviárias'
                  : 'Áreas urbanas y normativa vial'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
            {filteredAlerts.length} {locale === 'pt' ? 'ativos' : 'activas'}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            title={locale === 'pt' ? 'Definições' : 'Ajustes'}
            aria-label={locale === 'pt' ? 'Definições' : 'Ajustes'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2436] transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </button>
        </div>
      </div>
      )}

      {/* Mobile Workspace Toolbar (hidden on clean bottom opening screen) */}
      {!isOpeningLauncher && (
      <div className="lg:hidden px-4 pt-3 pb-3 border-b border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#131A27] rounded-xl flex-1 border border-slate-200/70 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => onTabChange('routes')}
              className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'routes'
                  ? 'bg-white dark:bg-[#1C2638] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {copy.routesTab}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('alerts')}
              className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap tabular-nums ${
                activeTab === 'alerts'
                  ? 'bg-white dark:bg-[#1C2638] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {copy.alertsTab} ({alerts.length})
            </button>
            <button
              type="button"
              onClick={() => onTabChange('iberia')}
              className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'iberia'
                  ? 'bg-white dark:bg-[#1C2638] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {copy.iberiaTab}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              title={locale === 'pt' ? 'Definições' : 'Ajustes'}
              aria-label={locale === 'pt' ? 'Definições' : 'Ajustes'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2436] transition-colors"
            >
              <Settings className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            </button>
            <button
              type="button"
              onClick={() => onLocaleChange(locale === 'pt' ? 'es' : 'pt')}
              title={
                locale === 'pt'
                  ? 'Mudar idioma para Espanhol'
                  : 'Cambiar idioma a Portugués'
              }
              className="flex h-10 items-center gap-1 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131A27] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2436] transition-colors"
            >
              <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>{locale.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              title={isDark ? copy.dayMode : copy.nightMode}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2436] transition-colors"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Body: Clean Bottom Launcher on open, or Scrollable Tab Content when active */}
      <div
        className={
          isOpeningLauncher
            ? 'flex-1 flex flex-col justify-end px-4 pt-2 pb-3.5 overflow-visible'
            : 'flex-1 overflow-y-auto via-scroll p-4 space-y-4'
        }
      >
        {activeTab === 'routes' && isOpeningLauncher && (
          <div
            className="space-y-2.5"
            data-testid="opening-bottom-launcher"
            onPointerDown={handleLauncherPointerDown}
          >
            {/* Drag Handle Pill */}
            <button
              type="button"
              data-testid="recent-searches-drag-handle"
              onClick={() => {
                if (!didDragRef.current) {
                  setRecentExpanded((v) => !v);
                }
                didDragRef.current = false;
              }}
              aria-expanded={recentExpanded}
              aria-label={
                locale === 'pt'
                  ? 'Arrastar para mostrar pesquisas recentes'
                  : 'Arrastrar para mostrar búsquedas recientes'
              }
              className="flex w-full items-center justify-center py-1 touch-none cursor-grab active:cursor-grabbing"
            >
              <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-white/25" />
            </button>

            {/* 1. Destination Input (+ Voice) + Gear Icon Settings Button to the right */}
            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <PlaceSearchInput
                  label={locale === 'pt' ? 'Destino' : 'Destino'}
                  placeholder={copy.destinationPlaceholder}
                  value={destination}
                  onChange={onDestinationChange}
                  onRawTextChange={setDestRawText}
                  locale={locale}
                  accentTone="destination"
                  showVoiceButton
                  dropdownPlacement="top"
                />
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                title={locale === 'pt' ? 'Definições' : 'Ajustes'}
                aria-label={locale === 'pt' ? 'Definições' : 'Ajustes'}
                className="flex w-[54px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182132] transition-colors cursor-pointer"
              >
                <Settings className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              </button>
            </div>

            {needsCalculateCta && (
              <button
                type="button"
                disabled={resolvingRoute}
                onClick={() => void handleCalculateRouteClick()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 hover:bg-sky-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {resolvingRoute ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RouteIcon className="h-4 w-4" />
                )}
                <span>{copy.calculateRoute}</span>
              </button>
            )}

            {resolveError && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                {resolveError}
              </div>
            )}

            {/* 2. Compact Favorite Destinations (3 per row, icon + text on same line) */}
            {favorites.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5" aria-label="Destinos favoritos">
                {favorites.map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => onSelectFavorite(fav)}
                    className="flex h-10 min-h-[40px] items-center justify-start gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] px-2.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:border-sky-500/60 hover:bg-slate-100 dark:hover:bg-[#182132] transition-colors cursor-pointer"
                  >
                    <span className="flex shrink-0 items-center justify-center">
                      {fav.icon === 'home' ? (
                        <Home className="h-3.5 w-3.5 text-amber-500" />
                      ) : fav.icon === 'work' ? (
                        <Briefcase className="h-3.5 w-3.5 text-sky-500" />
                      ) : fav.icon === 'plane' ? (
                        <Plane className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                      )}
                    </span>
                    <span className="font-display text-xs font-bold leading-none truncate min-w-0 flex-1">
                      {fav.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* 3. Recent Searches History (below Favorites, max 5 rows, revealed by dragging up) */}
            <div
              data-testid="recent-searches-panel"
              aria-hidden={!recentExpanded}
              className={`overflow-hidden transition-all duration-200 ${
                recentExpanded
                  ? 'max-h-[260px] opacity-100 pt-1'
                  : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#111723] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <History className="h-3.5 w-3.5 text-sky-500" />
                    <span>
                      {locale === 'pt'
                        ? 'Pesquisas recentes'
                        : 'Búsquedas recientes'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRecentExpanded(false)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {recentSearches.length === 0 ? (
                  <p className="px-1.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'pt'
                      ? 'Ainda sem pesquisas recentes.'
                      : 'Aún no hay búsquedas recientes.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {recentSearches.slice(0, 5).map((item, idx) => (
                      <li key={`${item.id ?? item.name}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => onSelectRecentSearch(item)}
                          className="flex h-10 w-full items-center gap-2.5 px-2 text-left rounded-lg hover:bg-slate-100 dark:hover:bg-[#192234] transition-colors cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="flex-1 min-w-0 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {item.name}
                          </span>
                          {item.country && (
                            <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400 shrink-0">
                              {item.country}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Subtle Drag Indicator for Recent Searches */}
            <button
              type="button"
              onClick={() => {
                if (!didDragRef.current) {
                  setRecentExpanded((v) => !v);
                }
                didDragRef.current = false;
              }}
              className="flex w-full items-center justify-center gap-1 py-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 touch-none cursor-grab active:cursor-grabbing select-none"
            >
              {recentExpanded ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>
                    {locale === 'pt' ? 'Recolher histórico' : 'Ocultar historial'}
                  </span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>
                    {locale === 'pt'
                      ? 'Arrasta para pesquisas recentes'
                      : 'Arrastra para búsquedas recientes'}
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {activeTab === 'routes' && !isOpeningLauncher && (
          <>
            {/* Destination Search + Voice + Optional Origin & Route Modifiers */}
            <div className="space-y-2.5 relative">
              <PlaceSearchInput
                label={locale === 'pt' ? 'Destino' : 'Destino'}
                placeholder={copy.destinationPlaceholder}
                value={destination}
                onChange={onDestinationChange}
                onRawTextChange={setDestRawText}
                locale={locale}
                accentTone="destination"
                showVoiceButton
              />

              {/* If geolocation wasn't available yet and user chose a destination, prompt for origin */}
              {(!origin || routeOptionsExpanded) && (
                <div className="space-y-2 pt-0.5">
                  <PlaceSearchInput
                    label={locale === 'pt' ? 'Origem' : 'Origen'}
                    placeholder={copy.originPlaceholder}
                    value={origin}
                    onChange={onOriginChange}
                    onRawTextChange={setOriginRawText}
                    locale={locale}
                    accentTone="origin"
                    showGpsButton
                    onUseGps={onUseGpsOrigin}
                    gpsLoading={gpsLoading}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onModifiersChange({
                            ...modifiers,
                            avoidTolls: !modifiers.avoidTolls,
                          })
                        }
                        aria-pressed={modifiers.avoidTolls}
                        className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          modifiers.avoidTolls
                            ? 'border-sky-500/70 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                        }`}
                      >
                        {copy.avoidTolls}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onModifiersChange({
                            ...modifiers,
                            avoidHighways: !modifiers.avoidHighways,
                          })
                        }
                        aria-pressed={modifiers.avoidHighways}
                        className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          modifiers.avoidHighways
                            ? 'border-sky-500/70 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                        }`}
                      >
                        {copy.avoidHighways}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onSwapPlaces}
                      disabled={!origin && !destination}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2334] transition-colors disabled:opacity-40 shrink-0 cursor-pointer"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                      <span>{copy.swap}</span>
                    </button>
                  </div>
                </div>
              )}

              {origin && (
                <button
                  type="button"
                  onClick={() => setRouteOptionsExpanded((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/70 dark:bg-[#111723] px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161F30] transition-colors cursor-pointer"
                >
                  <span className="truncate">
                    {locale === 'pt' ? 'Origem:' : 'Origen:'}{' '}
                    <strong className="text-slate-900 dark:text-white">{origin.name}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 shrink-0 ml-2">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>{routeOptionsExpanded ? (locale === 'pt' ? 'Ocultar' : 'Ocultar') : (locale === 'pt' ? 'Opções' : 'Opciones')}</span>
                  </span>
                </button>
              )}
            </div>

            {needsCalculateCta && (
              <button
                type="button"
                disabled={resolvingRoute}
                onClick={() => void handleCalculateRouteClick()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 hover:bg-sky-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {resolvingRoute ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RouteIcon className="h-4 w-4" />
                )}
                <span>{copy.calculateRoute}</span>
              </button>
            )}

            {resolveError && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                {resolveError}
              </div>
            )}

            {/* Loading / Error Route States */}
            {routingLoading && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] p-4 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
                <span>{copy.calculatingRoute}</span>
              </div>
            )}

            {routingError && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {routingError}
              </div>
            )}

            {/* Computed Route Hero + Better-than-Waze Intelligence */}
            {!routingLoading && activeRoute && (
              <div className="space-y-4">
                {/* Immediate Prominent Start Navigation CTA */}
                {!isNavigating && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartNavigation();
                      setMobileExpanded(false);
                    }}
                    className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3.5 text-white shadow-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/20">
                        <Navigation className="h-5 w-5 fill-current" />
                      </span>
                      <div className="text-left">
                        <div className="font-display text-base font-bold leading-tight">
                          {copy.startNavigation}
                        </div>
                        <div className="text-xs text-emerald-50/90 tabular-nums">
                          {locale === 'pt' ? 'Chegada às' : 'Llegada a las'}{' '}
                          {formatArrivalClock(
                            activeRoute.durationMillis,
                            destination?.country,
                            locale
                          )}{' '}
                          · {formatDistance(activeRoute.distanceMeters)}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-extrabold tabular-nums">
                      {formatDuration(activeRoute.durationMillis, locale)}
                    </span>
                  </button>
                )}

                {/* Route Options Selector */}
                <div className="space-y-2">
                  {routes.map((route, idx) => {
                    const selected = idx === selectedRouteIndex;
                    const delayMinutes = Math.round(
                      (route.durationMillis - route.staticDurationMillis) / 60000
                    );
                    const eta = formatArrivalClock(
                      route.durationMillis,
                      destination?.country,
                      locale
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSelectRouteIndex(idx)}
                        className={`w-full rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-sky-500/80 bg-sky-500/10 dark:bg-sky-500/15'
                            : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] hover:bg-slate-100 dark:hover:bg-[#182132]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2">
                            <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {formatDuration(route.durationMillis, locale)}
                            </span>
                            <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                              {eta}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            {formatDistance(route.distanceMeters)}
                          </span>
                        </div>

                        <div className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {route.summary}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span
                            className={
                              delayMinutes >= 4
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-emerald-600 dark:text-emerald-400 font-medium'
                            }
                          >
                            {delayMinutes >= 3
                              ? `+${delayMinutes} min ${copy.trafficDelay}`
                              : copy.freeFlow}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {route.hasTolls
                              ? route.tollText || copy.withTolls
                              : copy.noTolls}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Toll vs Toll-Free Comparator (Unique PT/ES Value) */}
                {tollComparison && !modifiers.avoidTolls && (
                  <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        {locale === 'pt'
                          ? 'Comparador Via Verde / Sem Portagens'
                          : 'Comparador Peajes / Sin Peajes'}
                      </span>
                      {tollComparison.savingsText && (
                        <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {tollComparison.savingsText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300/90 tabular-nums">
                      {locale === 'pt'
                        ? `Sem portagens: ${formatDuration(tollComparison.tollFreeDurationMillis, locale)} (${tollComparison.timeDiffMinutes >= 0 ? `+${tollComparison.timeDiffMinutes}` : tollComparison.timeDiffMinutes} min · ${formatDistance(tollComparison.tollFreeDistanceMeters)})`
                        : `Sin peajes: ${formatDuration(tollComparison.tollFreeDurationMillis, locale)} (${tollComparison.timeDiffMinutes >= 0 ? `+${tollComparison.timeDiffMinutes}` : tollComparison.timeDiffMinutes} min · ${formatDistance(tollComparison.tollFreeDistanceMeters)})`}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onModifiersChange({ ...modifiers, avoidTolls: true })
                      }
                      className="min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      {locale === 'pt'
                        ? 'Trocar para rota sem portagens'
                        : 'Cambiar a ruta sin peajes'}
                    </button>
                  </div>
                )}

                {/* Route-Scoped Radar & Hazard Scanner */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      {copy.alertsOnRouteTitle} ({routeAlerts.length})
                    </h3>
                    {routeAlerts.length === 0 && (
                      <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    )}
                  </div>

                  {routeAlerts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {copy.noAlertsOnRoute}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                      {routeAlerts.map(({ alert, kmAlongRoute }) => {
                        const meta = ALERT_CATEGORIES[alert.category];
                        return (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              onFocusAlert(alert);
                              setMobileExpanded(false);
                            }}
                            className="flex w-full items-center gap-2.5 py-2.5 first:pt-0 last:pb-0 text-left hover:bg-slate-100/70 dark:hover:bg-white/[0.04] rounded-xl px-1.5 -mx-1.5 transition-colors cursor-pointer"
                          >
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.bgClass} ${meta.textClass}`}
                            >
                              <AlertCategoryIcon
                                category={alert.category}
                                className="h-4 w-4"
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-semibold ${meta.textClass}`}>
                                  {meta.shortLabel[locale]}
                                  {alert.speedLimitKmh
                                    ? ` · ${alert.speedLimitKmh} km/h`
                                    : ''}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                  km {kmAlongRoute}
                                </span>
                              </div>
                              <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                                {alert.road}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live Fuel & EV Stop Finder (Places API New) */}
                <FuelEvFinder
                  activeRoute={activeRoute}
                  waypoints={waypoints}
                  onAddWaypoint={onAddWaypoint}
                  onRemoveWaypoint={onRemoveWaypoint}
                  locale={locale}
                />

                {/* Cross-Border & ZBE Advisories */}
                {advisories.map((adv) => (
                  <div
                    key={adv.id}
                    className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs ${
                      adv.tone === 'warning'
                        ? 'border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                        : 'border-sky-200 dark:border-sky-500/35 bg-sky-50/70 dark:bg-sky-950/35 text-sky-900 dark:text-sky-200'
                    }`}
                  >
                    {adv.tone === 'warning' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
                    )}
                    <div className="space-y-0.5 leading-relaxed">
                      <div className="font-bold">{adv.title}</div>
                      <p className="opacity-90">{adv.detail}</p>
                    </div>
                  </div>
                ))}

                {/* Step-by-Step Instructions */}
                {activeRoute.steps.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-white/[0.08] pt-3">
                    <button
                      type="button"
                      onClick={() => setStepsExpanded((s) => !s)}
                      className="flex min-h-[40px] w-full items-center justify-between py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <span>
                        {copy.stepsTitle} ({activeRoute.steps.length})
                      </span>
                      {stepsExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {stepsExpanded && (
                      <ol className="mt-2 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                        {activeRoute.steps.map((step, i) => (
                          <li
                            key={i}
                            className="py-2.5 flex items-start justify-between gap-3"
                          >
                            <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                              {i + 1}. {step.instruction}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                              {formatDistance(step.distanceMeters)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'alerts' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#131A27] border border-slate-200/70 dark:border-white/[0.06] rounded-xl">
              {(['ALL', 'PT', 'ES'] as const).map((filterVal) => (
                <button
                  key={filterVal}
                  type="button"
                  onClick={() => onCountryFilterChange(filterVal)}
                  className={`min-h-[38px] py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    countryFilter === filterVal
                      ? 'bg-white dark:bg-[#1C2638] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {filterVal === 'ALL'
                    ? copy.allCountries
                    : filterVal === 'PT'
                      ? copy.portugal
                      : copy.spain}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {filteredAlerts.map((alert) => {
                const meta = ALERT_CATEGORIES[alert.category];
                return (
                  <div
                    key={alert.id}
                    className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onFocusAlert(alert);
                        setMobileExpanded(false);
                      }}
                      className="flex w-full items-start gap-3 text-left group cursor-pointer"
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.bgClass} ${meta.textClass}`}
                      >
                        <AlertCategoryIcon
                          category={alert.category}
                          className="h-5 w-5"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className={`font-semibold ${meta.textClass}`}>
                            {meta.label[locale]} · {alert.country}
                            {alert.speedLimitKmh
                              ? ` · ${alert.speedLimitKmh} km/h`
                              : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(alert.createdAt, locale)}
                          </span>
                        </div>
                        <div className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate">
                          {alert.road}
                        </div>
                        {alert.description && (
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {alert.description}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {alert.confirmations}{' '}
                        {locale === 'pt' ? 'confirmações' : 'confirmaciones'} ·{' '}
                        {alert.reporterName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onConfirmAlert(alert.id)}
                          title={copy.stillThere}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#192233] hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                        >
                          <ThumbsUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissAlert(alert.id)}
                          title={copy.gone}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#192233] hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <ThumbsDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'iberia' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2.5">
                {locale === 'pt'
                  ? 'Principais Áreas Metropolitanas'
                  : 'Principales Áreas Metropolitanas'}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {IBERIAN_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      onSelectHub(hub);
                      setMobileExpanded(false);
                    }}
                    className="flex min-h-[76px] flex-col justify-between items-start rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] p-3.5 text-left hover:border-sky-500/70 hover:bg-slate-100 dark:hover:bg-[#182132] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {hub.name}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400">
                        {hub.country}
                      </span>
                    </div>
                    <span className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate w-full">
                      {hub.subtitle[locale]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] p-4 space-y-3">
              <div className="flex items-center gap-2 font-display text-xs font-bold text-slate-900 dark:text-white">
                <MapPin className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>
                  {locale === 'pt'
                    ? 'Guia Rápido · Portugal & Espanha'
                    : 'Guía Rápida · Portugal y España'}
                </span>
              </div>

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <div>
                  <strong className="text-slate-900 dark:text-white">
                    Portugal (ANSR / Via Verde):
                  </strong>{' '}
                  {locale === 'pt'
                    ? 'Autoestradas 120 km/h · Vias rápidas 100 km/h · Localidades 50 km/h. Pórticos eletrónicos e portagens tradicionais.'
                    : 'Autopistas 120 km/h · Vías rápidas 100 km/h · Poblado 50 km/h. Pórticos electrónicos y peajes.'}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                  <strong className="text-slate-900 dark:text-white">
                    Espanha (DGT / Autopistas):
                  </strong>{' '}
                  {locale === 'pt'
                    ? 'Autovías e autopistas 120 km/h · Convencionais 90 km/h · Urbanas 30/50 km/h. Fusos horários +1h face a Portugal.'
                    : 'Autovías y autopistas 120 km/h · Convencionales 90 km/h · Urbanas 30/50 km/h. Huso horario +1h respecto a Portugal.'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
