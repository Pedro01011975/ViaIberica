import { useCallback } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Camera,
  CarFront,
  Construction,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  TrafficCone,
} from 'lucide-react';
import type { AlertCategory, AppLocale, RoadAlert } from '../types/navigation';
import { ALERT_CATEGORIES, UI_TEXT, formatRelativeTime } from '../data/iberia';

interface AlertMarkersProps {
  alerts: RoadAlert[];
  selectedAlertId: string | null;
  onSelectAlert: (id: string | null) => void;
  onConfirmAlert: (id: string) => void;
  onDismissAlert: (id: string) => void;
  locale: AppLocale;
}

export function AlertCategoryIcon({
  category,
  className = 'h-4 w-4',
}: {
  category: AlertCategory;
  className?: string;
}) {
  switch (category) {
    case 'radar':
      return <Camera className={className} />;
    case 'traffic':
      return <CarFront className={className} />;
    case 'accident':
      return <AlertTriangle className={className} />;
    case 'police':
      return <ShieldAlert className={className} />;
    case 'construction':
      return <Construction className={className} />;
    case 'hazard':
      return <TrafficCone className={className} />;
    case 'toll':
      return <Ticket className={className} />;
  }
}

function SingleAlertMarker({
  alert,
  isSelected,
  onSelect,
  onConfirm,
  onDismiss,
  locale,
}: {
  alert: RoadAlert;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  onConfirm: (id: string) => void;
  onDismiss: (id: string) => void;
  locale: AppLocale;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = ALERT_CATEGORIES[alert.category];
  const copy = UI_TEXT[locale];

  const handleClick = useCallback(() => {
    onSelect(isSelected ? null : alert.id);
  }, [alert.id, isSelected, onSelect]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={alert.location}
        onClick={handleClick}
        title={`${meta.label[locale]} · ${alert.road}`}
        zIndex={isSelected ? 42 : 22}
      >
        <div className="relative flex flex-col items-center cursor-pointer group">
          <div
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl border-2 text-white shadow-lg transition-transform ${
              isSelected
                ? 'scale-120 ring-3 ring-white/90'
                : 'group-hover:scale-110'
            }`}
            style={{
              backgroundColor: meta.markerBg,
              borderColor: meta.markerBorder,
            }}
          >
            <AlertCategoryIcon category={alert.category} className="h-4 w-4" />

            {alert.speedLimitKmh && alert.category === 'radar' && (
              <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-slate-900 border-2 border-red-600 px-0.5 shadow-sm tabular-nums">
                {alert.speedLimitKmh}
              </span>
            )}
          </div>
          <div
            className="h-2 w-2 -mt-1 rotate-45 border-r-2 border-b-2"
            style={{
              backgroundColor: meta.markerBg,
              borderColor: meta.markerBorder,
            }}
          />
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={300}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 text-slate-900 font-sans">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {meta.label[locale]} · {alert.country}
                {alert.speedLimitKmh ? ` · ${alert.speedLimitKmh} km/h` : ''}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {formatRelativeTime(alert.createdAt, locale)}
              </span>
            </div>

            <div className="text-sm font-bold text-slate-900 leading-snug mb-1">
              {alert.road}
            </div>

            {alert.description && (
              <p className="text-xs text-slate-600 leading-relaxed mb-2.5">
                {alert.description}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
              <span className="text-slate-500 tabular-nums">
                {alert.confirmations}{' '}
                {locale === 'pt' ? 'confirmações' : 'confirmaciones'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onConfirm(alert.id);
                    onSelect(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span>{copy.stillThere}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismiss(alert.id);
                    onSelect(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  <span>{copy.gone}</span>
                </button>
              </div>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function AlertMarkers({
  alerts,
  selectedAlertId,
  onSelectAlert,
  onConfirmAlert,
  onDismissAlert,
  locale,
}: AlertMarkersProps) {
  return (
    <>
      {alerts.map((alert) => (
        <SingleAlertMarker
          key={alert.id}
          alert={alert}
          isSelected={selectedAlertId === alert.id}
          onSelect={onSelectAlert}
          onConfirm={onConfirmAlert}
          onDismiss={onDismissAlert}
          locale={locale}
        />
      ))}
    </>
  );
}
