import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type {
  AppLocale,
  LatLngPoint,
  RouteModifiers,
  RouteOption,
  RouteStepSummary,
  SelectedPlace,
  TollComparison,
} from '../types/navigation';
import { checkAndDispatchQuotaError } from '../utils/quota';

interface RouteLayerProps {
  origin: SelectedPlace | null;
  destination: SelectedPlace | null;
  waypoints: SelectedPlace[];
  modifiers: RouteModifiers;
  locale: AppLocale;
  selectedRouteIndex: number;
  isNavigating: boolean;
  onRoutesComputed: (routes: RouteOption[]) => void;
  onTollComparisonChange: (comparison: TollComparison | null) => void;
  onRoutingStateChange: (loading: boolean, error: string | null) => void;
}

function toLatLngPoint(
  pt:
    | google.maps.LatLng
    | google.maps.LatLngLiteral
    | google.maps.LatLngAltitude
): LatLngPoint {
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return { lat, lng };
}

function formatTollPrice(
  route: google.maps.routes.Route,
  locale: AppLocale
): { hasTolls: boolean; tollText: string | null; tollAmountEur: number | null } {
  const routeAdvisory = route.travelAdvisory as
    | {
        tollInfo?: {
          estimatedPrice?: Array<{
            currencyCode?: string;
            units?: string | number;
            nanos?: number;
          }>;
        };
      }
    | null
    | undefined;
  const legAdvisory = route.legs?.[0]?.travelAdvisory as
    | {
        tollInfo?: {
          estimatedPrice?: Array<{
            currencyCode?: string;
            units?: string | number;
            nanos?: number;
          }>;
        };
      }
    | null
    | undefined;

  const tollInfo = routeAdvisory?.tollInfo ?? legAdvisory?.tollInfo;
  if (!tollInfo) {
    return { hasTolls: false, tollText: null, tollAmountEur: null };
  }

  const price = tollInfo.estimatedPrice?.[0];
  if (!price) {
    return {
      hasTolls: true,
      tollText: locale === 'pt' ? 'Inclui portagens' : 'Incluye peajes',
      tollAmountEur: null,
    };
  }

  const units = Number(price.units ?? 0);
  const nanos = Number(price.nanos ?? 0) / 1e9;
  const total = units + nanos;
  if (Number.isFinite(total) && total > 0) {
    const currency = price.currencyCode || 'EUR';
    return {
      hasTolls: true,
      tollText: `${total.toFixed(2)} ${currency}`,
      tollAmountEur: currency === 'EUR' ? total : null,
    };
  }

  return {
    hasTolls: true,
    tollText: locale === 'pt' ? 'Inclui portagens' : 'Incluye peajes',
    tollAmountEur: null,
  };
}

function parseRawRoutes(
  rawRoutes: google.maps.routes.Route[],
  locale: AppLocale
): RouteOption[] {
  return rawRoutes.map((route, idx) => {
    const directPath = (route.path ?? []).map((p) => toLatLngPoint(p));
    const steps: RouteStepSummary[] = [];
    const fallbackPoints: LatLngPoint[] = [];
    const legs = route.legs ?? [];

    for (const leg of legs) {
      for (const step of leg.steps ?? []) {
        const start = step.startLocation
          ? toLatLngPoint(step.startLocation)
          : undefined;
        const end = step.endLocation
          ? toLatLngPoint(step.endLocation)
          : undefined;
        if (start) fallbackPoints.push(start);
        if (end) fallbackPoints.push(end);

        steps.push({
          instruction:
            step.instructions ||
            (locale === 'pt' ? 'Seguir em frente' : 'Continuar recto'),
          maneuver: String(step.maneuver ?? 'STRAIGHT'),
          distanceMeters: step.distanceMeters ?? 0,
          durationMillis: step.staticDurationMillis ?? 0,
          startLocation: start,
          endLocation: end,
        });
      }
    }

    const path = directPath.length >= 2 ? directPath : fallbackPoints;
    const { hasTolls, tollText, tollAmountEur } = formatTollPrice(route, locale);

    return {
      index: idx,
      summary:
        route.description ||
        (idx === 0
          ? locale === 'pt'
            ? 'Rota principal'
            : 'Ruta principal'
          : `${locale === 'pt' ? 'Alternativa' : 'Alternativa'} ${idx}`),
      distanceMeters: route.distanceMeters ?? 0,
      durationMillis: route.durationMillis ?? 0,
      staticDurationMillis:
        route.staticDurationMillis ?? route.durationMillis ?? 0,
      hasTolls,
      tollText,
      tollAmountEur,
      warnings: route.warnings ?? [],
      path,
      steps,
      viewport: route.viewport ?? null,
      rawRoute: route,
    };
  });
}

