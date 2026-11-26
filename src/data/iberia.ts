import type {
  AlertCategory,
  AppLocale,
  CountryCode,
  FavoriteDestination,
  IberianCorridorPreset,
  IberianHub,
  VoiceProfileId,
} from '../types/navigation';

/**
 * Geographic bounds covering mainland Portugal, Spain, and the Balearic Islands.
 * Used for map camera restriction so the app stays focused on the Iberian Peninsula.
 */
export const IBERIA_MAP_BOUNDS: google.maps.LatLngBoundsLiteral = {
  north: 43.95,
  south: 35.85,
  west: -9.65,
  east: 4.45,
};

/**
 * Extended bounds including Madeira, Azores, and Canary Islands for validation.
 */
export function isWithinIberia(lat: number, lng: number): boolean {
  const mainlandAndBalearics =
    lat >= 35.8 && lat <= 43.95 && lng >= -9.65 && lng <= 4.5;
  const madeira = lat >= 32.3 && lat <= 33.2 && lng >= -17.4 && lng <= -16.2;
  const azores = lat >= 36.8 && lat <= 39.8 && lng >= -31.5 && lng <= -24.9;
  const canaries = lat >= 27.6 && lat <= 29.5 && lng >= -18.3 && lng <= -13.3;
  return mainlandAndBalearics || madeira || azores || canaries;
}

/**
 * Approximate country inference (PT vs ES) for user-submitted map clicks or community reports.
 */
export function inferIberiaCountry(lat: number, lng: number): CountryCode {
  // Azores & Madeira
  if (lng < -15 && lat > 31) return 'PT';
  // Canary Islands
  if (lat < 30 && lng < -13) return 'ES';
  // Mainland Portugal approximate polygon boundary
  if (lng <= -8.15 && lat >= 36.95 && lat <= 42.16) return 'PT';
  if (lng <= -7.35 && lat >= 37.1 && lat <= 41.95 && !(lat > 41.88 && lng > -8.2)) {
    return 'PT';
  }
  if (lat >= 41.1 && lat <= 41.95 && lng >= -7.35 && lng <= -6.2) {
    return 'PT';
  }
  if (lat >= 38.7 && lat <= 40.2 && lng >= -7.5 && lng <= -6.95) {
    return 'PT';
  }
  return 'ES';
}

export const IBERIAN_CENTER = { lat: 39.75, lng: -4.85 };

export const IBERIAN_HUBS: IberianHub[] = [
  {
    id: 'lisboa',
    name: 'Lisboa',
    country: 'PT',
    subtitle: { pt: 'Ponte 25 de Abril · IC19', es: 'Puente 25 de Abril · IC19' },
    location: { lat: 38.7223, lng: -9.1393 },
    zoom: 12,
  },
  {
    id: 'porto',
    name: 'Porto',
    country: 'PT',
    subtitle: { pt: 'VCI · Ponte do Freixo', es: 'VCI · Puente do Freixo' },
    location: { lat: 41.1579, lng: -8.6291 },
    zoom: 12,
  },
  {
    id: 'faro',
    name: 'Faro / Algarve',
    country: 'PT',
    subtitle: { pt: 'Via do Infante (A22)', es: 'Vía do Infante (A22)' },
    location: { lat: 37.0194, lng: -7.9304 },
    zoom: 11,
  },
  {
    id: 'madrid',
    name: 'Madrid',
    country: 'ES',
    subtitle: { pt: 'M-30 · M-40 · A-1/A-6', es: 'M-30 · M-40 · A-1/A-6' },
    location: { lat: 40.4168, lng: -3.7038 },
    zoom: 12,
  },
  {
    id: 'barcelona',
    name: 'Barcelona',
    country: 'ES',
    subtitle: { pt: 'Ronda Litoral · AP-7', es: 'Ronda Litoral · AP-7' },
    location: { lat: 41.3874, lng: 2.1686 },
    zoom: 12,
  },
  {
    id: 'sevilha',
    name: 'Sevilha',
    country: 'ES',
    subtitle: { pt: 'SE-30 · A-49 (Huelva)', es: 'SE-30 · A-49 (Huelva)' },
    location: { lat: 37.3891, lng: -5.9845 },
    zoom: 12,
  },
  {
    id: 'valencia',
    name: 'Valência',
    country: 'ES',
    subtitle: { pt: 'V-30 · A-3 · AP-7', es: 'V-30 · A-3 · AP-7' },
    location: { lat: 39.4699, lng: -0.3763 },
    zoom: 12,
  },
  {
    id: 'vigo',
    name: 'Vigo',
    country: 'ES',
    subtitle: { pt: 'AP-9 · Fronteira Valença', es: 'AP-9 · Frontera Tui' },
    location: { lat: 42.2406, lng: -8.7207 },
    zoom: 12,
  },
];

