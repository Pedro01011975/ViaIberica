export type CountryCode = 'PT' | 'ES';

export type AppLocale = 'pt' | 'es';

export type AlertCategory =
  | 'radar'
  | 'traffic'
  | 'accident'
  | 'police'
  | 'construction'
  | 'hazard'
  | 'toll';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RoadAlert {
  id: string;
  category: AlertCategory;
  country: CountryCode;
  road: string;
  description: string;
  location: LatLngPoint;
  confirmations: number;
  dismissals: number;
  createdAt: string;
  reporterName: string;
  speedLimitKmh?: number;
}

export interface SelectedPlace {
  id?: string;
  name: string;
  address: string;
  location: LatLngPoint;
  country?: CountryCode;
  stopKind?: 'fuel' | 'ev';
}

export interface RouteStepSummary {
  instruction: string;
  maneuver: string;
  distanceMeters: number;
  durationMillis: number;
  startLocation?: LatLngPoint;
  endLocation?: LatLngPoint;
}

export interface RouteOption {
  index: number;
  summary: string;
  distanceMeters: number;
  durationMillis: number;
  staticDurationMillis: number;
  hasTolls: boolean;
  tollText: string | null;
  tollAmountEur: number | null;
  warnings: string[];
  path: LatLngPoint[];
  steps: RouteStepSummary[];
  viewport: google.maps.LatLngBounds | null;
  rawRoute: google.maps.routes.Route;
}

export interface TollComparison {
  tollFreeDistanceMeters: number;
  tollFreeDurationMillis: number;
  timeDiffMinutes: number;
  distanceDiffKm: number;
  savingsText: string | null;
}

export interface RouteScannedAlert {
  alert: RoadAlert;
  kmAlongRoute: number;
  distanceToRouteMeters: number;
  progressRatio: number;
}

export interface RouteModifiers {
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
}

export interface IberianHub {
  id: string;
  name: string;
  country: CountryCode;
  subtitle: { pt: string; es: string };
  location: LatLngPoint;
  zoom: number;
}

export interface IberianCorridorPreset {
  id: string;
  label: string;
  highway: string;
  origin: SelectedPlace;
  destination: SelectedPlace;
}

export interface FavoriteDestination {
  id: string;
  label: string;
  place: SelectedPlace;
  icon?: 'home' | 'work' | 'plane' | 'star';
}

export type VoiceProfileId =
  | 'pt-pt-clara'
  | 'pt-pt-grave'
  | 'pt-pt-rapida'
  | 'pt-br'
  | 'es-es';

export interface AppSettings {
  favorites: FavoriteDestination[];
  voiceProfile: VoiceProfileId;
  avoidTolls: boolean;
  avoidHighways: boolean;
}