export function RouteLayer({
  origin,
  destination,
  waypoints,
  modifiers,
  locale,
  selectedRouteIndex,
  isNavigating,
  onRoutesComputed,
  onTollComparisonChange,
  onRoutingStateChange,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const [computedRoutes, setComputedRoutes] = useState<RouteOption[]>([]);
  const lastFittedKeyRef = useRef<string>('');

  const clearPolylines = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  };

  // Compute primary routes + optional toll-free comparison
  useEffect(() => {
    if (!routesLib || !map || !origin || !destination) {
      clearPolylines();
      lastFittedKeyRef.current = '';
      setComputedRoutes([]);
      onRoutesComputed([]);
      onTollComparisonChange(null);
      onRoutingStateChange(false, null);
      return;
    }

    let cancelled = false;
    clearPolylines();
    onRoutingStateChange(true, null);
    onTollComparisonChange(null);

    const intermediates: google.maps.routes.Waypoint[] | undefined =
      waypoints.length > 0
        ? waypoints.map((wp) => ({
            location: wp.location,
            vehicleStopover: true,
          }))
        : undefined;

    const baseFields = [
      'description',
      'path',
      'distanceMeters',
      'durationMillis',
      'staticDurationMillis',
      'viewport',
      'legs',
      'travelAdvisory',
      'localizedValues',
      'warnings',
    ];

    const minimalFields = [
      'description',
      'path',
      'distanceMeters',
      'durationMillis',
      'viewport',
      'legs',
    ];

    const lang = locale === 'pt' ? 'pt-PT' : 'es-ES';

    const runCompute = async () => {
      try {
        return await routesLib.Route.computeRoutes({
          origin: origin.location,
          destination: destination.location,
          intermediates,
          travelMode: routesLib.TravelMode.DRIVING,
          routingPreference: 'TRAFFIC_AWARE' as google.maps.routes.RoutingPreference,
          computeAlternativeRoutes: waypoints.length === 0,
          extraComputations: ['TRAFFIC_ON_POLYLINE', 'TOLLS'],
          language: lang,
          routeModifiers: {
            avoidTolls: modifiers.avoidTolls,
            avoidHighways: modifiers.avoidHighways,
            avoidFerries: modifiers.avoidFerries,
          },
          fields: [...baseFields, 'speedPaths'],
        });
      } catch (err1) {
        if (checkAndDispatchQuotaError(err1)) throw err1;
        try {
          return await routesLib.Route.computeRoutes({
            origin: origin.location,
            destination: destination.location,
            intermediates,
            travelMode: routesLib.TravelMode.DRIVING,
            routingPreference: 'TRAFFIC_AWARE' as google.maps.routes.RoutingPreference,
            computeAlternativeRoutes: waypoints.length === 0,
            language: lang,
            routeModifiers: {
              avoidTolls: modifiers.avoidTolls,
              avoidHighways: modifiers.avoidHighways,
              avoidFerries: modifiers.avoidFerries,
            },
            fields: baseFields,
          });
        } catch (err2) {
          if (checkAndDispatchQuotaError(err2)) throw err2;
          return await routesLib.Route.computeRoutes({
            origin: origin.location,
            destination: destination.location,
            intermediates,
            travelMode: routesLib.TravelMode.DRIVING,
            language: lang,
            fields: minimalFields,
          });
        }
      }
    };

    runCompute()
      .then(async (response) => {
        if (cancelled) return;
        const rawRoutes = response.routes ?? [];
        if (rawRoutes.length === 0) {
          setComputedRoutes([]);
          onRoutesComputed([]);
          onRoutingStateChange(
            false,
            locale === 'pt'
              ? 'Não foi encontrada rota rodoviária entre estes dois pontos.'
              : 'No se encontró una ruta por carretera entre estos puntos.'
          );
          return;
        }

        const parsed = parseRawRoutes(rawRoutes, locale);
        setComputedRoutes(parsed);
        onRoutesComputed(parsed);
        onRoutingStateChange(false, null);

        // Compute background toll-free comparator if primary route uses tolls
        const primary = parsed[0];
        if (
          primary &&
          primary.hasTolls &&
          !modifiers.avoidTolls &&
          waypoints.length === 0
        ) {
          const existingFreeAlt = parsed.find((r) => !r.hasTolls);
          if (existingFreeAlt) {
            const timeDiffMinutes = Math.round(
              (existingFreeAlt.durationMillis - primary.durationMillis) / 60000
            );
            const distanceDiffKm = Math.round(
              (existingFreeAlt.distanceMeters - primary.distanceMeters) / 1000
            );
            onTollComparisonChange({
              tollFreeDistanceMeters: existingFreeAlt.distanceMeters,
              tollFreeDurationMillis: existingFreeAlt.durationMillis,
              timeDiffMinutes,
              distanceDiffKm,
              savingsText: primary.tollText,
            });
          } else {
            try {
              const freeRes = await routesLib.Route.computeRoutes({
                origin: origin.location,
                destination: destination.location,
                travelMode: routesLib.TravelMode.DRIVING,
                routingPreference: 'TRAFFIC_AWARE' as google.maps.routes.RoutingPreference,
                computeAlternativeRoutes: false,
                language: lang,
                routeModifiers: {
                  avoidTolls: true,
                  avoidHighways: modifiers.avoidHighways,
                  avoidFerries: modifiers.avoidFerries,
                },
                fields: ['distanceMeters', 'durationMillis', 'description'],
              });
              if (cancelled) return;
              const freeRoute = freeRes.routes?.[0];
              if (freeRoute) {
                const freeDur = freeRoute.durationMillis ?? 0;
                const freeDist = freeRoute.distanceMeters ?? 0;
                const timeDiffMinutes = Math.round(
                  (freeDur - primary.durationMillis) / 60000
                );
                const distanceDiffKm = Math.round(
                  (freeDist - primary.distanceMeters) / 1000
                );
                onTollComparisonChange({
                  tollFreeDistanceMeters: freeDist,
                  tollFreeDurationMillis: freeDur,
                  timeDiffMinutes,
                  distanceDiffKm,
                  savingsText: primary.tollText,
                });
              }
            } catch {
              // Toll comparison is optional; ignore silent fallback failure
            }
          }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        checkAndDispatchQuotaError(err);
        setComputedRoutes([]);
        onRoutesComputed([]);
        onRoutingStateChange(
          false,
          locale === 'pt'
            ? 'Erro ao calcular a rota. Verifica os locais escolhidos.'
            : 'Error al calcular la ruta. Comprueba los lugares elegidos.'
        );
      });

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [
    routesLib,
    map,
    origin,
    destination,
    waypoints,
    modifiers.avoidTolls,
    modifiers.avoidHighways,
    modifiers.avoidFerries,
    locale,
    onRoutesComputed,
    onTollComparisonChange,
    onRoutingStateChange,
  ]);

  // Draw polylines reliably whenever routes or selection change
  useEffect(() => {
    if (!map) return;
    clearPolylines();

    if (computedRoutes.length === 0) return;

    const activeIdx =
      selectedRouteIndex >= 0 && selectedRouteIndex < computedRoutes.length
        ? selectedRouteIndex
        : 0;

    // Render alternative routes subtly underneath
    computedRoutes.forEach((opt, idx) => {
      if (idx === activeIdx) return;
      if (opt.path.length >= 2) {
        const altBase = new google.maps.Polyline({
          path: opt.path,
          geodesic: true,
          strokeColor: '#64748B',
          strokeOpacity: 0.45,
          strokeWeight: 5,
          zIndex: 1,
          map,
        });
        polylinesRef.current.push(altBase);
      }
    });

    const active = computedRoutes[activeIdx];
    if (active.path.length >= 2) {
      // Dark outer casing for crisp contrast on day & night maps
      const casing = new google.maps.Polyline({
        path: active.path,
        geodesic: true,
        strokeColor: '#0C4A6E',
        strokeOpacity: 0.92,
        strokeWeight: 10,
        zIndex: 8,
        map,
      });
      polylinesRef.current.push(casing);

      // Guaranteed visible Waze-style electric blue base stroke
      const guaranteedLine = new google.maps.Polyline({
        path: active.path,
        geodesic: true,
        strokeColor: '#0EA5E9',
        strokeOpacity: 0.96,
        strokeWeight: 6,
        zIndex: 9,
        map,
      });
      polylinesRef.current.push(guaranteedLine);
    }

    // Layer Google traffic-speed colored segments on top when available
    try {
      const trafficLines = active.rawRoute.createPolylines({
        polylineOptions: (defaults) => ({
          ...defaults,
          strokeColor: defaults.strokeColor || '#0EA5E9',
          strokeOpacity: 1,
          strokeWeight: 6,
          zIndex: 10,
        }),
      });
      trafficLines.forEach((p) => {
        p.setMap(map);
        polylinesRef.current.push(p);
      });
    } catch {
      // Guaranteed base polyline already rendered above
    }

    const wpKey = waypoints.map((w) => `${w.location.lat},${w.location.lng}`).join('|');
    const fitKey = `${origin?.location.lat ?? ''},${origin?.location.lng ?? ''}-${destination?.location.lat ?? ''},${destination?.location.lng ?? ''}-${wpKey}-${activeIdx}`;
    if (!isNavigating && lastFittedKeyRef.current !== fitKey) {
      lastFittedKeyRef.current = fitKey;
      if (active.viewport) {
        map.fitBounds(active.viewport, {
          top: 72,
          right: 48,
          bottom: 72,
          left: 48,
        });
      } else if (active.path.length >= 2) {
        const bounds = new google.maps.LatLngBounds();
        active.path.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { top: 72, right: 48, bottom: 72, left: 48 });
      }
    }

    return () => {
      clearPolylines();
    };
  }, [map, computedRoutes, selectedRouteIndex, origin, destination, waypoints, isNavigating]);

  return (
    <>
      {origin && (
        <AdvancedMarker position={origin.location} title={origin.name} zIndex={45}>
          <Pin
            background="#0284C7"
            borderColor="#0C4A6E"
            glyphColor="#FFFFFF"
            glyphText="A"
          />
        </AdvancedMarker>
      )}

      {waypoints.map((wp, i) => (
        <AdvancedMarker
          key={wp.id || `${wp.location.lat}-${wp.location.lng}-${i}`}
          position={wp.location}
          title={wp.name}
          zIndex={46}
        >
          <Pin
            background={wp.stopKind === 'ev' ? '#10B981' : '#F59E0B'}
            borderColor={wp.stopKind === 'ev' ? '#064E3B' : '#78350F'}
            glyphColor="#FFFFFF"
            glyphText={wp.stopKind === 'ev' ? '⚡' : '⛽'}
          />
        </AdvancedMarker>
      ))}

      {destination && (
        <AdvancedMarker
          position={destination.location}
          title={destination.name}
          zIndex={45}
        >
          <Pin
            background="#E11D48"
            borderColor="#881337"
            glyphColor="#FFFFFF"
            glyphText="B"
          />
        </AdvancedMarker>
      )}
    </>
  );
}