export const IBERIAN_CORRIDORS: IberianCorridorPreset[] = [
  {
    id: 'lisboa-porto',
    label: 'Lisboa → Porto',
    highway: 'A1 Autoestrada do Norte',
    origin: {
      name: 'Lisboa',
      address: 'Lisboa, Portugal',
      location: { lat: 38.7223, lng: -9.1393 },
      country: 'PT',
    },
    destination: {
      name: 'Porto',
      address: 'Porto, Portugal',
      location: { lat: 41.1579, lng: -8.6291 },
      country: 'PT',
    },
  },
  {
    id: 'lisboa-madrid',
    label: 'Lisboa → Madrid',
    highway: 'A6 / A-5 (Fronteira Caia)',
    origin: {
      name: 'Lisboa',
      address: 'Lisboa, Portugal',
      location: { lat: 38.7223, lng: -9.1393 },
      country: 'PT',
    },
    destination: {
      name: 'Madrid',
      address: 'Madrid, España',
      location: { lat: 40.4168, lng: -3.7038 },
      country: 'ES',
    },
  },
  {
    id: 'madrid-barcelona',
    label: 'Madrid → Barcelona',
    highway: 'A-2 / AP-2',
    origin: {
      name: 'Madrid',
      address: 'Madrid, España',
      location: { lat: 40.4168, lng: -3.7038 },
      country: 'ES',
    },
    destination: {
      name: 'Barcelona',
      address: 'Barcelona, España',
      location: { lat: 41.3874, lng: 2.1686 },
      country: 'ES',
    },
  },
  {
    id: 'porto-vigo',
    label: 'Porto → Vigo',
    highway: 'A3 / AP-9 (Valença–Tui)',
    origin: {
      name: 'Porto',
      address: 'Porto, Portugal',
      location: { lat: 41.1579, lng: -8.6291 },
      country: 'PT',
    },
    destination: {
      name: 'Vigo',
      address: 'Vigo, España',
      location: { lat: 42.2406, lng: -8.7207 },
      country: 'ES',
    },
  },
];

export interface AlertCategoryMeta {
  id: AlertCategory;
  label: { pt: string; es: string };
  shortLabel: { pt: string; es: string };
  bgClass: string;
  textClass: string;
  markerBg: string;
  markerBorder: string;
}

