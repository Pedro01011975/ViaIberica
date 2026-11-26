import type {
  AppLocale,
  CountryCode,
  LatLngPoint,
  RoadAlert,
  RouteScannedAlert,
  SelectedPlace,
} from '../types/navigation';

export function checkAndDispatchQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
        ? JSON.stringify(err)
        : String(err);

  if (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceeded') ||
    text.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function projectPointAlongBearing(
  from: LatLngPoint,
  bearingDeg: number,
  distanceMeters: number
): LatLngPoint {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(from.lat);
  const lng1 = toRad(from.lng);
  const dr = distanceMeters / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(dr) +
      Math.cos(lat1) * Math.sin(dr) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(dr) * Math.cos(lat1),
      Math.cos(dr) - Math.sin(lat1) * Math.sin(lat2)
    );

  return { lat: toDeg(lat2), lng: toDeg(lng2) };
}

export interface RouteDistanceIndex {
  cumDistances: number[];
  totalMeters: number;
}

export function buildRouteDistanceIndex(path: LatLngPoint[]): RouteDistanceIndex {
  if (path.length === 0) {
    return { cumDistances: [], totalMeters: 0 };
  }
  const cumDistances = new Array<number>(path.length);
  cumDistances[0] = 0;
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += haversineDistanceMeters(path[i - 1], path[i]);
    cumDistances[i] = total;
  }
  return { cumDistances, totalMeters: total };
}

export function sampleRouteAtDistance(
  path: LatLngPoint[],
  cumDistances: number[],
  distanceMeters: number
): { position: LatLngPoint; heading: number; segmentIndex: number } {
  if (path.length === 0) {
    return { position: { lat: 39.5, lng: -4.0 }, heading: 0, segmentIndex: 0 };
  }
  if (path.length === 1 || cumDistances.length !== path.length) {
    return { position: path[0], heading: 0, segmentIndex: 0 };
  }

  const total = cumDistances[cumDistances.length - 1];
  const target = Math.max(0, Math.min(total, distanceMeters));

  // Binary search for segment containing target distance
  let lo = 0;
  let hi = cumDistances.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumDistances[mid] <= target) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const d0 = cumDistances[lo];
  const d1 = cumDistances[lo + 1];
  const segLen = Math.max(0.001, d1 - d0);
  const t = Math.max(0, Math.min(1, (target - d0) / segLen));

  const p0 = path[lo];
  const p1 = path[lo + 1];
  const position: LatLngPoint = {
    lat: p0.lat + (p1.lat - p0.lat) * t,
    lng: p0.lng + (p1.lng - p0.lng) * t,
  };

  // Look ~35m ahead along the polyline for stable heading without vertex jitter
  const lookAheadTarget = Math.min(total, target + 35);
  let aheadIdx = lo + 1;
  while (aheadIdx < path.length - 1 && cumDistances[aheadIdx] < lookAheadTarget) {
    aheadIdx++;
  }
  const aheadPt =
    lookAheadTarget >= total ? path[path.length - 1] : path[aheadIdx];
  const heading =
    haversineDistanceMeters(position, aheadPt) >= 0.5
      ? computeBearingDegrees(position, aheadPt)
      : computeBearingDegrees(p0, p1);

  return { position, heading, segmentIndex: lo };
}

