import { useState } from 'react';
import {
  Briefcase,
  Check,
  Home,
  Plane,
  Plus,
  Route as RouteIcon,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppLocale,
  FavoriteDestination,
  RouteModifiers,
  SelectedPlace,
  VoiceProfileId,
} from '../types/navigation';
import { VOICE_PROFILE_OPTIONS } from '../data/iberia';
import { PlaceSearchInput } from './PlaceSearchInput';
import {
  speakPortugueseOrSpanish,
  unlockNavigationAudio,
} from '../utils/voice';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  locale: AppLocale;
  favorites: FavoriteDestination[];
  onChangeFavorites: (next: FavoriteDestination[]) => void;
  onSelectFavoriteAsDestination: (fav: FavoriteDestination) => void;
  modifiers: RouteModifiers;
  onModifiersChange: (next: RouteModifiers) => void;
  voiceProfile: VoiceProfileId;
  onVoiceProfileChange: (next: VoiceProfileId) => void;
}

function FavoriteIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon?: FavoriteDestination['icon'];
  className?: string;
}) {
  switch (icon) {
    case 'home':
      return <Home className={className} />;
    case 'work':
      return <Briefcase className={className} />;
    case 'plane':
      return <Plane className={className} />;
    default:
      return <Star className={className} />;
  }
}