export const ALERT_CATEGORIES: Record<AlertCategory, AlertCategoryMeta> = {
  radar: {
    id: 'radar',
    label: { pt: 'Radar', es: 'Radar' },
    shortLabel: { pt: 'Radar', es: 'Radar' },
    bgClass: 'bg-amber-500/15 dark:bg-amber-400/15',
    textClass: 'text-amber-700 dark:text-amber-300',
    markerBg: '#F59E0B',
    markerBorder: '#92400E',
  },
  traffic: {
    id: 'traffic',
    label: { pt: 'Trânsito intenso', es: 'Tráfico denso' },
    shortLabel: { pt: 'Trânsito', es: 'Tráfico' },
    bgClass: 'bg-orange-500/15 dark:bg-orange-400/15',
    textClass: 'text-orange-700 dark:text-orange-300',
    markerBg: '#EA580C',
    markerBorder: '#7C2D12',
  },
  accident: {
    id: 'accident',
    label: { pt: 'Acidente', es: 'Accidente' },
    shortLabel: { pt: 'Acidente', es: 'Accidente' },
    bgClass: 'bg-rose-500/15 dark:bg-rose-400/15',
    textClass: 'text-rose-700 dark:text-rose-300',
    markerBg: '#E11D48',
    markerBorder: '#881337',
  },
  police: {
    id: 'police',
    label: { pt: 'Polícia / Controlo', es: 'Policía / Control' },
    shortLabel: { pt: 'Polícia', es: 'Policía' },
    bgClass: 'bg-sky-500/15 dark:bg-sky-400/15',
    textClass: 'text-sky-700 dark:text-sky-300',
    markerBg: '#0284C7',
    markerBorder: '#0C4A6E',
  },
  construction: {
    id: 'construction',
    label: { pt: 'Obras na via', es: 'Obras en la vía' },
    shortLabel: { pt: 'Obras', es: 'Obras' },
    bgClass: 'bg-yellow-500/15 dark:bg-yellow-400/15',
    textClass: 'text-yellow-700 dark:text-yellow-300',
    markerBg: '#CA8A04',
    markerBorder: '#713F12',
  },
  hazard: {
    id: 'hazard',
    label: { pt: 'Perigo na estrada', es: 'Peligro en la vía' },
    shortLabel: { pt: 'Perigo', es: 'Peligro' },
    bgClass: 'bg-red-500/15 dark:bg-red-400/15',
    textClass: 'text-red-700 dark:text-red-300',
    markerBg: '#DC2626',
    markerBorder: '#7F1D1D',
  },
  toll: {
    id: 'toll',
    label: { pt: 'Portagem / Pórtico', es: 'Peaje / Pórtico' },
    shortLabel: { pt: 'Portagem', es: 'Peaje' },
    bgClass: 'bg-emerald-500/15 dark:bg-emerald-400/15',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    markerBg: '#059669',
    markerBorder: '#064E3B',
  },
};

