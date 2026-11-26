import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { AppLocale, CountryCode, SelectedPlace } from '../types/navigation';
import {
  IBERIA_MAP_BOUNDS,
  inferIberiaCountry,
  isWithinIberia,
} from '../data/iberia';
import { checkAndDispatchQuotaError } from '../utils/quota';

export interface UseAutocompleteSuggestionsReturn {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  fallbackResults: SelectedPlace[];
  isLoading: boolean;
  error: string | null;
  resetSession: () => void;
}

const googleCache = new Map<string, google.maps.places.AutocompleteSuggestion[]>();
const fallbackCache = new Map<string, SelectedPlace[]>();
let autocompleteBackoffUntil = 0;

export function extractCountryCode(
  comps?: google.maps.places.AddressComponent[]
): CountryCode | undefined {
  if (!comps) return undefined;
  for (const c of comps) {
    if (c.types.includes('country')) {
      if (c.shortText === 'PT') return 'PT';
      if (c.shortText === 'ES') return 'ES';
    }
  }
  return undefined;
}

async function fetchBackendIberianPlaces(
  query: string,
  locale: AppLocale
): Promise<SelectedPlace[]> {
  const key = `${locale}:${query.trim().toLowerCase()}`;
  const cached = fallbackCache.get(key);
  if (cached) return cached;

  try {
    const res = await fetch(
      `/api/places-search?q=${encodeURIComponent(query.trim())}&locale=${locale}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: SelectedPlace[] };
    const results = (data.results ?? []).filter((r) =>
      isWithinIberia(r.location.lat, r.location.lng)
    );
    if (results.length > 0) {
      fallbackCache.set(key, results);
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Resolves free-form user text to a validated Iberian (PT/ES) SelectedPlace.
 * Tries AutocompleteSuggestion first, then Place.searchByText, then backend Iberian search.
 */
export async function resolveTextToIberianPlace(
  placesLib: google.maps.PlacesLibrary | null,
  rawText: string,
  locale: AppLocale
): Promise<SelectedPlace | null> {
  const trimmed = rawText.trim();
  if (trimmed.length < 2) return null;

  const lang = locale === 'pt' ? 'pt-PT' : 'es-ES';

  if (placesLib && Date.now() >= autocompleteBackoffUntil) {
    try {
      const autoRes =
        await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          includedRegionCodes: ['pt', 'es'],
          language: lang,
        });

      const firstPred = autoRes.suggestions?.find((s) => s.placePrediction)
        ?.placePrediction;

      if (firstPred) {
        const place = firstPred.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'addressComponents',
          ],
        });
        if (place.location) {
          const lat = place.location.lat();
          const lng = place.location.lng();
          if (isWithinIberia(lat, lng)) {
            return {
              id: place.id,
              name:
                place.displayName ||
                firstPred.mainText?.text ||
                firstPred.text.text,
              address: place.formattedAddress || firstPred.text.text,
              location: { lat, lng },
              country:
                extractCountryCode(place.addressComponents) ??
                inferIberiaCountry(lat, lng),
            };
          }
        }
      }
    } catch {
      autocompleteBackoffUntil = Date.now() + 20000;
    }

    // Fallback to Place.searchByText bounded to Iberia
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: trimmed,
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'addressComponents',
        ],
        language: lang,
        region: locale === 'pt' ? 'PT' : 'ES',
        locationRestriction: IBERIA_MAP_BOUNDS,
        maxResultCount: 3,
      });

      for (const place of places ?? []) {
        if (!place.location) continue;
        const lat = place.location.lat();
        const lng = place.location.lng();
        if (!isWithinIberia(lat, lng)) continue;
        return {
          id: place.id,
          name: place.displayName || trimmed,
          address: place.formattedAddress || trimmed,
          location: { lat, lng },
          country:
            extractCountryCode(place.addressComponents) ??
            inferIberiaCountry(lat, lng),
        };
      }
    } catch (err) {
      checkAndDispatchQuotaError(err);
    }
  }

  // Final resilient fallback via backend Iberian geocoder
  const backendResults = await fetchBackendIberianPlaces(trimmed, locale);
  return backendResults[0] ?? null;
}

export function useAutocompleteSuggestions(
  inputString: string,
  locale: AppLocale,
  enabled: boolean
): UseAutocompleteSuggestionsReturn {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [fallbackResults, setFallbackResults] = useState<SelectedPlace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
    setFallbackResults([]);
    setError(null);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setSuggestions([]);
      setFallbackResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    const trimmed = inputString.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setFallbackResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    const cacheKey = `${locale}:${trimmed.toLowerCase()}`;
    const cachedGoogle = googleCache.get(cacheKey);
    if (cachedGoogle && cachedGoogle.length > 0) {
      setSuggestions(cachedGoogle);
      setFallbackResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      if (placesLib && Date.now() >= autocompleteBackoffUntil) {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }

        try {
          const request: google.maps.places.AutocompleteRequest = {
            input: trimmed,
            sessionToken: sessionTokenRef.current ?? undefined,
            includedRegionCodes: ['pt', 'es'],
            language: locale === 'pt' ? 'pt-PT' : 'es-ES',
          };

          const res =
            await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
          if (cancelled) return;

          const nextSuggestions = res.suggestions ?? [];
          if (nextSuggestions.length > 0) {
            googleCache.set(cacheKey, nextSuggestions);
            setSuggestions(nextSuggestions);
            setFallbackResults([]);
            setIsLoading(false);
            setError(null);
            return;
          }
        } catch {
          autocompleteBackoffUntil = Date.now() + 20000;
          sessionTokenRef.current = null;
        }
      }

      // Resilient Iberian address search fallback (handles 429 rate-limits or empty responses seamlessly)
      const fb = await fetchBackendIberianPlaces(trimmed, locale);
      if (cancelled) return;
      setSuggestions([]);
      setFallbackResults(fb);
      setIsLoading(false);
      setError(null);
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, inputString, locale, enabled]);

  return { suggestions, fallbackResults, isLoading, error, resetSession };
}