export function findNearestDistanceOnRoute(
  point: LatLngPoint,
  path: LatLngPoint[],
  cumDistances: number[]
): { distanceAlongMeters: number; crossTrackMeters: number } {
  if (path.length === 0 || cumDistances.length !== path.length) {
    return { distanceAlongMeters: 0, crossTrackMeters: Infinity };
  }
  let bestIdx = 0;
  let bestDist = Infinity;
  const stride = Math.max(1, Math.floor(path.length / 300));
  for (let i = 0; i < path.length; i += stride) {
    const d = haversineDistanceMeters(point, path[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  // Refine locally around bestIdx
  const start = Math.max(0, bestIdx - stride);
  const end = Math.min(path.length - 1, bestIdx + stride);
  for (let i = start; i <= end; i++) {
    const d = haversineDistanceMeters(point, path[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return {
    distanceAlongMeters: cumDistances[bestIdx] ?? 0,
    crossTrackMeters: bestDist,
  };
}

export function lerpAngleDegrees(
  currentDeg: number,
  targetDeg: number,
  factor: number
): number {
  let diff = ((targetDeg - currentDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return currentDeg + diff * Math.max(0, Math.min(1, factor));
}

/**
 * Computes how many meters ahead of the car the map camera center should look
 * so the car indicator sits 1/4 of screen height below center (~75% from top).
 */
export function computeAheadCenterMeters(
  lat: number,
  zoom: number,
  containerHeightPx: number,
  is3D: boolean
): number {
  const safeHeight = Math.max(360, containerHeightPx || 720);
  const metersPerPx =
    (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const desiredShiftPx = safeHeight * 0.25;
  const tiltCompensation = is3D ? 0.7 : 1;
  return (desiredShiftPx * metersPerPx) / tiltCompensation;
}

/**
 * Finds the closest vertex along a route polyline and estimates distance along route (km).
 */
export function scanAlertsAlongRoute(
  alerts: RoadAlert[],
  path: LatLngPoint[],
  totalDistanceMeters: number,
  maxCorridorMeters = 1400
): RouteScannedAlert[] {
  if (path.length < 2 || alerts.length === 0) return [];

  // Sample path down to at most ~350 points for instant geometric scanning
  const stride = Math.max(1, Math.floor(path.length / 350));
  const sampled: Array<{ pt: LatLngPoint; origIndex: number }> = [];
  for (let i = 0; i < path.length; i += stride) {
    sampled.push({ pt: path[i], origIndex: i });
  }
  if (sampled[sampled.length - 1]?.origIndex !== path.length - 1) {
    sampled.push({ pt: path[path.length - 1], origIndex: path.length - 1 });
  }

  const results: RouteScannedAlert[] = [];
  const totalKm = Math.max(1, totalDistanceMeters / 1000);

  for (const alert of alerts) {
    let bestDist = Infinity;
    let bestIndex = 0;
    for (const s of sampled) {
      const d = haversineDistanceMeters(alert.location, s.pt);
      if (d < bestDist) {
        bestDist = d;
        bestIndex = s.origIndex;
      }
    }

    if (bestDist <= maxCorridorMeters) {
      const progressRatio = bestIndex / Math.max(1, path.length - 1);
      results.push({
        alert,
        kmAlongRoute: Math.round(progressRatio * totalKm),
        distanceToRouteMeters: Math.round(bestDist),
        progressRatio,
      });
    }
  }

  return results.sort((a, b) => a.progressRatio - b.progressRatio);
}

/**
 * Formats estimated arrival wall-clock time respecting Portugal (Europe/Lisbon) vs Spain (Europe/Madrid).
 */
export function formatArrivalClock(
  durationMillis: number,
  destCountry: CountryCode | undefined,
  locale: AppLocale
): string {
  const arrivalDate = new Date(Date.now() + durationMillis);
  const timeZone = destCountry === 'PT' ? 'Europe/Lisbon' : destCountry === 'ES' ? 'Europe/Madrid' : undefined;
  try {
    return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(arrivalDate);
  } catch {
    return arrivalDate.toTimeString().slice(0, 5);
  }
}

export interface IberianRouteAdvisory {
  id: string;
  title: string;
  detail: string;
  tone: 'info' | 'warning';
}

export function getIberianRouteAdvisories(
  origin: SelectedPlace | null,
  destination: SelectedPlace | null,
  locale: AppLocale
): IberianRouteAdvisory[] {
  const advisories: IberianRouteAdvisory[] = [];
  if (!origin || !destination) return advisories;

  if (origin.country && destination.country && origin.country !== destination.country) {
    const ptToEs = origin.country === 'PT' && destination.country === 'ES';
    advisories.push({
      id: 'border',
      tone: 'info',
      title:
        locale === 'pt'
          ? ptToEs
            ? 'Travessia PT → ES (+1h em Espanha)'
            : 'Travessia ES → PT (-1h em Portugal)'
          : ptToEs
            ? 'Cruce PT → ES (+1h en España)'
            : 'Cruce ES → PT (-1h en Portugal)',
      detail:
        locale === 'pt'
          ? 'Chegada apresentada na hora local do destino. Via Verde funciona nas principais autopistas espanholas aderentes (Via-T).'
          : 'Llegada mostrada en hora local de destino. Via-T / Via Verde compatible en autopistas adheridas.',
    });
  }

  const destText = `${destination.name} ${destination.address}`.toLowerCase();
  if (destText.includes('madrid')) {
    advisories.push({
      id: 'zbe-madrid',
      tone: 'warning',
      title: locale === 'pt' ? 'Madrid ZBE · Restrição Ambiental' : 'Madrid ZBE · Zona de Bajas Emisiones',
      detail:
        locale === 'pt'
          ? 'Acesso ao interior da M-30 e Distrito Centro exige dístico ambiental DGT (ou equivalente UE) registado.'
          : 'El acceso al interior de la M-30 y Distrito Centro requiere distintivo ambiental DGT válido.',
    });
  } else if (destText.includes('barcelona')) {
    advisories.push({
      id: 'zbe-bcn',
      tone: 'warning',
      title: locale === 'pt' ? 'Barcelona ZBE Rondes' : 'Barcelona ZBE Rondes',
      detail:
        locale === 'pt'
          ? 'Zona de Baixas Emissões ativa de 2.ª a 6.ª (07h–20h); veículos estrangeiros exigem registo prévio AMB.'
          : 'Zona de Bajas Emisiones activa L-V (07h–20h); matrículas extranjeras requieren registro previo AMB.',
    });
  } else if (destText.includes('lisboa')) {
    advisories.push({
      id: 'zer-lx',
      tone: 'warning',
      title: locale === 'pt' ? 'Lisboa ZER · Zona de Emissões Reduzidas' : 'Lisboa ZER · Zona de Bajas Emisiones',
      detail:
        locale === 'pt'
          ? 'Restrições de circulação em dias úteis (07h–21h) nas Zonas 1 (Av. Liberdade/Baixa) e Zona 2.'
          : 'Restricciones en días laborables (07h–21h) en Zona 1 (Av. Liberdade/Baixa) y Zona 2.',
    });
  }

  return advisories;
}
