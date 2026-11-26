import { useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Plus, Star, Trash2, Zap } from 'lucide-react';
import { FuelColorIcon } from './CockpitIcons';
import type { AppLocale, RouteOption, SelectedPlace } from '../types/navigation';
import {
  IBERIA_MAP_BOUNDS,
  inferIberiaCountry,
  isWithinIberia,
} from '../data/iberia';
import { extractCountryCode } from '../hooks/useAutocompleteSuggestions';
import { checkAndDispatchQuotaError, haversineDistanceMeters } from '../utils/quota';

interface FuelEvFinderProps {
  activeRoute: RouteOption;
  waypoints: SelectedPlace[];
  onAddWaypoint: (stop: SelectedPlace) => void;
  onRemoveWaypoint: (index: number) => void;
  locale: AppLocale;
}

interface DiscoveredStop {
  place: SelectedPlace;
  rating?: number;
  userRatingCount?: number;
  distFromMidKm: number;
}

export function FuelEvFinder({
  activeRoute,
  waypoints,
  onAddWaypoint,
  onRemoveWaypoint,
  locale,
}: FuelEvFinderProps) {
  const placesLib = useMapsLibrary('places');
  const [activeKind, setActiveKind] = useState<'fuel' | 'ev' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<DiscoveredStop[]>([]);

  const searchAlongRoute = async (kind: 'fuel' | 'ev') => {
    if (!placesLib || activeRoute.path.length === 0) return;

    if (activeKind === kind && results.length > 0) {
      setActiveKind(null);
      return;
    }

    setActiveKind(kind);
    setLoading(true);
    setError(null);
    setResults([]);

    try {
      const midIdx = Math.floor(activeRoute.path.length * 0.5);
      const midPt = activeRoute.path[midIdx];

      const { places } = await placesLib.Place.searchByText({
        textQuery:
          kind === 'fuel'
            ? locale === 'pt'
              ? 'Posto de combustível área de serviço'
              : 'Gasolinera área de servicio'
            : locale === 'pt'
              ? 'Posto carregamento veículos elétricos'
              : 'Estación de carga vehículos eléctricos',
        includedType:
          kind === 'fuel' ? 'gas_station' : 'electric_vehicle_charging_station',
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'addressComponents',
        ],
        locationBias: {
          center: midPt,
          radius: 35000,
        },
        locationRestriction: IBERIA_MAP_BOUNDS,
        language: locale === 'pt' ? 'pt-PT' : 'es-ES',
        maxResultCount: 5,
      });

      const parsed: DiscoveredStop[] = [];
      for (const p of places ?? []) {
        if (!p.location) continue;
        const lat = p.location.lat();
        const lng = p.location.lng();
        if (!isWithinIberia(lat, lng)) continue;

        const stop: SelectedPlace = {
          id: p.id,
          name: p.displayName || (kind === 'fuel' ? 'Posto' : 'Carregador EV'),
          address: p.formattedAddress || '',
          location: { lat, lng },
          country:
            extractCountryCode(p.addressComponents) ??
            inferIberiaCountry(lat, lng),
          stopKind: kind,
        };

        parsed.push({
          place: stop,
          rating: p.rating ?? undefined,
          userRatingCount: p.userRatingCount ?? undefined,
          distFromMidKm: Math.round(
            haversineDistanceMeters(midPt, stop.location) / 1000
          ),
        });
      }

      setResults(parsed);
      if (parsed.length === 0) {
        setError(
          locale === 'pt'
            ? 'Sem estações disponíveis junto ao meio do percurso.'
            : 'Sin estaciones disponibles cerca del punto medio de la ruta.'
        );
      }
    } catch (err) {
      checkAndDispatchQuotaError(err);
      setError(
        locale === 'pt'
          ? 'Não foi possível pesquisar estações agora.'
          : 'No se pudieron buscar estaciones ahora.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Added Waypoint Chips */}
      {waypoints.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {locale === 'pt' ? 'Paragens adicionadas' : 'Paradas añadidas'}
          </div>
          {waypoints.map((wp, idx) => (
            <div
              key={`${wp.id || wp.name}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {wp.stopKind === 'ev' ? (
                  <Zap className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#101622]">
                    <FuelColorIcon className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {wp.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onRemoveWaypoint(idx)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-100 dark:hover:bg-rose-900/40 hover:text-rose-600 transition-colors cursor-pointer"
                title={locale === 'pt' ? 'Remover paragem' : 'Quitar parada'}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Search Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void searchAlongRoute('fuel')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeKind === 'fuel'
              ? 'border-amber-500/70 bg-amber-500/15 text-amber-800 dark:text-amber-200'
              : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182132]'
          }`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#101622]">
            <FuelColorIcon className="h-4 w-4" />
          </span>
          <span>
            {locale === 'pt' ? '+ Combustível' : '+ Gasolineras'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void searchAlongRoute('ev')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeKind === 'ev'
              ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
              : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182132]'
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-emerald-500" />
          <span>
            {locale === 'pt' ? '+ Carregador EV' : '+ Cargador EV'}
          </span>
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />
          <span>
            {locale === 'pt'
              ? 'A procurar estações reais no percurso...'
              : 'Buscando estaciones reales en la ruta...'}
          </span>
        </div>
      )}

      {error && !loading && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{error}</p>
      )}

      {activeKind && !loading && results.length > 0 && (
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-slate-50 dark:bg-[#131A27]">
          {results.map((item, idx) => {
            const alreadyAdded = waypoints.some(
              (w) => w.name === item.place.name
            );
            return (
              <div
                key={item.place.id || idx}
                className="flex items-center justify-between gap-2.5 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.place.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.place.address}</span>
                  </div>
                  {item.rating && (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                      <Star className="h-3 w-3 fill-current" />
                      <span>{item.rating.toFixed(1)}</span>
                      {item.userRatingCount ? (
                        <span className="text-slate-400">
                          ({item.userRatingCount})
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => {
                    onAddWaypoint(item.place);
                    setActiveKind(null);
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 px-3 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {alreadyAdded
                      ? locale === 'pt'
                        ? 'Adicionada'
                        : 'Añadida'
                      : locale === 'pt'
                        ? 'Paragem'
                        : 'Parada'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
