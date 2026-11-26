import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, X } from 'lucide-react';
import { MicColorIcon, SearchColorIcon, TargetCenterIcon } from './CockpitIcons';
import type { AppLocale, SelectedPlace } from '../types/navigation';
import { inferIberiaCountry, isWithinIberia } from '../data/iberia';
import {
  extractCountryCode,
  resolveTextToIberianPlace,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';
import { checkAndDispatchQuotaError } from '../utils/quota';

interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface PlaceSearchInputProps {
  label: string;
  placeholder: string;
  value: SelectedPlace | null;
  onChange: (place: SelectedPlace | null) => void;
  onRawTextChange?: (text: string) => void;
  locale: AppLocale;
  accentTone: 'origin' | 'destination';
  showGpsButton?: boolean;
  onUseGps?: () => void;
  gpsLoading?: boolean;
  showVoiceButton?: boolean;
  dropdownPlacement?: 'bottom' | 'top';
}

export function PlaceSearchInput({
  label,
  placeholder,
  value,
  onChange,
  onRawTextChange,
  locale,
  accentTone,
  showGpsButton = false,
  onUseGps,
  gpsLoading = false,
  showVoiceButton = false,
  dropdownPlacement = 'bottom',
}: PlaceSearchInputProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(value?.name ?? '');
  const [isFocused, setIsFocused] = useState(false);
  const [resolvingText, setResolvingText] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const prevValueRef = useRef<SelectedPlace | null>(value);

  const trimmedQuery = query.trim();
  const isModified = trimmedQuery !== (value?.name ?? '').trim();
  const shouldSearch = isFocused && isModified;
  const {
    suggestions,
    fallbackResults,
    isLoading,
    error: autocompleteError,
    resetSession,
  } = useAutocompleteSuggestions(query, locale, shouldSearch);

  useEffect(() => {
    setQuery(value ? value.name : '');
    onRawTextChange?.(value ? value.name : '');
    setSelectionError(null);
    if (prevValueRef.current && !value) {
      resetSession();
    }
    prevValueRef.current = value;
  }, [value, onRawTextChange, resetSession]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      recognitionRef.current?.abort();
    };
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;

      try {
        setResolvingText(true);
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'addressComponents',
          ],
        });

        const loc = place.location;
        if (!loc) {
          resetSession();
          return;
        }

        const lat = loc.lat();
        const lng = loc.lng();

        if (!isWithinIberia(lat, lng)) {
          setSelectionError(
            locale === 'pt'
              ? 'Disponível apenas em Portugal e Espanha.'
              : 'Disponible solo en Portugal y España.'
          );
          resetSession();
          return;
        }

        const selected: SelectedPlace = {
          id: place.id,
          name:
            place.displayName ||
            suggestion.placePrediction.mainText?.text ||
            suggestion.placePrediction.text.text,
          address:
            place.formattedAddress || suggestion.placePrediction.text.text,
          location: { lat, lng },
          country:
            extractCountryCode(place.addressComponents) ??
            inferIberiaCountry(lat, lng),
        };

        setSelectionError(null);
        setQuery(selected.name);
        onRawTextChange?.(selected.name);
        setIsFocused(false);
        onChange(selected);
        resetSession();
      } catch (err) {
        checkAndDispatchQuotaError(err);
        setSelectionError(
          locale === 'pt'
            ? 'Não foi possível carregar este local.'
            : 'No se pudo cargar este lugar.'
        );
      } finally {
        setResolvingText(false);
      }
    },
    [placesLib, locale, onChange, onRawTextChange, resetSession]
  );

  const handleResolveFreeText = useCallback(async () => {
    if (trimmedQuery.length < 2) return;
    if (value && trimmedQuery === value.name.trim()) return;

    setResolvingText(true);
    setSelectionError(null);
    try {
      const resolved = await resolveTextToIberianPlace(
        placesLib,
        trimmedQuery,
        locale
      );
      if (!resolved) {
        setSelectionError(
          locale === 'pt'
            ? 'Local não encontrado em Portugal ou Espanha.'
            : 'Lugar no encontrado en Portugal o España.'
        );
        return;
      }
      setQuery(resolved.name);
      onRawTextChange?.(resolved.name);
      setIsFocused(false);
      onChange(resolved);
      resetSession();
    } catch {
      setSelectionError(
        locale === 'pt'
          ? 'Erro ao resolver morada. Escolhe uma sugestão.'
          : 'Error al resolver dirección. Elige una sugerencia.'
      );
    } finally {
      setResolvingText(false);
    }
  }, [
    placesLib,
    trimmedQuery,
    value,
    locale,
    onChange,
    onRawTextChange,
    resetSession,
  ]);

  const handleSelectFallbackPlace = useCallback(
    (place: SelectedPlace) => {
      setSelectionError(null);
      setQuery(place.name);
      onRawTextChange?.(place.name);
      setIsFocused(false);
      onChange(place);
      resetSession();
    },
    [onChange, onRawTextChange, resetSession]
  );

  const handleVoiceSearch = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setSelectionError(
        locale === 'pt'
          ? 'Introdução por voz indisponível neste navegador.'
          : 'Entrada por voz no disponible en este navegador.'
      );
      inputRef.current?.focus();
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognitionRef.current = recognition;
      recognition.lang = locale === 'pt' ? 'pt-PT' : 'es-ES';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
        setSelectionError(null);
      };

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        setIsListening(false);
        if (!transcript) return;

        setQuery(transcript);
        onRawTextChange?.(transcript);
        setSelectionError(null);

        void (async () => {
          setResolvingText(true);
          try {
            const resolved = await resolveTextToIberianPlace(
              placesLib,
              transcript,
              locale
            );
            if (resolved) {
              setQuery(resolved.name);
              onRawTextChange?.(resolved.name);
              setIsFocused(false);
              onChange(resolved);
              resetSession();
            } else {
              setIsFocused(true);
              inputRef.current?.focus();
            }
          } catch {
            setIsFocused(true);
          } finally {
            setResolvingText(false);
          }
        })();
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSelectionError(
            locale === 'pt'
              ? 'Permissão de microfone recusada.'
              : 'Permiso de micrófono denegado.'
          );
        } else if (event.error === 'no-speech') {
          setSelectionError(
            locale === 'pt'
              ? 'Nenhuma voz detetada. Tenta novamente.'
              : 'No se detectó voz. Inténtalo de nuevo.'
          );
        } else if (event.error !== 'aborted') {
          setSelectionError(
            locale === 'pt'
              ? 'Não foi possível reconhecer a voz.'
              : 'No se pudo reconocer la voz.'
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setSelectionError(
        locale === 'pt'
          ? 'Não foi possível ativar o microfone.'
          : 'No se pudo activar el micrófono.'
      );
    }
  }, [
    isListening,
    locale,
    onChange,
    onRawTextChange,
    placesLib,
    resetSession,
  ]);

  const showDropdown =
    isFocused &&
    isModified &&
    trimmedQuery.length >= 2 &&
    (suggestions.length > 0 ||
      fallbackResults.length > 0 ||
      isLoading ||
      Boolean(autocompleteError));

  return (
    <div ref={containerRef} className="relative">
      <div className="flex min-h-[56px] items-center gap-2.5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#131A27] px-3 py-2 focus-within:border-sky-500 dark:focus-within:border-sky-400 transition-colors">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-display text-xs font-bold ${
            accentTone === 'origin'
              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
          }`}
          aria-hidden="true"
        >
          {accentTone === 'origin' ? 'A' : 'B'}
        </span>

        <div className="min-w-0 flex-1">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-none mb-1">
            {label}
          </label>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              // Give click handlers on dropdown items time to fire first
              window.setTimeout(() => {
                if (
                  containerRef.current &&
                  !containerRef.current.contains(document.activeElement)
                ) {
                  setIsFocused(false);
                }
              }, 160);
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setQuery(nextVal);
              onRawTextChange?.(nextVal);
              setSelectionError(null);
              if (value && nextVal.trim() !== value.name.trim()) {
                onChange(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (suggestions.length > 0) {
                  void handleSelectSuggestion(suggestions[0]);
                } else if (fallbackResults.length > 0) {
                  handleSelectFallbackPlace(fallbackResults[0]);
                } else {
                  void handleResolveFreeText();
                }
              }
            }}
            placeholder={
              isListening
                ? locale === 'pt'
                  ? 'A ouvir destino...'
                  : 'Escuchando destino...'
                : placeholder
            }
            className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none truncate"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(isLoading || resolvingText) && (
            <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
          )}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                onRawTextChange?.('');
                setSelectionError(null);
                onChange(null);
                resetSession();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
              aria-label={locale === 'pt' ? 'Limpar' : 'Limpiar'}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {showGpsButton && onUseGps && (
            <button
              type="button"
              onClick={onUseGps}
              disabled={gpsLoading}
              title={
                locale === 'pt'
                  ? 'Usar localização atual'
                  : 'Usar ubicación actual'
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101622] hover:bg-[#192338] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {gpsLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              ) : (
                <TargetCenterIcon className="h-5 w-5" />
              )}
            </button>
          )}
          {showVoiceButton && (
            <button
              type="button"
              onClick={handleVoiceSearch}
              title={
                locale === 'pt'
                  ? 'Introduzir destino por voz'
                  : 'Introducir destino por voz'
              }
              aria-label={
                locale === 'pt'
                  ? 'Introduzir destino por voz'
                  : 'Introducir destino por voz'
              }
              aria-pressed={isListening}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                isListening
                  ? 'bg-rose-500/20 ring-2 ring-rose-500 animate-pulse'
                  : 'bg-[#101622] hover:bg-[#192338]'
              }`}
            >
              <MicColorIcon listening={isListening} className="h-5 w-5" />
            </button>
          )}
          {!showGpsButton && !showVoiceButton && !query && (
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#101622]">
              <SearchColorIcon className="h-4.5 w-4.5" />
            </span>
          )}
        </div>
      </div>

      {selectionError && (
        <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
          {selectionError}
        </p>
      )}

      {showDropdown && (
        <ul
          role="listbox"
          className={`absolute left-0 right-0 z-50 max-h-60 overflow-y-auto via-scroll rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0E131D] shadow-2xl divide-y divide-slate-100 dark:divide-white/[0.06] ${
            dropdownPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {isLoading && suggestions.length === 0 && (
            <li className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />
              <span>
                {locale === 'pt'
                  ? 'A pesquisar em Portugal e Espanha...'
                  : 'Buscando en Portugal y España...'}
              </span>
            </li>
          )}

          {autocompleteError && (
            <li className="px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
              {autocompleteError}
            </li>
          )}

          {suggestions.map((suggestion, idx) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const mainText = pred.mainText?.text ?? pred.text.text;
            const secondaryText = pred.secondaryText?.text ?? '';
            return (
              <li key={pred.placeId || idx}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => {
                    void handleSelectSuggestion(suggestion);
                  }}
                  className="flex min-h-[48px] w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {mainText}
                    </div>
                    {secondaryText && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {secondaryText}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}

          {suggestions.length === 0 &&
            fallbackResults.map((fbPlace, idx) => (
              <li key={fbPlace.id || `fb-${idx}`}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => handleSelectFallbackPlace(fbPlace)}
                  className="flex min-h-[48px] w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {fbPlace.name}
                    </div>
                    {fbPlace.address && fbPlace.address !== fbPlace.name && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {fbPlace.address}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
