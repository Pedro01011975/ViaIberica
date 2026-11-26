import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';
import {
  AdvancedMarker,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Flag,
  Play,
  Plus,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type {
  AlertCategory,
  AppLocale,
  CountryCode,
  LatLngPoint,
  RoadAlert,
  RouteOption,
} from '../types/navigation';
import {
  ALERT_CATEGORIES,
  UI_TEXT,
  formatDistance,
  formatDuration,
  isWithinIberia,
} from '../data/iberia';
import {
  buildRouteDistanceIndex,
  computeAheadCenterMeters,
  computeBearingDegrees,
  findNearestDistanceOnRoute,
  formatArrivalClock,
  haversineDistanceMeters,
  lerpAngleDegrees,
  projectPointAlongBearing,
  sampleRouteAtDistance,
} from '../utils/quota';
import {
  makeSuccinctInstruction,
  speakPortugueseOrSpanish,
  stopSpeech,
  stripHtml,
  unlockNavigationAudio,
} from '../utils/voice';
import { AlertCategoryIcon } from './AlertMarkers';
import { ManeuverDiagram } from './ManeuverDiagram';
import {
  LayersColorIcon,
  Map2DIcon,
  Map3DIcon,
  TargetCenterIcon,
  VoiceColorIcon,
} from './CockpitIcons';

interface NavigationSimulatorProps {
  activeRoute: RouteOption | null;
  destinationCountry?: CountryCode;
  alerts: RoadAlert[];
  isNavigating: boolean;
  is3D: boolean;
  onToggle3D: () => void;
  trafficEnabled: boolean;
  onToggleTraffic: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  recenterSignal: number;
  isVectorMap: boolean;
  mapStageRef: RefObject<HTMLDivElement | null>;
  carMarkerElemRef: MutableRefObject<google.maps.marker.AdvancedMarkerElement | null>;
  carArrowRef: RefObject<HTMLDivElement | null>;
  locale: AppLocale;
  onStopNavigation: () => void;
  onConfirmAlert: (id: string) => void;
  onDismissAlert: (id: string) => void;
  onQuickReport: (payload: {
    category: AlertCategory;
    road: string;
    description: string;
    location: LatLngPoint;
  }) => Promise<RoadAlert | void>;
}

export function CarMarkerOverlay({
  visible,
  initialPosition,
  onMarkerReady,
  arrowRef,
}: {
  visible: boolean;
  initialPosition: LatLngPoint | null;
  onMarkerReady: (
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
  arrowRef: RefObject<HTMLDivElement | null>;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  useEffect(() => {
    onMarkerReady(marker);
    return () => onMarkerReady(null);
  }, [marker, onMarkerReady]);

  if (!visible || !initialPosition) return null;

  return (
    <AdvancedMarker ref={markerRef} position={initialPosition} zIndex={60}>
      <div
        ref={arrowRef}
        className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-[0_6px_18px_rgba(2,132,199,0.55)] ring-4 ring-sky-500/35"
        style={{ willChange: 'transform' }}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-7 w-7 text-sky-600 drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2.5L4.5 20.2L12 16.4L19.5 20.2L12 2.5Z" />
        </svg>
      </div>
    </AdvancedMarker>
  );
}

const QUICK_CATEGORIES: AlertCategory[] = [
  'radar',
  'traffic',
  'accident',
  'police',
  'construction',
  'hazard',
];

interface HudSnapshot {
  distanceAlongMeters: number;
  progressRatio: number;
  currentStepIndex: number;
  nextStepIndex: number | null;
  distToNextManeuverMeters: number;
  currentSpeedMps: number;
  speedKmh: number;
  arrived: boolean;
  hasMovedInGps: boolean;
  nearbyAlert: { alert: RoadAlert; dist: number } | null;
}

function formatAdvanceManeuverPhrase(
  distMeters: number,
  instruction: string,
  locale: AppLocale
): string {
  const clean = makeSuccinctInstruction(instruction, locale).replace(/ → /g, ', ');
  if (!clean) return '';

  // Keep highway codes (A1, IC19) and street abbreviations (R., Av., Trav.) capitalized
  const firstWord = clean.split(/\s+/)[0] ?? '';
  const isCodeOrAbbrev =
    /^[A-Z0-9-]{2,}$/.test(firstWord) ||
    /\d/.test(firstWord) ||
    firstWord.endsWith('.');
  const body = isCodeOrAbbrev
    ? clean
    : clean.charAt(0).toLowerCase() + clean.slice(1);

  if (distMeters < 90) {
    return clean;
  }
  if (distMeters < 950) {
    const rounded = Math.max(100, Math.round(distMeters / 50) * 50);
    return `A ${rounded} metros, ${body}`;
  }
  const km = Math.max(1, Math.round((distMeters / 1000) * 10) / 10);
  if (km === 1) {
    return locale === 'pt'
      ? `A 1 quilómetro, ${body}`
      : `A 1 kilómetro, ${body}`;
  }
  const kmText = String(km).replace('.', ',');
  return locale === 'pt'
    ? `A ${kmText} quilómetros, ${body}`
    : `A ${kmText} kilómetros, ${body}`;
}

export function NavigationSimulator({
  activeRoute,
  destinationCountry,
  alerts,
  isNavigating,
  is3D,
  onToggle3D,
  trafficEnabled,
  onToggleTraffic,
  voiceEnabled,
  onToggleVoice,
  recenterSignal,
  isVectorMap,
  mapStageRef,
  carMarkerElemRef,
  carArrowRef,
  locale,
  onStopNavigation,
  onConfirmAlert,
  onDismissAlert,
  onQuickReport,
}: NavigationSimulatorProps) {
  const map = useMap('viaiberica');
  const [navMode, setNavMode] = useState<'gps' | 'sim'>('gps');
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<1 | 3 | 10>(3);
  const [quickReportOpen, setQuickReportOpen] = useState(false);
  const [reportingCat, setReportingCat] = useState<AlertCategory | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    distanceAlongMeters: 0,
    progressRatio: 0,
    currentStepIndex: 0,
    nextStepIndex: null,
    distToNextManeuverMeters: 0,
    currentSpeedMps: 0,
    speedKmh: 0,
    arrived: false,
    hasMovedInGps: false,
    nearbyAlert: null,
  });

  const copy = UI_TEXT[locale];
  const path = activeRoute?.path ?? [];
  const steps = activeRoute?.steps ?? [];

  const routeIndex = useMemo(() => buildRouteDistanceIndex(path), [path]);

  // Precompute normalized cumulative start & end distances for each maneuver step
  const { stepStartDistances, stepEndDistances } = useMemo(() => {
    if (steps.length === 0 || routeIndex.totalMeters <= 0) {
      return { stepStartDistances: [] as number[], stepEndDistances: [] as number[] };
    }
    const sumSteps = steps.reduce((acc, s) => acc + Math.max(1, s.distanceMeters), 0);
    const scale = routeIndex.totalMeters / Math.max(1, sumSteps);
    const starts: number[] = [];
    const ends: number[] = [];
    let running = 0;
    for (let i = 0; i < steps.length; i++) {
      starts.push(running);
      running += Math.max(1, steps[i].distanceMeters) * scale;
      ends.push(i === steps.length - 1 ? routeIndex.totalMeters : running);
    }
    return { stepStartDistances: starts, stepEndDistances: ends };
  }, [steps, routeIndex.totalMeters]);

  // Mutable 60 FPS state refs (never trigger React re-renders per frame)
  const navModeRef = useRef(navMode);
  navModeRef.current = navMode;
  const simMultRef = useRef(simSpeedMultiplier);
  simMultRef.current = simSpeedMultiplier;
  const is3DRef = useRef(is3D);
  is3DRef.current = is3D;
  const isVectorRef = useRef(isVectorMap);
  isVectorRef.current = isVectorMap;
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;

  const simDistanceRef = useRef(0);
  const displayPosRef = useRef<LatLngPoint | null>(null);
  const displayHeadingRef = useRef<number>(0);
  const gpsTargetPosRef = useRef<LatLngPoint | null>(null);
  const gpsTargetHeadingRef = useRef<number | null>(null);
  const gpsDistanceAlongRef = useRef<number>(0);
  const gpsSpeedKmhRef = useRef<number>(0);
  const hasMovedInGpsRef = useRef<boolean>(false);
  const followCameraRef = useRef<boolean>(true);
  const applyFrameRef = useRef<((pos: LatLngPoint, headingDeg: number) => void) | null>(null);

  // Precompute alert projections along the active route for accurate passing detection
  const alertRoutePosMap = useMemo(() => {
    const mapById = new Map<
      string,
      { distanceAlongMeters: number; crossTrackMeters: number }
    >();
    if (path.length < 2 || routeIndex.cumDistances.length !== path.length) {
      return mapById;
    }
    for (const a of alerts) {
      mapById.set(
        a.id,
        findNearestDistanceOnRoute(a.location, path, routeIndex.cumDistances)
      );
    }
    return mapById;
  }, [alerts, path, routeIndex.cumDistances]);
  const alertRoutePosRef = useRef(alertRoutePosMap);
  alertRoutePosRef.current = alertRoutePosMap;

  // Strict deduplication sets so spoken voice guidance NEVER loops
  const spokenAlertIdsRef = useRef<Set<string>>(new Set());
  const spokenStepIndicesRef = useRef<Set<number>>(new Set());
  const spokenFinalApproachRef = useRef<boolean>(false);
  const spokenArrivalRef = useRef<boolean>(false);
  const selfReportedExpiryRef = useRef<Map<string, number>>(new Map());
  const passedAtRef = useRef<Map<string, number>>(new Map());
  const minSeenDistRef = useRef<Map<string, number>>(new Map());
  const acknowledgedAlertIdsRef = useRef<Set<string>>(new Set());
  const lastVoiceTriggerAtRef = useRef<number>(0);

  const findStepIndexForDistance = (distMeters: number): number => {
    if (stepEndDistances.length === 0) return 0;
    for (let i = 0; i < stepEndDistances.length; i++) {
      if (distMeters < stepEndDistances[i]) return i;
    }
    return stepEndDistances.length - 1;
  };

  // Reset navigation state when starting/stopping or changing route
  useEffect(() => {
    if (isNavigating && path.length > 0) {
      setNavMode('gps');
      setQuickReportOpen(false);
      followCameraRef.current = true;
      simDistanceRef.current = 0;
      gpsDistanceAlongRef.current = 0;
      gpsTargetPosRef.current = null;
      gpsTargetHeadingRef.current = null;
      gpsSpeedKmhRef.current = 0;
      hasMovedInGpsRef.current = false;

      spokenAlertIdsRef.current.clear();
      spokenStepIndicesRef.current.clear();
      spokenFinalApproachRef.current = false;
      spokenArrivalRef.current = false;
      passedAtRef.current.clear();
      minSeenDistRef.current.clear();
      acknowledgedAlertIdsRef.current.clear();

      const initialHeading =
        path.length >= 2 ? computeBearingDegrees(path[0], path[1]) : 0;
      displayPosRef.current = path[0];
      displayHeadingRef.current = initialHeading;

      const firstNextIdx = steps.length > 1 ? 1 : null;
      const firstDistToNext =
        firstNextIdx !== null
          ? stepStartDistances[firstNextIdx] ?? routeIndex.totalMeters
          : routeIndex.totalMeters;

      setHud({
        distanceAlongMeters: 0,
        progressRatio: 0,
        currentStepIndex: 0,
        nextStepIndex: firstNextIdx,
        distToNextManeuverMeters: firstDistToNext,
        currentSpeedMps: 0,
        speedKmh: 0,
        arrived: false,
        hasMovedInGps: false,
        nearbyAlert: null,
      });
    } else {
      stopSpeech();
      displayPosRef.current = null;
      if (mapStageRef.current) {
        mapStageRef.current.style.transform = '';
      }
      if (map && isVectorMap) {
        map.setTilt(0);
        map.setHeading(0);
      }
    }
  }, [isNavigating, activeRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real GPS listener in 'gps' mode
  useEffect(() => {
    if (!isNavigating || navMode !== 'gps' || path.length === 0) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!isWithinIberia(pt.lat, pt.lng)) return;

        gpsTargetPosRef.current = pt;
        if (
          typeof pos.coords.heading === 'number' &&
          !Number.isNaN(pos.coords.heading)
        ) {
          gpsTargetHeadingRef.current = pos.coords.heading;
        }
        if (
          typeof pos.coords.speed === 'number' &&
          !Number.isNaN(pos.coords.speed)
        ) {
          gpsSpeedKmhRef.current = Math.max(0, Math.round(pos.coords.speed * 3.6));
        } else {
          gpsSpeedKmhRef.current = 0;
        }

        const { distanceAlongMeters, crossTrackMeters } =
          findNearestDistanceOnRoute(pt, path, routeIndex.cumDistances);
        if (crossTrackMeters <= 1500) {
          gpsDistanceAlongRef.current = distanceAlongMeters;
        }
        if (
          distanceAlongMeters > 15 ||
          gpsSpeedKmhRef.current >= 5 ||
          haversineDistanceMeters(path[0], pt) > 15
        ) {
          hasMovedInGpsRef.current = true;
        }
      },
      () => {
        // Remain stationary if geolocation is unavailable or denied
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 8000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isNavigating, navMode, path, routeIndex.cumDistances]);

  // 60 FPS Continuous Interpolation + Imperative Camera / Car Marker Loop
  useEffect(() => {
    if (!isNavigating || !map || path.length === 0) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;
    const totalMeters = Math.max(1, routeIndex.totalMeters);

    const applyFrame = (pos: LatLngPoint, headingDeg: number, forceCamera = false) => {
      const targetZoom = is3DRef.current ? 16.6 : 16.2;

      if (followCameraRef.current || forceCamera) {
        if (isVectorRef.current) {
          const containerHeight =
            map.getDiv()?.clientHeight ||
            (typeof window !== 'undefined' ? window.innerHeight : 720);
          const aheadMeters = computeAheadCenterMeters(
            pos.lat,
            targetZoom,
            containerHeight,
            is3DRef.current
          );
          const aheadCenter = projectPointAlongBearing(
            pos,
            headingDeg,
            aheadMeters
          );
          map.moveCamera({
            center: aheadCenter,
            zoom: targetZoom,
            tilt: is3DRef.current ? 50 : 0,
            heading: headingDeg,
          });
          if (carArrowRef.current) {
            carArrowRef.current.style.transform = 'rotate(0deg)';
          }
        } else {
          map.moveCamera({
            center: pos,
            zoom: targetZoom,
          });
          if (mapStageRef.current) {
            mapStageRef.current.style.transform = is3DRef.current
              ? `perspective(1150px) rotateX(34deg) rotateZ(${-headingDeg}deg)`
              : `perspective(1150px) rotateX(0deg) rotateZ(${-headingDeg}deg)`;
          }
          if (carArrowRef.current) {
            // Counter-rotate chevron so it ALWAYS points straight UP while the stage rotates
            carArrowRef.current.style.transform = `rotate(${headingDeg}deg)`;
          }
        }
      }

      if (carMarkerElemRef.current) {
        carMarkerElemRef.current.position = pos;
      }
    };

    applyFrameRef.current = (pos, headingDeg) => applyFrame(pos, headingDeg, true);
    const dragListener = map.addListener('dragstart', () => {
      followCameraRef.current = false;
    });

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let currentPos = displayPosRef.current ?? path[0];
      let targetHeading = displayHeadingRef.current;
      let distAlong = 0;
      let arrived = false;
      let speedKmh = 0;

      if (navModeRef.current === 'sim') {
        const speedMps =
          simMultRef.current === 10
            ? 210
            : simMultRef.current === 3
              ? 82
              : 30;
        simDistanceRef.current = Math.min(
          totalMeters,
          simDistanceRef.current + speedMps * dt
        );
        distAlong = simDistanceRef.current;
        arrived = distAlong >= totalMeters - 1;

        const sampled = sampleRouteAtDistance(
          path,
          routeIndex.cumDistances,
          distAlong
        );
        currentPos = sampled.position;
        targetHeading = sampled.heading;
        speedKmh = arrived
          ? 0
          : Math.round(108 + Math.sin(now * 0.0025) * 6);
      } else {
        // GPS mode: smoothly glide toward latest GPS position (or stay stationary at path[0])
        distAlong = gpsDistanceAlongRef.current;
        speedKmh = gpsSpeedKmhRef.current;
        const targetPos = gpsTargetPosRef.current ?? path[0];
        const lerpPosFactor = 1 - Math.exp(-8 * dt);
        currentPos = {
          lat: currentPos.lat + (targetPos.lat - currentPos.lat) * lerpPosFactor,
          lng: currentPos.lng + (targetPos.lng - currentPos.lng) * lerpPosFactor,
        };
        if (gpsTargetHeadingRef.current !== null) {
          targetHeading = gpsTargetHeadingRef.current;
        } else {
          targetHeading = sampleRouteAtDistance(
            path,
            routeIndex.cumDistances,
            distAlong
          ).heading;
        }
      }

      // Smooth shortest-arc angular damping
      const headingLerp = 1 - Math.exp(-7 * dt);
      const smoothedHeading = lerpAngleDegrees(
        displayHeadingRef.current,
        targetHeading,
        headingLerp
      );

      displayPosRef.current = currentPos;
      displayHeadingRef.current = smoothedHeading;

      applyFrame(currentPos, smoothedHeading);

      // Throttled 5 Hz HUD state sync (distance, ETA, speed, upcoming maneuver, alerts)
      if (now - lastHudSync >= 200 || arrived) {
        lastHudSync = now;
        const progressRatio = Math.min(1, Math.max(0, distAlong / totalMeters));
        const currentStepIndex = findStepIndexForDistance(distAlong);
        const nextStepIndex =
          currentStepIndex + 1 < steps.length ? currentStepIndex + 1 : null;
        const distToNextManeuverMeters =
          nextStepIndex !== null
            ? Math.max(0, (stepStartDistances[nextStepIndex] ?? totalMeters) - distAlong)
            : Math.max(0, totalMeters - distAlong);
        const currentSpeedMps =
          navModeRef.current === 'sim'
            ? simMultRef.current === 10
              ? 210
              : simMultRef.current === 3
                ? 82
                : 30
            : speedKmh / 3.6;

        let closest: { alert: RoadAlert; dist: number } | null = null;
        const wallNow = Date.now();
        for (const a of alertsRef.current) {
          if (acknowledgedAlertIdsRef.current.has(a.id)) {
            continue;
          }
          const selfExpiry = selfReportedExpiryRef.current.get(a.id);
          if (selfExpiry !== undefined && wallNow >= selfExpiry) {
            continue;
          }

          const routePos = alertRoutePosRef.current.get(a.id);
          let displayDist: number | null = null;

          if (routePos && routePos.crossTrackMeters <= 450) {
            const signedDelta = routePos.distanceAlongMeters - distAlong;
            const existingPassedAt = passedAtRef.current.get(a.id);

            if (existingPassedAt === undefined) {
              // Ignore alerts that were already well behind the vehicle before approaching
              if (signedDelta < -120) {
                continue;
              }
              if (signedDelta <= 12) {
                passedAtRef.current.set(a.id, wallNow);
              }
            }

            const passedAt = passedAtRef.current.get(a.id);
            if (passedAt !== undefined) {
              if (wallNow - passedAt >= 3000) {
                continue;
              }
              displayDist = 0;
            } else {
              if (signedDelta > 2200) {
                continue;
              }
              displayDist = Math.max(0, Math.round(signedDelta));
            }
          } else {
            const d = haversineDistanceMeters(currentPos, a.location);
            const existingPassedAt = passedAtRef.current.get(a.id);
            if (existingPassedAt !== undefined) {
              if (wallNow - existingPassedAt >= 3000) {
                continue;
              }
              displayDist = 0;
            } else {
              const prevMin = minSeenDistRef.current.get(a.id) ?? d;
              const nextMin = Math.min(prevMin, d);
              minSeenDistRef.current.set(a.id, nextMin);

              if (d <= 55 || (nextMin <= 250 && d > nextMin + 35)) {
                passedAtRef.current.set(a.id, wallNow);
                displayDist = 0;
              } else {
                if (d > 2200) {
                  continue;
                }
                displayDist = Math.round(d);
              }
            }
          }

          if (displayDist !== null && (!closest || displayDist < closest.dist)) {
            closest = { alert: a, dist: displayDist };
          }
        }

        setHud({
          distanceAlongMeters: distAlong,
          progressRatio,
          currentStepIndex,
          nextStepIndex,
          distToNextManeuverMeters,
          currentSpeedMps,
          speedKmh,
          arrived,
          hasMovedInGps: hasMovedInGpsRef.current,
          nearbyAlert: closest,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      dragListener.remove();
      applyFrameRef.current = null;
    };
  }, [
    isNavigating,
    map,
    path,
    routeIndex,
    stepStartDistances,
    stepEndDistances,
    mapStageRef,
    carMarkerElemRef,
    carArrowRef,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-center camera onto car immediately when user taps "Centrar"
  useEffect(() => {
    if (!isNavigating || recenterSignal === 0) return;
    followCameraRef.current = true;
    if (displayPosRef.current) {
      applyFrameRef.current?.(displayPosRef.current, displayHeadingRef.current);
    }
  }, [isNavigating, recenterSignal]);

  // Loop-proof Anticipatory Portuguese Voice Guidance:
  // Announces the NEXT maneuver WELL BEFORE the intersection (not at the turn!)
  useEffect(() => {
    if (!voiceEnabled || !isNavigating) return;

    if (hud.arrived) {
      if (!spokenArrivalRef.current) {
        spokenArrivalRef.current = true;
        void speakPortugueseOrSpanish(
          locale === 'pt'
            ? 'Chegou ao destino.'
            : 'Ha llegado a su destino.',
          locale
        );
      }
      return;
    }

    if (navMode === 'sim' || hud.hasMovedInGps) {
      // 1. Pre-announce the UPCOMING maneuver ahead of time
      if (hud.nextStepIndex !== null) {
        const nextIdx = hud.nextStepIndex;
        if (!spokenStepIndicesRef.current.has(nextIdx)) {
          const segStart = stepStartDistances[hud.currentStepIndex] ?? 0;
          const segEnd =
            stepEndDistances[hud.currentStepIndex] ?? routeIndex.totalMeters;
          const segLen = Math.max(50, segEnd - segStart);
          const baseLead =
            segLen >= 2000
              ? 650
              : segLen >= 500
                ? 350
                : Math.max(140, segLen * 0.85);
          const speedLead = hud.currentSpeedMps * 4.5;
          const leadThreshold = Math.min(
            Math.max(baseLead, speedLead),
            Math.max(160, segLen * 0.92)
          );

          if (hud.distToNextManeuverMeters <= leadThreshold) {
            spokenStepIndicesRef.current.add(0);
            spokenStepIndicesRef.current.add(hud.currentStepIndex);
            spokenStepIndicesRef.current.add(nextIdx);
            const nextStep = steps[nextIdx];
            if (nextStep) {
              const phrase = formatAdvanceManeuverPhrase(
                hud.distToNextManeuverMeters,
                nextStep.instruction,
                locale
              );
              if (phrase) {
                lastVoiceTriggerAtRef.current = Date.now();
                void speakPortugueseOrSpanish(phrase, locale);
                return;
              }
            }
          }
        }
      } else {
        // Final leg: announce approaching destination before arrival
        const arrivalLead = Math.max(300, hud.currentSpeedMps * 4.5);
        if (
          !spokenFinalApproachRef.current &&
          hud.distToNextManeuverMeters <= arrivalLead &&
          hud.distToNextManeuverMeters > 20
        ) {
          spokenFinalApproachRef.current = true;
          lastVoiceTriggerAtRef.current = Date.now();
          void speakPortugueseOrSpanish(
            locale === 'pt'
              ? 'Chegada em breve.'
              : 'Llegada en breve.',
            locale
          );
          return;
        }
      }

      // 2. Initial stretch guidance when next turn is still far away
      if (
        hud.currentStepIndex === 0 &&
        !spokenStepIndicesRef.current.has(0)
      ) {
        spokenStepIndicesRef.current.add(0);
        const firstStep = steps[0];
        if (firstStep) {
          const clean = makeSuccinctInstruction(firstStep.instruction, locale).replace(
            / → /g,
            ', '
          );
          if (clean) {
            lastVoiceTriggerAtRef.current = Date.now();
            void speakPortugueseOrSpanish(clean, locale);
            return;
          }
        }
      }
    }

    // 3. Community alerts ahead (spoken once, spaced from maneuver prompts)
    if (
      hud.nearbyAlert &&
      hud.nearbyAlert.dist <= 1200 &&
      !passedAtRef.current.has(hud.nearbyAlert.alert.id) &&
      !acknowledgedAlertIdsRef.current.has(hud.nearbyAlert.alert.id) &&
      !selfReportedExpiryRef.current.has(hud.nearbyAlert.alert.id) &&
      Date.now() - lastVoiceTriggerAtRef.current >= 3200
    ) {
      const alert = hud.nearbyAlert.alert;
      if (!spokenAlertIdsRef.current.has(alert.id)) {
        spokenAlertIdsRef.current.add(alert.id);
        lastVoiceTriggerAtRef.current = Date.now();
        const catLabel = ALERT_CATEGORIES[alert.category].shortLabel[locale];
        const roadShort = alert.road.split('·')[0].trim();
        const msg =
          locale === 'pt'
            ? `${catLabel} em ${roadShort}.`
            : `${catLabel} en ${roadShort}.`;
        void speakPortugueseOrSpanish(msg, locale);
      }
    }
  }, [
    voiceEnabled,
    isNavigating,
    hud.arrived,
    hud.nearbyAlert,
    hud.currentStepIndex,
    hud.nextStepIndex,
    hud.distToNextManeuverMeters,
    hud.currentSpeedMps,
    hud.hasMovedInGps,
    navMode,
    steps,
    stepStartDistances,
    stepEndDistances,
    routeIndex.totalMeters,
    locale,
  ]);

  if (!isNavigating || !activeRoute || path.length === 0) {
    return null;
  }

  const currentStep = steps[hud.currentStepIndex] ?? null;
  const nextStep =
    hud.nextStepIndex !== null ? steps[hud.nextStepIndex] ?? null : null;
  const bannerStep = nextStep ?? currentStep;

  const activeSpeedLimit = hud.nearbyAlert?.alert.speedLimitKmh
    ? hud.nearbyAlert.alert.speedLimitKmh
    : hud.progressRatio < 0.08 || hud.progressRatio > 0.92
      ? 50
      : 120;

  const remainingMeters = Math.round(
    activeRoute.distanceMeters * (1 - hud.progressRatio)
  );
  const remainingMillis = Math.round(
    activeRoute.durationMillis * (1 - hud.progressRatio)
  );
  const etaClock = formatArrivalClock(
    remainingMillis,
    destinationCountry,
    locale
  );
  const isOverLimit = !hud.arrived && hud.speedKmh > activeSpeedLimit;
  const rawDisplay = hud.arrived
    ? activeRoute.summary
    : bannerStep?.instruction || activeRoute.summary;
  const cleanInstruction =
    makeSuccinctInstruction(rawDisplay, locale) || stripHtml(rawDisplay);

  const handleQuickReportTap = async (category: AlertCategory) => {
    const reportPos = displayPosRef.current ?? path[0];
    if (!reportPos || reportingCat) return;
    setReportingCat(category);
    try {
      const created = await onQuickReport({
        category,
        road: cleanInstruction.slice(0, 80),
        description:
          locale === 'pt'
            ? 'Reportado em condução na ViaIbérica.'
            : 'Reportado en ruta en ViaIbérica.',
        location: reportPos,
      });
      if (created?.id) {
        selfReportedExpiryRef.current.set(created.id, Date.now() + 2500);
        spokenAlertIdsRef.current.add(created.id);
      }
      setQuickReportOpen(false);
    } finally {
      setReportingCat(null);
    }
  };

  return (
    <>
      {/* AutoLauncher Cockpit Top Maneuver Deck + Stacked Mobile Left Driving Rail */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[540px] z-30 space-y-2">
        <div className="pointer-events-auto rounded-2xl bg-[#0A0E17]/95 text-white border border-white/[0.14] shadow-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 backdrop-blur-xl">
          <div className="flex items-start gap-3 sm:gap-3.5">
            <div className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-[#111827] border border-sky-500/45 text-white shadow-inner">
              {hud.arrived ? (
                <Flag className="h-7 w-7 sm:h-8 sm:w-8 text-emerald-400" />
              ) : (
                <ManeuverDiagram
                  maneuver={bannerStep?.maneuver ?? 'STRAIGHT'}
                  instruction={cleanInstruction}
                  className="h-10 w-10 sm:h-11 sm:w-11"
                />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              {hud.arrived ? (
                <div className="font-display text-xl sm:text-2xl font-extrabold text-emerald-400 leading-tight">
                  {locale === 'pt'
                    ? 'Chegou ao destino'
                    : 'Has llegado a su destino'}
                </div>
              ) : (
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-400 tabular-nums leading-none">
                    {formatDistance(Math.round(hud.distToNextManeuverMeters))}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-300 tabular-nums">
                    <span className="font-mono">{formatDistance(remainingMeters)}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="font-mono">{formatDuration(remainingMillis, locale)}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="font-mono text-sky-300 font-bold">{etaClock}</span>
                  </div>
                </div>
              )}

              <div className="font-display text-sm sm:text-[15px] font-bold leading-snug text-white break-words">
                {cleanInstruction}
              </div>
            </div>
          </div>
        </div>

        {/* Slim Approaching Alert Strip */}
        {hud.nearbyAlert && !hud.arrived && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl bg-amber-950/95 border border-amber-400/50 px-3.5 py-2 text-xs text-amber-100 shadow-xl backdrop-blur-xl">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="truncate font-semibold tabular-nums">
                {ALERT_CATEGORIES[hud.nearbyAlert.alert.category].shortLabel[locale]}{' '}
                a {formatDistance(hud.nearbyAlert.dist)} ·{' '}
                {hud.nearbyAlert.alert.road}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const alertId = hud.nearbyAlert?.alert.id;
                  if (!alertId) return;
                  acknowledgedAlertIdsRef.current.add(alertId);
                  spokenAlertIdsRef.current.add(alertId);
                  setHud((prev) =>
                    prev.nearbyAlert?.alert.id === alertId
                      ? { ...prev, nearbyAlert: null }
                      : prev
                  );
                  onConfirmAlert(alertId);
                }}
                title={copy.stillThere}
                aria-label={copy.stillThere}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 transition-colors cursor-pointer"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const alertId = hud.nearbyAlert?.alert.id;
                  if (!alertId) return;
                  acknowledgedAlertIdsRef.current.add(alertId);
                  spokenAlertIdsRef.current.add(alertId);
                  setHud((prev) =>
                    prev.nearbyAlert?.alert.id === alertId
                      ? { ...prev, nearbyAlert: null }
                      : prev
                  );
                  onDismissAlert(alertId);
                }}
                title={copy.gone}
                aria-label={copy.gone}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 transition-colors cursor-pointer"
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Mobile Left Driving Control Rail (Camadas, 3D, Centrar, Voz) stacked cleanly below Top HUD */}
        <div
          aria-label="Controlos de Condução Móvel"
          className="pointer-events-auto flex lg:hidden flex-col gap-1.5 w-fit pt-0.5"
        >
          <button
            type="button"
            onClick={onToggleTraffic}
            aria-pressed={trafficEnabled}
            title={locale === 'pt' ? 'Camadas' : 'Capas'}
            aria-label={locale === 'pt' ? 'Camadas' : 'Capas'}
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-xl backdrop-blur-xl transition-colors cursor-pointer ${
              trafficEnabled
                ? 'border-sky-500 bg-[#101828]'
                : 'border-white/[0.14] bg-[#0A0E17]/92'
            }`}
          >
            <LayersColorIcon className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={onToggle3D}
            aria-pressed={is3D}
            title={is3D ? '3D' : '2D'}
            aria-label={is3D ? '3D' : '2D'}
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-xl backdrop-blur-xl transition-colors cursor-pointer ${
              is3D
                ? 'border-sky-500 bg-[#101828]'
                : 'border-white/[0.14] bg-[#0A0E17]/92'
            }`}
          >
            {is3D ? <Map3DIcon className="h-6 w-6" /> : <Map2DIcon className="h-6 w-6" />}
          </button>

          <button
            type="button"
            onClick={() => {
              followCameraRef.current = true;
              if (displayPosRef.current) {
                applyFrameRef.current?.(displayPosRef.current, displayHeadingRef.current);
              }
            }}
            title={locale === 'pt' ? 'Centrar' : 'Centrar'}
            aria-label={locale === 'pt' ? 'Centrar' : 'Centrar'}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
          >
            <TargetCenterIcon className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            aria-pressed={voiceEnabled}
            title={voiceEnabled ? copy.voiceOn : copy.voiceOff}
            aria-label={locale === 'pt' ? 'Voz' : 'Voz'}
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-xl backdrop-blur-xl transition-colors cursor-pointer ${
              voiceEnabled
                ? 'border-sky-500 bg-[#101828]'
                : 'border-white/[0.14] bg-[#0A0E17]/92'
            }`}
          >
            <VoiceColorIcon enabled={voiceEnabled} className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* AutoLauncher Bottom Instrument Cluster Bar */}
      <div className="pointer-events-auto absolute bottom-3 left-3 right-3 sm:left-4 sm:right-4 z-30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* Speedometer & Road Limit Pod */}
          <div className="flex items-center gap-1.5 rounded-2xl bg-[#0A0E17]/94 border border-white/[0.14] p-1 shadow-2xl backdrop-blur-xl">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 border-3 sm:border-4 border-red-600 shadow-inner">
              <span className="font-mono text-xs sm:text-sm font-extrabold leading-none tabular-nums">
                {activeSpeedLimit}
              </span>
            </div>

            <div
              className={`flex h-10 sm:h-11 min-w-[54px] sm:min-w-[64px] shrink-0 flex-col items-center justify-center rounded-xl px-2 ${
                isOverLimit
                  ? 'bg-amber-600 text-white'
                  : 'bg-white/[0.06] text-white'
              }`}
            >
              <span className="font-display text-base sm:text-lg font-extrabold leading-none tabular-nums">
                {hud.arrived ? 0 : hud.speedKmh}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-wider opacity-75 leading-none mt-0.5">
                km/h
              </span>
            </div>
          </div>

          {navMode === 'gps' ? (
            <button
              type="button"
              onClick={() => {
                unlockNavigationAudio();
                followCameraRef.current = true;
                if (hud.arrived || simDistanceRef.current >= routeIndex.totalMeters) {
                  simDistanceRef.current = 0;
                  passedAtRef.current.clear();
                  minSeenDistRef.current.clear();
                  acknowledgedAlertIdsRef.current.clear();
                  spokenAlertIdsRef.current.clear();
                  spokenStepIndicesRef.current.clear();
                  spokenFinalApproachRef.current = false;
                  spokenArrivalRef.current = false;
                }
                setNavMode('sim');
              }}
              title={
                locale === 'pt'
                  ? 'Em modo GPS real (parado). Toca para simular o percurso.'
                  : 'En modo GPS real. Toca para simular la ruta.'
              }
              className="flex h-11 sm:h-12 items-center gap-1.5 rounded-2xl bg-[#0A0E17]/94 border border-white/[0.14] hover:border-sky-400/60 px-3 sm:px-3.5 text-xs font-bold text-white shadow-2xl backdrop-blur-xl whitespace-nowrap cursor-pointer"
            >
              <Play className="h-4 w-4 text-sky-400" />
              <span>Simular</span>
            </button>
          ) : (
            <div className="flex h-11 sm:h-12 items-center gap-1 rounded-2xl bg-[#0A0E17]/94 border border-white/[0.14] p-1 shadow-2xl backdrop-blur-xl">
              <button
                type="button"
                onClick={() =>
                  setSimSpeedMultiplier((s) => (s === 1 ? 3 : s === 3 ? 10 : 1))
                }
                className="flex h-9 sm:h-10 items-center justify-center rounded-xl bg-sky-500/20 px-2.5 font-mono text-xs font-bold text-sky-300 tabular-nums cursor-pointer"
              >
                {simSpeedMultiplier}x
              </button>
              <button
                type="button"
                onClick={() => {
                  followCameraRef.current = true;
                  setNavMode('gps');
                  gpsSpeedKmhRef.current = 0;
                }}
                className="flex h-9 sm:h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
              >
                <TargetCenterIcon className="h-4 w-4 shrink-0" />
                <span>GPS</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 relative">
          {quickReportOpen && (
            <div className="absolute bottom-14 right-0 w-64 rounded-2xl bg-[#0A0E17]/96 border border-white/[0.14] p-3 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-display text-xs font-bold text-white">
                  {locale === 'pt' ? 'Reportar aqui' : 'Reportar aquí'}
                </span>
                <button
                  type="button"
                  onClick={() => setQuickReportOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_CATEGORIES.map((catId) => {
                  const meta = ALERT_CATEGORIES[catId];
                  return (
                    <button
                      key={catId}
                      type="button"
                      disabled={reportingCat !== null}
                      onClick={() => void handleQuickReportTap(catId)}
                      className="flex min-h-[60px] flex-col items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] p-2 text-white transition-colors cursor-pointer"
                    >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg"
                        style={{ backgroundColor: meta.markerBg }}
                      >
                        <AlertCategoryIcon category={catId} className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[10px] font-semibold truncate max-w-full">
                        {meta.shortLabel[locale]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setQuickReportOpen((o) => !o)}
            aria-label={copy.reportAlert}
            className="flex h-11 sm:h-12 items-center gap-1.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-3 sm:px-4 shadow-2xl transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span className="hidden sm:inline font-display">Reportar</span>
          </button>

          <button
            type="button"
            onClick={onStopNavigation}
            aria-label={copy.stopNavigation}
            className="flex h-11 sm:h-12 items-center gap-1.5 rounded-2xl bg-rose-600 hover:bg-rose-500 px-3 sm:px-4 text-xs font-bold text-white shadow-2xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span className="hidden sm:inline font-display">{copy.stopNavigation}</span>
          </button>
        </div>
      </div>
    </>
  );
}