export const UI_TEXT = {
  pt: {
    appTitle: 'ViaIbérica',
    routesTab: 'Rotas',
    alertsTab: 'Alertas',
    iberiaTab: 'Ibéria',
    reportAlert: 'Reportar Alerta',
    originPlaceholder: 'Origem em Portugal ou Espanha...',
    destinationPlaceholder: 'Para onde vais? (PT / ES)',
    useMyLocation: 'Usar a minha localização',
    swap: 'Inverter',
    calculateRoute: 'Calcular Rota',
    avoidTolls: 'Evitar portagens',
    avoidHighways: 'Evitar autoestradas',
    avoidFerries: 'Evitar ferries',
    popularCorridors: 'Corredores frequentes',
    calculatingRoute: 'A calcular rota com trânsito em tempo real...',
    noRouteYet: 'Escolhe uma origem e um destino em Portugal ou Espanha para veres rotas, portagens, radares e postos no percurso.',
    startNavigation: 'Iniciar Navegação',
    stopNavigation: 'Terminar',
    pause: 'Pausar',
    resume: 'Retomar',
    speed: 'Velocidade',
    withTolls: 'Com Portagens',
    noTolls: 'Sem portagens',
    trafficDelay: 'atraso de trânsito',
    freeFlow: 'Trânsito fluido',
    stepsTitle: 'Indicações passo a passo',
    allCountries: 'Todos',
    portugal: 'Portugal',
    spain: 'Espanha',
    stillThere: 'Ainda lá está',
    gone: 'Já não está',
    trafficLayer: 'Trânsito',
    view3D: 'Vista 3D',
    recenter: 'Centrar Ibéria',
    myGps: 'O meu GPS',
    nightMode: 'Modo Noturno',
    dayMode: 'Modo Diurno',
    voiceOn: 'Voz ativa',
    voiceOff: 'Sem voz',
    clickMapToPick: 'Clica no mapa (PT/ES) para marcar o local do alerta',
    borderCrossingNotice: 'Rota transfronteiriça Portugal ↔ Espanha: atenção à mudança de fuso horário (WET ↔ CET) e limites locais.',
    outsideIberiaError: 'A ViaIbérica opera exclusivamente em Portugal e Espanha.',
    alertsOnRouteTitle: 'Alertas no teu percurso',
    noAlertsOnRoute: 'Nenhum alerta reportado ao longo deste percurso.',
    fuelStopsBtn: 'Combustível',
    evStopsBtn: 'Carregadores EV',
  },
  es: {
    appTitle: 'ViaIbérica',
    routesTab: 'Rutas',
    alertsTab: 'Alertas',
    iberiaTab: 'Iberia',
    reportAlert: 'Reportar Alerta',
    originPlaceholder: 'Origen en Portugal o España...',
    destinationPlaceholder: '¿A dónde vas? (PT / ES)',
    useMyLocation: 'Usar mi ubicación',
    swap: 'Invertir',
    calculateRoute: 'Calcular Ruta',
    avoidTolls: 'Evitar peajes',
    avoidHighways: 'Evitar autopistas',
    avoidFerries: 'Evitar ferris',
    popularCorridors: 'Corredores frecuentes',
    calculatingRoute: 'Calculando ruta con tráfico en tiempo real...',
    noRouteYet: 'Elige un origen y un destino en Portugal o España para ver rutas, peajes, radares y estaciones en el recorrido.',
    startNavigation: 'Iniciar Navegación',
    stopNavigation: 'Finalizar',
    pause: 'Pausar',
    resume: 'Reanudar',
    speed: 'Velocidad',
    withTolls: 'Con Peajes',
    noTolls: 'Sin peajes',
    trafficDelay: 'retraso por tráfico',
    freeFlow: 'Tráfico fluido',
    stepsTitle: 'Indicaciones paso a paso',
    allCountries: 'Todos',
    portugal: 'Portugal',
    spain: 'España',
    stillThere: 'Sigue ahí',
    gone: 'Ya no está',
    trafficLayer: 'Tráfico',
    view3D: 'Vista 3D',
    recenter: 'Centrar Iberia',
    myGps: 'Mi GPS',
    nightMode: 'Modo Noche',
    dayMode: 'Modo Día',
    voiceOn: 'Voz activa',
    voiceOff: 'Sin voz',
    clickMapToPick: 'Haz clic en el mapa (PT/ES) para marcar la ubicación de la alerta',
    borderCrossingNotice: 'Ruta transfronteriza Portugal ↔ España: atención al cambio de huso horario (WET ↔ CET) y límites locales.',
    outsideIberiaError: 'ViaIbérica opera exclusivamente en Portugal y España.',
    alertsOnRouteTitle: 'Alertas en tu ruta',
    noAlertsOnRoute: 'Sin alertas reportadas a lo largo de este recorrido.',
    fuelStopsBtn: 'Gasolineras',
    evStopsBtn: 'Cargadores EV',
  },
} as const;

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

export function formatDuration(millis: number, locale: AppLocale): string {
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return locale === 'pt' ? `${hours} h ${mins} min` : `${hours} h ${mins} min`;
}

