import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure VITE_GOOGLE_MAPS_API_KEY is available if provided as GOOGLE_MAPS_API_KEY
if (!process.env.VITE_GOOGLE_MAPS_API_KEY && process.env.GOOGLE_MAPS_API_KEY) {
  process.env.VITE_GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
}

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface CachedTtsAudio {
  audioBase64: string;
  mimeType: string;
}

const ttsCache = new Map<string, CachedTtsAudio>();
let ttsQuotaBlockedUntil = 0;

function splitTtsChunks(text: string, maxLen = 175): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.slice(0, maxLen);
    } else if (current.length + 1 + word.length <= maxLen) {
      current += ` ${word}`;
    } else {
      chunks.push(current);
      current = word.slice(0, maxLen);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function synthesizeStandardIberianTts(
  text: string,
  locale: 'pt' | 'es',
  voiceProfile?: string
): Promise<CachedTtsAudio | null> {
  const tl =
    voiceProfile === 'es-es'
      ? 'es-ES'
      : voiceProfile === 'pt-br'
        ? 'pt-BR'
        : locale === 'es'
          ? 'es-ES'
          : 'pt-PT';
  const chunks = splitTtsChunks(text);
  if (chunks.length === 0) return null;

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
      chunk
    )}&tl=${tl}&client=gtx`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: controller.signal,
      });
      if (!resp.ok) return null;
      const ab = await resp.arrayBuffer();
      if (ab.byteLength < 128) return null;
      buffers.push(Buffer.from(ab));
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    audioBase64: Buffer.concat(buffers).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

type CountryCode = 'PT' | 'ES';
type AlertCategory =
  | 'radar'
  | 'traffic'
  | 'accident'
  | 'police'
  | 'construction'
  | 'hazard'
  | 'toll';

interface RoadAlertRecord {
  id: string;
  category: AlertCategory;
  country: CountryCode;
  road: string;
  description: string;
  location: { lat: number; lng: number };
  confirmations: number;
  dismissals: number;
  createdAt: string;
  reporterName: string;
  speedLimitKmh?: number;
}

const VALID_CATEGORIES: ReadonlySet<string> = new Set([
  'radar',
  'traffic',
  'accident',
  'police',
  'construction',
  'hazard',
  'toll',
]);

function isWithinIberia(lat: number, lng: number): boolean {
  const mainlandAndBalearics =
    lat >= 35.8 && lat <= 43.95 && lng >= -9.65 && lng <= 4.5;
  const madeira = lat >= 32.3 && lat <= 33.2 && lng >= -17.4 && lng <= -16.2;
  const azores = lat >= 36.8 && lat <= 39.8 && lng >= -31.5 && lng <= -24.9;
  const canaries = lat >= 27.6 && lat <= 29.5 && lng >= -18.3 && lng <= -13.3;
  return mainlandAndBalearics || madeira || azores || canaries;
}

function inferIberiaCountry(lat: number, lng: number): CountryCode {
  if (lng < -15 && lat > 31) return 'PT';
  if (lat < 30 && lng < -13) return 'ES';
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

const now = Date.now();
const minutesAgo = (m: number) => new Date(now - m * 60000).toISOString();

const alertsStore: RoadAlertRecord[] = [
  {
    id: 'pt-a1-santarem',
    category: 'radar',
    country: 'PT',
    road: 'A1 · km 72 (Santarém)',
    description: 'Radar de velocidade média sentido Norte-Sul.',
    location: { lat: 39.2362, lng: -8.6871 },
    confirmations: 14,
    dismissals: 0,
    createdAt: minutesAgo(12),
    reporterName: 'Condutor_LX',
    speedLimitKmh: 120,
  },
  {
    id: 'pt-a1-coimbra',
    category: 'radar',
    country: 'PT',
    road: 'A1 · km 189 (Coimbra Sul)',
    description: 'Radar fixo SINCRO após saída de Condeixa.',
    location: { lat: 40.1538, lng: -8.4675 },
    confirmations: 18,
    dismissals: 0,
    createdAt: minutesAgo(19),
    reporterName: 'MondegoDrive',
    speedLimitKmh: 120,
  },
  {
    id: 'pt-25abril',
    category: 'traffic',
    country: 'PT',
    road: 'Ponte 25 de Abril · Almada → Lisboa',
    description: 'Trânsito lento nos acessos às portagens e tabuleiro.',
    location: { lat: 38.6897, lng: -9.1771 },
    confirmations: 23,
    dismissals: 1,
    createdAt: minutesAgo(7),
    reporterName: 'MargemSul99',
    speedLimitKmh: 70,
  },
  {
    id: 'pt-vci-porto',
    category: 'construction',
    country: 'PT',
    road: 'VCI / A20 · Nó de Francos (Porto)',
    description: 'Via direita condicionada por manutenção.',
    location: { lat: 41.1645, lng: -8.6412 },
    confirmations: 9,
    dismissals: 0,
    createdAt: minutesAgo(26),
    reporterName: 'InvictaDrive',
    speedLimitKmh: 80,
  },
  {
    id: 'pt-a3-valenca',
    category: 'radar',
    country: 'PT',
    road: 'A3 · km 108 (Valença / Tui)',
    description: 'Radar móvel antes da fronteira do Minho.',
    location: { lat: 42.0112, lng: -8.6345 },
    confirmations: 8,
    dismissals: 0,
    createdAt: minutesAgo(15),
    reporterName: 'MinhoExpress',
    speedLimitKmh: 100,
  },
  {
    id: 'pt-a22-algarve',
    category: 'police',
    country: 'PT',
    road: 'A22 · Loulé / Faro',
    description: 'Operação de fiscalização rodoviária na saída para Faro.',
    location: { lat: 37.0956, lng: -8.0215 },
    confirmations: 6,
    dismissals: 0,
    createdAt: minutesAgo(18),
    reporterName: 'AlgarveSul',
  },
  {
    id: 'es-m30-madrid',
    category: 'traffic',
    country: 'ES',
    road: 'M-30 · Nudo Sur (Madrid)',
    description: 'Retención moderada en incorporación hacia A-3.',
    location: { lat: 40.3914, lng: -3.6815 },
    confirmations: 19,
    dismissals: 1,
    createdAt: minutesAgo(5),
    reporterName: 'MadridRuta',
    speedLimitKmh: 70,
  },
  {
    id: 'es-a2-guadalajara',
    category: 'radar',
    country: 'ES',
    road: 'A-2 · km 58 (Guadalajara)',
    description: 'Radar fijo DGT controlado en pórtico dirección Zaragoza.',
    location: { lat: 40.6295, lng: -3.1618 },
    confirmations: 11,
    dismissals: 0,
    createdAt: minutesAgo(21),
    reporterName: 'CorredorA2',
    speedLimitKmh: 120,
  },
  {
    id: 'es-a2-zaragoza',
    category: 'police',
    country: 'ES',
    road: 'A-2 · km 312 (Zaragoza Oeste)',
    description: 'Control Guardia Civil de Tráfico en área de servicio.',
    location: { lat: 41.6488, lng: -0.9854 },
    confirmations: 7,
    dismissals: 0,
    createdAt: minutesAgo(29),
    reporterName: 'EbroRuta',
  },
  {
    id: 'es-ap7-bcn',
    category: 'accident',
    country: 'ES',
    road: 'AP-7 · Barberà del Vallès (Barcelona)',
    description: 'Alcance leve en carril izquierdo, precaución al adelantar.',
    location: { lat: 41.5152, lng: 2.1268 },
    confirmations: 16,
    dismissals: 2,
    createdAt: minutesAgo(9),
    reporterName: 'BcnExpress',
  },
  {
    id: 'es-a5-badajoz',
    category: 'hazard',
    country: 'ES',
    road: 'A-5 · Fronteira Caia / Badajoz',
    description: 'Objeto na berma direita próximo da área de serviço.',
    location: { lat: 38.8855, lng: -7.0195 },
    confirmations: 5,
    dismissals: 0,
    createdAt: minutesAgo(34),
    reporterName: 'IberiaCargo',
  },
  {
    id: 'es-a5-talavera',
    category: 'radar',
    country: 'ES',
    road: 'A-5 · km 118 (Talavera de la Reina)',
    description: 'Radar de tramo DGT sentido Madrid.',
    location: { lat: 39.9612, lng: -4.8295 },
    confirmations: 13,
    dismissals: 0,
    createdAt: minutesAgo(14),
    reporterName: 'Extremadura99',
    speedLimitKmh: 120,
  },
  {
    id: 'es-se30-sevilha',
    category: 'toll',
    country: 'ES',
    road: 'A-49 / SE-30 · Sevilla Oeste',
    description: 'Controlo de tráfego e faixa de acesso rápido aberta.',
    location: { lat: 37.3812, lng: -6.0188 },
    confirmations: 4,
    dismissals: 0,
    createdAt: minutesAgo(42),
    reporterName: 'SurViajero',
  },
];

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/tts', async (req, res) => {
    const rawText =
      typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 240) : '';
    const locale = req.body?.locale === 'es' ? 'es' : 'pt';
    const voiceProfile =
      typeof req.body?.voiceProfile === 'string'
        ? req.body.voiceProfile
        : 'pt-pt-clara';

    if (!rawText) {
      res.status(400).json({ error: 'Missing text' });
      return;
    }

    const cacheKey = `v2:${locale}:${voiceProfile}:${rawText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    let result: CachedTtsAudio | null = null;

    if (aiClient && Date.now() >= ttsQuotaBlockedUntil) {
      try {
        const geminiVoiceName =
          voiceProfile === 'pt-pt-grave'
            ? 'Charon'
            : voiceProfile === 'pt-pt-rapida'
              ? 'Puck'
              : voiceProfile === 'pt-br'
                ? 'Aoede'
                : 'Kore';
        const styleInstruction =
          voiceProfile === 'es-es' || (locale === 'es' && voiceProfile !== 'pt-br')
            ? 'Speak briskly and concisely in natural Castilian Spanish (Spain, es-ES accent) as a crisp car GPS navigation voice.'
            : voiceProfile === 'pt-br'
              ? 'Speak briskly and concisely in natural Brazilian Portuguese as a crisp car GPS navigation voice.'
              : 'Speak briskly and concisely in natural European Portuguese (Portugal, pt-PT accent) as a crisp car GPS navigation voice.';

        const response = await aiClient.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: rawText,
                  speechMetadata: {
                    style: styleInstruction,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: geminiVoiceName },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          result = { audioBase64: base64Audio, mimeType: 'audio/wav' };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          ttsQuotaBlockedUntil = Date.now() + 5 * 60 * 1000;
        }
      }
    }

    if (!result) {
      try {
        result = await synthesizeStandardIberianTts(rawText, locale, voiceProfile);
      } catch (err) {
        console.error('Fallback TTS error:', err);
      }
    }

    if (!result) {
      res.status(502).json({ error: 'TTS generation failed' });
      return;
    }

    if (ttsCache.size >= 120) {
      const firstKey = ttsCache.keys().next().value;
      if (firstKey) ttsCache.delete(firstKey);
    }
    ttsCache.set(cacheKey, result);

    res.json(result);
  });

  app.get('/api/alerts', (req, res) => {
    const country = req.query.country;
    const filtered = alertsStore
      .filter((item) => item.dismissals < 4)
      .filter((item) =>
        country === 'PT' || country === 'ES' ? item.country === country : true
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    res.json({ alerts: filtered });
  });

  app.post('/api/alerts', (req, res) => {
    const body = req.body ?? {};
    const category = typeof body.category === 'string' ? body.category : '';
    const lat = Number(body.location?.lat);
    const lng = Number(body.location?.lng);
    const road =
      typeof body.road === 'string' && body.road.trim().length > 0
        ? body.road.trim().slice(0, 120)
        : 'Via Ibérica';
    const description =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 240)
        : '';
    const reporterName =
      typeof body.reporterName === 'string' && body.reporterName.trim().length > 0
        ? body.reporterName.trim().slice(0, 40)
        : 'Condutor';

    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Invalid alert category' });
      return;
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinIberia(lat, lng)) {
      res.status(400).json({
        error: 'Location must be within Portugal or Spain.',
      });
      return;
    }

    const country: CountryCode =
      body.country === 'PT' || body.country === 'ES'
        ? body.country
        : inferIberiaCountry(lat, lng);

    const speedLimitKmh =
      Number.isFinite(Number(body.speedLimitKmh)) && Number(body.speedLimitKmh) >= 20
        ? Math.min(130, Math.round(Number(body.speedLimitKmh)))
        : undefined;

    const created: RoadAlertRecord = {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category: category as AlertCategory,
      country,
      road,
      description,
      location: { lat, lng },
      confirmations: 1,
      dismissals: 0,
      createdAt: new Date().toISOString(),
      reporterName,
      ...(speedLimitKmh ? { speedLimitKmh } : {}),
    };

    alertsStore.unshift(created);
    if (alertsStore.length > 150) {
      alertsStore.pop();
    }

    res.status(201).json({ alert: created });
  });

  app.post('/api/alerts/:id/confirm', (req, res) => {
    const alert = alertsStore.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    alert.confirmations += 1;
    res.json({ alert });
  });

  app.post('/api/alerts/:id/dismiss', (req, res) => {
    const idx = alertsStore.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    alertsStore[idx].dismissals += 1;
    const updated = alertsStore[idx];
    if (updated.dismissals >= 4 || updated.dismissals > updated.confirmations + 2) {
      alertsStore.splice(idx, 1);
      res.json({ removed: true, id: updated.id });
      return;
    }
    res.json({ removed: false, alert: updated });
  });

  const placeSearchCache = new Map<
    string,
    Array<{
      id: string;
      name: string;
      address: string;
      location: { lat: number; lng: number };
      country: CountryCode;
    }>
  >();

  app.get('/api/places-search', async (req, res) => {
    const rawQ = String(req.query.q ?? '').trim();
    const locale = req.query.locale === 'es' ? 'es' : 'pt';
    if (rawQ.length < 2) {
      res.json({ results: [] });
      return;
    }

    const cacheKey = `${locale}:${rawQ.toLowerCase()}`;
    const cached = placeSearchCache.get(cacheKey);
    if (cached) {
      res.json({ results: cached });
      return;
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=pt,es&limit=6&accept-language=${
        locale === 'es' ? 'es-ES,pt-PT' : 'pt-PT,es-ES'
      }&q=${encodeURIComponent(rawQ)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(url, {
          headers: {
            'User-Agent': 'ViaIberica-Navigation/1.0',
          },
          signal: controller.signal,
        });
        if (!resp.ok) {
          res.json({ results: [] });
          return;
        }
        const rows = (await resp.json()) as Array<{
          place_id?: number;
          lat?: string;
          lon?: string;
          name?: string;
          display_name?: string;
          address?: {
            country_code?: string;
            road?: string;
            house_number?: string;
            city?: string;
            town?: string;
            village?: string;
            municipality?: string;
          };
        }>;

        const results = rows
          .map((row) => {
            const lat = Number(row.lat);
            const lng = Number(row.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinIberia(lat, lng)) {
              return null;
            }
            const cc = row.address?.country_code?.toUpperCase();
            const country: CountryCode =
              cc === 'PT' || cc === 'ES' ? cc : inferIberiaCountry(lat, lng);
            const roadPart = [row.address?.road, row.address?.house_number]
              .filter(Boolean)
              .join(' ')
              .trim();
            const cityPart =
              row.address?.city ||
              row.address?.town ||
              row.address?.village ||
              row.address?.municipality ||
              '';
            const shortName =
              row.name?.trim() ||
              [roadPart, cityPart].filter(Boolean).join(', ') ||
              (row.display_name?.split(',')[0]?.trim() ?? rawQ);

            return {
              id: `osm-${row.place_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
              name: shortName,
              address: row.display_name || shortName,
              location: { lat, lng },
              country,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (placeSearchCache.size >= 150) {
          const firstKey = placeSearchCache.keys().next().value;
          if (firstKey) placeSearchCache.delete(firstKey);
        }
        placeSearchCache.set(cacheKey, results);
        res.json({ results });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.json({ results: [] });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ViaIbérica server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ViaIbérica server:', err);
  process.exit(1);
});