export function SettingsModal({
  isOpen,
  onClose,
  locale,
  favorites,
  onChangeFavorites,
  onSelectFavoriteAsDestination,
  modifiers,
  onModifiersChange,
  voiceProfile,
  onVoiceProfileChange,
}: SettingsModalProps) {
  const [newPlace, setNewPlace] = useState<SelectedPlace | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [newIcon, setNewIcon] = useState<FavoriteDestination['icon']>('star');

  if (!isOpen) return null;

  const handleAddCustomFavorite = () => {
    if (!newPlace) return;
    const label = newLabel.trim() || newPlace.name.split(',')[0].trim();
    const created: FavoriteDestination = {
      id: `fav-${Date.now()}`,
      label: label.slice(0, 28),
      icon: newIcon,
      place: newPlace,
    };
    onChangeFavorites([...favorites, created]);
    setNewPlace(null);
    setNewLabel('');
  };

  const handleTestVoice = (id: VoiceProfileId) => {
    unlockNavigationAudio();
    const sample =
      id === 'es-es'
        ? 'A 300 metros, gire a la derecha.'
        : 'A 300 metros, vire à direita.';
    void speakPortugueseOrSpanish(sample, locale, id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={locale === 'pt' ? 'Definições' : 'Ajustes'}
        className="flex max-h-[90dvh] w-full sm:max-w-xl flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D121B] border border-slate-200 dark:border-white/[0.12] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] shrink-0">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {locale === 'pt' ? 'Definições do Cockpit' : 'Ajustes del Cockpit'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {locale === 'pt'
                ? 'Favoritos, preferência de autoestrada, portagens e voz'
                : 'Favoritos, preferencia de autopista, peajes y voz'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#172033] transition-colors cursor-pointer"
            aria-label={locale === 'pt' ? 'Fechar definições' : 'Cerrar ajustes'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto via-scroll p-5 pb-24 space-y-6">
          {/* 1. Route Preferences: Highway & Tolls */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <RouteIcon className="h-4 w-4 text-sky-500" />
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {locale === 'pt' ? 'Preferências de Rota' : 'Preferencias de Ruta'}
              </h3>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {locale === 'pt' ? 'Autoestrada' : 'Autopista'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onModifiersChange({ ...modifiers, avoidHighways: false })
                    }
                    className={`min-h-[44px] rounded-2xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      !modifiers.avoidHighways
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                    }`}
                  >
                    {locale === 'pt' ? 'Pela autoestrada' : 'Por autopista'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onModifiersChange({ ...modifiers, avoidHighways: true })
                    }
                    className={`min-h-[44px] rounded-2xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      modifiers.avoidHighways
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                    }`}
                  >
                    {locale === 'pt' ? 'Evitar autoestradas' : 'Evitar autopistas'}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {locale === 'pt' ? 'Portagens' : 'Peajes'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onModifiersChange({ ...modifiers, avoidTolls: false })
                    }
                    className={`min-h-[44px] rounded-2xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      !modifiers.avoidTolls
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                    }`}
                  >
                    {locale === 'pt'
                      ? 'Com Portagens'
                      : 'Con Peajes'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onModifiersChange({ ...modifiers, avoidTolls: true })
                    }
                    className={`min-h-[44px] rounded-2xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      modifiers.avoidTolls
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A2334]'
                    }`}
                  >
                    {locale === 'pt' ? 'Sem portagens' : 'Sin peajes'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Navigation Voices */}
          <section className="space-y-3 border-t border-slate-200 dark:border-white/[0.08] pt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-sky-500" />
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {locale === 'pt' ? 'Vozes de Navegação' : 'Voces de Navegación'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => handleTestVoice(voiceProfile)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{locale === 'pt' ? 'Testar voz' : 'Probar voz'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {VOICE_PROFILE_OPTIONS.map((opt) => {
                const selected = voiceProfile === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onVoiceProfileChange(opt.id);
                      handleTestVoice(opt.id);
                    }}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-sky-500 bg-sky-500/12 dark:bg-sky-500/18'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] hover:bg-slate-100 dark:hover:bg-[#182132]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {opt.label[locale]}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {opt.description[locale]}
                      </div>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-sky-500 bg-sky-500 text-white'
                          : 'border-slate-300 dark:border-white/20'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Favorite Destinations */}
          <section className="space-y-3 border-t border-slate-200 dark:border-white/[0.08] pt-5">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {locale === 'pt'
                  ? `Destinos Favoritos (${favorites.length})`
                  : `Destinos Favoritos (${favorites.length})`}
              </h3>
            </div>

            {/* Active Favorites List */}
            {favorites.length > 0 && (
              <div className="space-y-2">
                {favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectFavoriteAsDestination(fav);
                        onClose();
                      }}
                      className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <FavoriteIcon icon={fav.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-slate-900 dark:text-white group-hover:text-sky-500 transition-colors truncate">
                          {fav.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {fav.place.name}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onChangeFavorites(
                          favorites.filter((item) => item.id !== fav.id)
                        )
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/15 hover:text-rose-500 transition-colors cursor-pointer"
                      aria-label={locale === 'pt' ? 'Remover favorito' : 'Quitar favorito'}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Custom Favorite Place */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#101622] p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-800 dark:text-white">
                {locale === 'pt'
                  ? 'Adicionar destino favorito personalizado'
                  : 'Añadir destino favorito personalizado'}
              </div>

              <PlaceSearchInput
                label={locale === 'pt' ? 'Morada ou local' : 'Dirección o lugar'}
                placeholder={
                  locale === 'pt'
                    ? 'Pesquisar cidade, rua ou ponto em PT/ES...'
                    : 'Buscar ciudad, calle o punto en PT/ES...'
                }
                value={newPlace}
                onChange={setNewPlace}
                locale={locale}
                accentTone="destination"
              />

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={
                    locale === 'pt'
                      ? 'Nome curto (ex: Casa, Trabalho)'
                      : 'Nombre corto (ej: Casa, Trabajo)'
                  }
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131A27] px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />

                <div className="flex items-center gap-1 shrink-0">
                  {(['home', 'work', 'plane', 'star'] as const).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setNewIcon(ic)}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                        newIcon === ic
                          ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                          : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131A27] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FavoriteIcon icon={ic} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!newPlace}
                onClick={handleAddCustomFavorite}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 px-4 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {locale === 'pt' ? 'Guardar Favorito' : 'Guardar Favorito'}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