export function formatRelativeTime(isoDate: string, locale: AppLocale): string {
  const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return locale === 'pt' ? 'agora mesmo' : 'ahora mismo';
  if (mins < 60) return locale === 'pt' ? `há ${mins} min` : `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  return locale === 'pt' ? `há ${hours} h` : `hace ${hours} h`;
}

export const DEFAULT_FAVORITE_DESTINATIONS: FavoriteDestination[] = [
  {
    id: 'fav-lisboa-centro',
    label: 'Lisboa Centro',
    icon: 'home',
    place: {
      name: 'Marquês de Pombal, Lisboa',
      address: 'Praça Marquês de Pombal, Lisboa, Portugal',
      location: { lat: 38.7253, lng: -9.1501 },
      country: 'PT',
    },
  },
  {
    id: 'fav-aeroporto-lisboa',
    label: 'Aeroporto LIS',
    icon: 'plane',
    place: {
      name: 'Aeroporto Humberto Delgado, Lisboa',
      address: 'Alameda das Comunidades Portuguesas, Lisboa, Portugal',
      location: { lat: 38.7756, lng: -9.1354 },
      country: 'PT',
    },
  },
  {
    id: 'fav-porto-aliados',
    label: 'Porto Centro',
    icon: 'work',
    place: {
      name: 'Avenida dos Aliados, Porto',
      address: 'Av. dos Aliados, Porto, Portugal',
      location: { lat: 41.1486, lng: -8.6109 },
      country: 'PT',
    },
  },
];

export const SUGGESTED_FAVORITE_TEMPLATES: FavoriteDestination[] = [
  ...DEFAULT_FAVORITE_DESTINATIONS,
  {
    id: 'fav-porto-aeroporto',
    label: 'Aeroporto OPO',
    icon: 'plane',
    place: {
      name: 'Aeroporto Francisco Sá Carneiro, Porto',
      address: 'Maia, Porto, Portugal',
      location: { lat: 41.2481, lng: -8.6814 },
      country: 'PT',
    },
  },
  {
    id: 'fav-faro',
    label: 'Faro / Algarve',
    icon: 'star',
    place: {
      name: 'Faro, Algarve',
      address: 'Faro, Portugal',
      location: { lat: 37.0194, lng: -7.9304 },
      country: 'PT',
    },
  },
  {
    id: 'fav-madrid-atocha',
    label: 'Madrid Centro',
    icon: 'star',
    place: {
      name: 'Madrid Atocha',
      address: 'Plaza del Emperador Carlos V, Madrid, España',
      location: { lat: 40.4068, lng: -3.6895 },
      country: 'ES',
    },
  },
];

export const VOICE_PROFILE_OPTIONS: Array<{
  id: VoiceProfileId;
  label: { pt: string; es: string };
  description: { pt: string; es: string };
}> = [
  {
    id: 'pt-pt-clara',
    label: { pt: 'Português (PT) · Clara', es: 'Portugués (PT) · Clara' },
    description: {
      pt: 'Voz europeia natural e equilibrada',
      es: 'Voz portuguesa europea equilibrada',
    },
  },
  {
    id: 'pt-pt-grave',
    label: { pt: 'Português (PT) · Duarte (Grave)', es: 'Portugués (PT) · Duarte (Grave)' },
    description: {
      pt: 'Tom mais grave e cadência pausada',
      es: 'Tono más grave y pausado',
    },
  },
  {
    id: 'pt-pt-rapida',
    label: { pt: 'Português (PT) · Dinâmica', es: 'Portugués (PT) · Dinámica' },
    description: {
      pt: 'Indicações mais rápidas para condução ágil',
      es: 'Indicaciones rápidas para conducción ágil',
    },
  },
  {
    id: 'pt-br',
    label: { pt: 'Português (BR) · Alternativa', es: 'Portugués (BR) · Alternativa' },
    description: {
      pt: 'Voz lusófona alternativa',
      es: 'Voz lusófona alternativa',
    },
  },
  {
    id: 'es-es',
    label: { pt: 'Espanhol (ES) · Castelhano', es: 'Español (ES) · Castellano' },
    description: {
      pt: 'Voz castelhana para condução em Espanha',
      es: 'Voz castellana natural',
    },
  },
];

