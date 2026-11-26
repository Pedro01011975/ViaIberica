import { useEffect, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { AppLocale, LatLngPoint } from '../types/navigation';
import { IBERIAN_CENTER, UI_TEXT, isWithinIberia } from '../data/iberia';
import {
  CompassNorthIcon,
  LayersColorIcon,
  Map2DIcon,
  Map3DIcon,
  TargetCenterIcon,
  TrafficWarningIcon,
  ZoomInColorIcon,
  ZoomOutColorIcon,
} from './CockpitIcons';

interface MapControlsHudProps {
  trafficEnabled: boolean;
  onToggleTraffic: () => void;
  is3D: boolean;
  onToggle3D: () => void;
  isVectorMap: boolean;
  isNavigating: boolean;
  locale: AppLocale;
  onGpsLocation: (pos: LatLngPoint) => void;
  onOutsideIberiaNotice: () => void;
  onOpenReport?: () => void;
}

export function MapControlsHud({
  trafficEnabled,
  onToggleTraffic,
  is3D,
  onToggle3D,
  isVectorMap,
  isNavigating,
  locale,
  onGpsLocation,
  onOutsideIberiaNotice,
  onOpenReport,
}: MapControlsHudProps) {
  const map = useMap('viaiberica');
  const mapsLib = useMapsLibrary('maps');
  const [trafficLayer, setTrafficLayer] =
    useState<google.maps.TrafficLayer | null>(null);
  const copy = UI_TEXT[locale];

  // Instantiate TrafficLayer once mapsLib is ready
  useEffect(() => {
    if (!mapsLib) return;
    const layer = new mapsLib.TrafficLayer();
    setTrafficLayer(layer);
    return () => {
      layer.setMap(null);
    };
  }, [mapsLib]);

  // Attach/detach TrafficLayer based on toggle
  useEffect(() => {
    if (!trafficLayer || !map) return;
    trafficLayer.setMap(trafficEnabled ? map : null);
  }, [trafficLayer, map, trafficEnabled]);

  // Sync native 3D tilt when native Vector Map is active (CSS 3D handles Raster fallback in App.tsx)
  useEffect(() => {
    if (!map || isNavigating) return;
    if (is3D) {
      const z = map.getZoom() ?? 6;
      if (isVectorMap) {
        map.moveCamera({
          tilt: 48,
          zoom: Math.max(z, 15),
        });
      } else if (z < 11) {
        map.setZoom(12);
      }
    } else if (isVectorMap) {
      map.moveCamera({ tilt: 0, heading: 0 });
    }
  }, [map, is3D, isVectorMap, isNavigating]);

  if (isNavigating) {
    return null;
  }

  const handleRecenterIberia = () => {
    if (!map) return;
    map.moveCamera({
      center: IBERIAN_CENTER,
      zoom: 6,
      tilt: 0,
      heading: 0,
    });
  };

  const handleMyGps = () => {
    if (!map || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!isWithinIberia(pt.lat, pt.lng)) {
          onOutsideIberiaNotice();
          handleRecenterIberia();
          return;
        }
        onGpsLocation(pt);
        map.panTo(pt);
        map.setZoom(14);
      },
      () => {
        handleRecenterIberia();
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleZoom = (delta: number) => {
    if (!map) return;
    const current = map.getZoom() ?? 6;
    map.setZoom(Math.min(20, Math.max(5, current + delta)));
  };

  return (
    <div
      data-testid="landing-map-controls"
      className="pointer-events-auto absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex flex-col gap-1.5"
    >
      <button
        type="button"
        onClick={onToggleTraffic}
        title={copy.trafficLayer}
        aria-label={copy.trafficLayer}
        className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-xl backdrop-blur-xl transition-colors cursor-pointer ${
          trafficEnabled
            ? 'border-sky-500 bg-[#101828]'
            : 'border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B]'
        }`}
        aria-pressed={trafficEnabled}
      >
        <LayersColorIcon className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={onToggle3D}
        title={copy.view3D}
        aria-label={copy.view3D}
        className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-xl backdrop-blur-xl transition-colors cursor-pointer ${
          is3D
            ? 'border-sky-500 bg-[#101828]'
            : 'border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B]'
        }`}
        aria-pressed={is3D}
      >
        {is3D ? (
          <Map3DIcon className="h-6 w-6" />
        ) : (
          <Map2DIcon className="h-6 w-6" />
        )}
      </button>

      <button
        type="button"
        onClick={handleMyGps}
        title={copy.myGps}
        aria-label={copy.myGps}
        className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
      >
        <TargetCenterIcon className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={handleRecenterIberia}
        title={copy.recenter}
        aria-label={copy.recenter}
        className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
      >
        <CompassNorthIcon className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={() => handleZoom(1)}
        title={locale === 'pt' ? 'Aumentar zoom' : 'Acercar'}
        aria-label={locale === 'pt' ? 'Aumentar zoom' : 'Acercar'}
        className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
      >
        <ZoomInColorIcon className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={() => handleZoom(-1)}
        title={locale === 'pt' ? 'Diminuir zoom' : 'Alejar'}
        aria-label={locale === 'pt' ? 'Diminuir zoom' : 'Alejar'}
        className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
      >
        <ZoomOutColorIcon className="h-6 w-6" />
      </button>

      {onOpenReport && (
        <button
          type="button"
          onClick={onOpenReport}
          title={copy.reportAlert}
          aria-label={copy.reportAlert}
          className="flex lg:hidden h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.14] bg-[#0A0E17]/92 hover:bg-[#141C2B] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
        >
          <TrafficWarningIcon className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
