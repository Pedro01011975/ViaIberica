import { useState, type FormEvent } from 'react';
import { Crosshair, MapPin, X } from 'lucide-react';
import type { AlertCategory, AppLocale, LatLngPoint } from '../types/navigation';
import {
  ALERT_CATEGORIES,
  inferIberiaCountry,
  isWithinIberia,
} from '../data/iberia';
import { AlertCategoryIcon } from './AlertMarkers';

interface ReportAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  locale: AppLocale;
  pickedLocation: LatLngPoint | null;
  onRequestMapPick: () => void;
  onSubmit: (payload: {
    category: AlertCategory;
    road: string;
    description: string;
    location: LatLngPoint;
  }) => Promise<unknown>;
}

const CATEGORY_ORDER: AlertCategory[] = [
  'radar',
  'traffic',
  'accident',
  'police',
  'construction',
  'hazard',
  'toll',
];

export function ReportAlertModal({
  isOpen,
  onClose,
  locale,
  pickedLocation,
  onRequestMapPick,
  onSubmit,
}: ReportAlertModalProps) {
  const [category, setCategory] = useState<AlertCategory>('radar');
  const [road, setRoad] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const targetLocation = pickedLocation ?? { lat: 38.7223, lng: -9.1393 };
  const country = inferIberiaCountry(targetLocation.lat, targetLocation.lng);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isWithinIberia(targetLocation.lat, targetLocation.lng)) {
      setError(
        locale === 'pt'
          ? 'A localização tem de estar em Portugal ou Espanha.'
          : 'La ubicación debe estar en Portugal o España.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        category,
        road: road.trim() || (country === 'PT' ? 'Via em Portugal' : 'Vía en España'),
        description: description.trim(),
        location: targetLocation,
      });
      setRoad('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === 'pt'
            ? 'Erro ao enviar alerta.'
            : 'Error al enviar alerta.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D121B] border border-slate-200 dark:border-white/[0.12] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {locale === 'pt' ? 'Reportar Alerta Rodoviário' : 'Reportar Alerta Vial'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {locale === 'pt'
                ? 'Partilha ocorrências em tempo real com condutores em Portugal e Espanha'
                : 'Comparte incidencias en tiempo real con conductores en Portugal y España'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#172033] transition-colors cursor-pointer"
            aria-label={locale === 'pt' ? 'Fechar' : 'Cerrar'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {locale === 'pt' ? 'Tipo de alerta' : 'Tipo de alerta'}
            </span>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORY_ORDER.map((catId) => {
                const meta = ALERT_CATEGORIES[catId];
                const active = category === catId;
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => setCategory(catId)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition-colors min-h-[72px] cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                    }`}
                  >
                    <AlertCategoryIcon category={catId} className="h-5 w-5" />
                    <span className="text-[11px] font-semibold leading-tight">
                      {meta.shortLabel[locale]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <MapPin className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-white">
                  {country === 'PT' ? 'Portugal' : 'Espanha'}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {targetLocation.lat.toFixed(4)}, {targetLocation.lng.toFixed(4)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestMapPick}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#192233] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#202B40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>
                {locale === 'pt' ? 'Escolher no mapa' : 'Elegir en el mapa'}
              </span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {locale === 'pt' ? 'Estrada / Local' : 'Carretera / Lugar'}
            </label>
            <input
              type="text"
              value={road}
              onChange={(e) => setRoad(e.target.value)}
              placeholder={
                locale === 'pt'
                  ? 'Ex: A1 km 110 · Sentido Norte'
                  : 'Ej: A-6 km 24 · Sentido Madrid'
              }
              className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#131A27] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {locale === 'pt' ? 'Notas adicionais (opcional)' : 'Notas adicionales (opcional)'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                locale === 'pt'
                  ? 'Faixa condicionada, fila parada, radar móvel...'
                  : 'Carril cortado, retención, radar móvil...'
              }
              className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#131A27] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-sky-500 focus:outline-none resize-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-2xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172033] transition-colors cursor-pointer"
            >
              {locale === 'pt' ? 'Cancelar' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-2xl bg-sky-600 hover:bg-sky-500 px-5 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? locale === 'pt'
                  ? 'A enviar...'
                  : 'Enviando...'
                : locale === 'pt'
                  ? 'Publicar Alerta'
                  : 'Publicar Alerta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
