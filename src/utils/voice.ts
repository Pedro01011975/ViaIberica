import type { AppLocale, VoiceProfileId } from '../types/navigation';

let cachedVoices: SpeechSynthesisVoice[] = [];
let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let currentSpeakSeq = 0;
let pendingFallbackTimer: number | null = null;
let activeKeyResetTimer: number | null = null;
let activeSpeakKey: string | null = null;
let isAudioPlaying = false;
let serverTtsRetryAfter = 0;
let activeVoiceProfile: VoiceProfileId = 'pt-pt-clara';
const clientAudioCache = new Map<string, string>();

// Audio ducking state for background music while navigation voice speaks
const DUCK_VOLUME_FACTOR = 0.22;
let isDuckingActive = false;
let duckSafetyTimer: number | null = null;
const duckedMediaVolumes = new WeakMap<HTMLMediaElement, number>();
let previousAudioSessionType: string | null = null;

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: string;
  };
}

interface WindowWithAudioBridge extends Window {
  AutoLauncher?: {
    setAudioDucking?: (duck: boolean) => void;
  };
  Android?: {
    setMusicDucking?: (duck: boolean) => void;
  };
}

export function isAudioDuckingActive(): boolean {
  return isDuckingActive;
}

function beginVoiceDucking(): void {
  if (typeof window === 'undefined') return;
  if (duckSafetyTimer !== null) {
    window.clearTimeout(duckSafetyTimer);
    duckSafetyTimer = null;
  }

  try {
    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession) {
      if (!isDuckingActive) {
        previousAudioSessionType = nav.audioSession.type || 'ambient';
      }
      nav.audioSession.type = 'transient-duck';
    }
  } catch {
    // Browser does not support AudioSession type override
  }

  try {
    const mediaEls = document.querySelectorAll('audio, video');
    mediaEls.forEach((node) => {
      const el = node as HTMLMediaElement;
      if (el === sharedAudioEl) return;
      if (!duckedMediaVolumes.has(el)) {
        duckedMediaVolumes.set(el, el.volume);
      }
      const orig = duckedMediaVolumes.get(el) ?? el.volume;
      el.volume = Math.max(0.05, Math.min(orig, orig * DUCK_VOLUME_FACTOR));
    });
  } catch {
    // Ignore DOM media errors
  }

  try {
    const win = window as WindowWithAudioBridge;
    win.AutoLauncher?.setAudioDucking?.(true);
    win.Android?.setMusicDucking?.(true);
  } catch {
    // Ignore native bridge errors
  }

  if (!isDuckingActive) {
    isDuckingActive = true;
    window.dispatchEvent(
      new CustomEvent('viaiberica-voice-duck', {
        detail: { active: true, factor: DUCK_VOLUME_FACTOR },
      })
    );
  }

  duckSafetyTimer = window.setTimeout(() => {
    endVoiceDucking();
  }, 9000);
}

function endVoiceDucking(): void {
  if (typeof window === 'undefined') return;
  if (duckSafetyTimer !== null) {
    window.clearTimeout(duckSafetyTimer);
    duckSafetyTimer = null;
  }

  try {
    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && previousAudioSessionType !== null) {
      nav.audioSession.type = previousAudioSessionType;
      previousAudioSessionType = null;
    } else if (nav.audioSession && nav.audioSession.type === 'transient-duck') {
      nav.audioSession.type = 'ambient';
    }
  } catch {
    // Ignore AudioSession errors
  }

  try {
    const mediaEls = document.querySelectorAll('audio, video');
    mediaEls.forEach((node) => {
      const el = node as HTMLMediaElement;
      if (el === sharedAudioEl) return;
      const orig = duckedMediaVolumes.get(el);
      if (orig !== undefined) {
        el.volume = orig;
        duckedMediaVolumes.delete(el);
      }
    });
  } catch {
    // Ignore DOM media errors
  }

  try {
    const win = window as WindowWithAudioBridge;
    win.AutoLauncher?.setAudioDucking?.(false);
    win.Android?.setMusicDucking?.(false);
  } catch {
    // Ignore native bridge errors
  }

  if (isDuckingActive) {
    isDuckingActive = false;
    window.dispatchEvent(
      new CustomEvent('viaiberica-voice-duck', {
        detail: { active: false, factor: 1 },
      })
    );
  }
}

export function setVoiceProfile(profile: VoiceProfileId): void {
  activeVoiceProfile = profile;
}

export function getVoiceProfile(): VoiceProfileId {
  return activeVoiceProfile;
}

// Minimal valid 44-byte silent WAV to unlock HTMLAudioElement inside a user click gesture
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
    sharedAudioEl.addEventListener('ended', () => {
      if (!isAudioPlaying) return;
      isAudioPlaying = false;
      activeSpeakKey = null;
      endVoiceDucking();
    });
    sharedAudioEl.addEventListener('error', () => {
      if (!isAudioPlaying) return;
      isAudioPlaying = false;
      activeSpeakKey = null;
      endVoiceDucking();
    });
  }
  return sharedAudioEl;
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
}

/**
 * Call synchronously inside user click handlers ("Iniciar Navegação", "Voz", "Simular")
 * so the browser unlocks HTML5 audio playback in iframes and mobile Safari/Chrome.
 */
export function unlockNavigationAudio(): void {
  try {
    const audio = getSharedAudio();
    if (audio && audio.paused && !isAudioPlaying) {
      audio.src = SILENT_WAV_DATA_URI;
      audio.volume = 0.01;
      void audio.play().catch(() => {});
    }
  } catch {
    // Ignore
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume().catch(() => {});
      }
    }
  } catch {
    // Ignore
  }

  refreshVoices();
}

function playSubtleChime(): void {
  try {
    if (!sharedAudioCtx) return;
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // Ignore
  }
}

export function pickVoiceForLocale(
  locale: AppLocale,
  profile: VoiceProfileId = activeVoiceProfile
): SpeechSynthesisVoice | null {
  const voices = refreshVoices();
  if (voices.length === 0) return null;

  if (profile === 'pt-br') {
    const ptBr = voices.find((v) =>
      v.lang.toLowerCase().replace('_', '-').startsWith('pt-br')
    );
    if (ptBr) return ptBr;
  }

  if (profile === 'es-es' || locale === 'es') {
    const exactEsEs = voices.filter((v) => {
      const lang = v.lang.toLowerCase().replace('_', '-');
      return lang === 'es-es';
    });
    if (exactEsEs.length > 0) return exactEsEs[0];
    return voices.find((v) => v.lang.toLowerCase().startsWith('es')) ?? null;
  }

  const exactPtPt = voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    return lang === 'pt-pt';
  });
  if (exactPtPt.length > 0) {
    if (profile === 'pt-pt-grave') {
      return (
        exactPtPt.find((v) => /duarte|cristiano|male|man/i.test(v.name)) ??
        exactPtPt[0]
      );
    }
    return (
      exactPtPt.find((v) =>
        /google|microsoft|joana|raquel|inês|ines/i.test(v.name)
      ) ?? exactPtPt[0]
    );
  }

  const anyPt = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  if (anyPt.length > 0) {
    return anyPt.find((v) => /portugal|europe/i.test(v.name)) ?? anyPt[0];
  }
  return null;
}

export function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Condenses verbose Google Routes turn instructions into crisp, direct automotive prompts.
 */
export function makeSuccinctInstruction(
  rawText: string,
  locale: AppLocale = 'pt'
): string {
  let s = stripHtml(rawText);
  if (!s) return '';

  // Remove redundant duration/distance suffixes inside step descriptions
  s = s.replace(/\s+(?:durante|por)\s+\d+(?:[.,]\d+)?\s*(?:km|quil[oó]metros?|m|metros?)\b\.?/gi, '');

  // Condense roundabouts (PT / ES)
  s = s.replace(
    /^Na rotunda,\s*(?:saia|tome)\s+(?:na|a)\s+(\d+)[.ªº°]*\s*sa[íi]da(?:\s+(?:em dire[çc][ãa]o\s+a|para)\s+(?:a\s+|o\s+)?)?/i,
    (_m, exitNum: string) => `Rotunda, ${exitNum}.ª saída — `
  );
  s = s.replace(
    /^En la rotonda,\s*(?:toma|salga por)\s+la\s+(\d+)[.ªº°]*\s*salida(?:\s+(?:hacia|por)\s+)?/i,
    (_m, exitNum: string) => `Rotonda, ${exitNum}.ª salida — `
  );

  // Condense common verb phrases
  if (locale === 'pt') {
    s = s
      .replace(/^Mantenha-se\s+à\s+(esquerda|direita)\s+na\s+bifurca[çc][ãa]o(?:\s+e\s+siga)?(?:\s+para)?(?=\s+\S)/i, 'Mantenha-se à $1 —')
      .replace(/^Mantenha-se\s+à\s+(esquerda|direita)\s+na\s+bifurca[çc][ãa]o.*$/i, 'Mantenha-se à $1')
      .replace(/^Vire\s+ligeiramente\s+à\s+(esquerda|direita)/i, 'Ligeiramente à $1')
      .replace(/^Curva\s+acentuada\s+à\s+(esquerda|direita)/i, 'Vire à $1')
      .replace(/^Siga\s+(?:os\s+sinais\s+)?em\s+frente(?:\s+(?:na|no|pela|pelo))?(?=\s+\S)/i, 'Em frente —')
      .replace(/^Siga\s+(?:os\s+sinais\s+)?em\s+frente\s*$/i, 'Em frente')
      .replace(/\s+seguindo\s+(?:os\s+sinais|as\s+indica[çc][õo]es)\s+para\s+/gi, ' para ')
      .replace(/\s+em\s+dire[çc][ãa]o\s+a\s+/gi, ' → ');
  } else {
    s = s
      .replace(/^Mantente\s+a\s+la\s+(izquierda|derecha)\s+en\s+la\s+bifurcaci[óo]n(?:\s+y\s+sigue)?(?:\s+hacia)?(?=\s+\S)/i, 'Mantente a la $1 —')
      .replace(/^Mantente\s+a\s+la\s+(izquierda|derecha)\s+en\s+la\s+bifurcaci[óo]n.*$/i, 'Mantente a la $1')
      .replace(/^Gira\s+levemente\s+a\s+la\s+(izquierda|derecha)/i, 'Ligeramente a la $1')
      .replace(/^Giro\s+cerrado\s+a\s+la\s+(izquierda|derecha)/i, 'Gira a la $1')
      .replace(/^Sigue\s+(?:recto|todo\s+recto)(?:\s+(?:por|en))?(?=\s+\S)/i, 'Recto —')
      .replace(/^Sigue\s+(?:recto|todo\s+recto)\s*$/i, 'Recto')
      .replace(/\s+siguiendo\s+las\s+indicaciones\s+hacia\s+/gi, ' hacia ')
      .replace(/\s+en\s+direcci[óo]n\s+a\s+/gi, ' → ');
  }

  // Keep at most 2 slash-separated route destinations (e.g. "A1 / Porto / Braga" -> "A1 / Porto")
  const slashParts = s.split(/\s+\/\s+/);
  if (slashParts.length > 2) {
    s = `${slashParts[0]} / ${slashParts[1]}`;
  }

  s = s.replace(/\s*[—-]\s*$/, '').replace(/\s+/g, ' ').trim();

  if (s.length > 74) {
    const cut = s.slice(0, 74);
    const lastSpace = cut.lastIndexOf(' ');
    s = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;—→-]+$/, '').trim();
  }

  return s;
}

function clearPendingTimers(): void {
  if (pendingFallbackTimer !== null) {
    window.clearTimeout(pendingFallbackTimer);
    pendingFallbackTimer = null;
  }
  if (activeKeyResetTimer !== null) {
    window.clearTimeout(activeKeyResetTimer);
    activeKeyResetTimer = null;
  }
}

function speakViaWebSpeechFallback(
  clean: string,
  locale: AppLocale,
  seq: number,
  profile: VoiceProfileId
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const voice = pickVoiceForLocale(locale, profile);

  try {
    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;
    if (wasBusy) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang =
      profile === 'es-es'
        ? 'es-ES'
        : profile === 'pt-br'
          ? 'pt-BR'
          : locale === 'pt'
            ? 'pt-PT'
            : 'es-ES';
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    }
    utter.pitch = profile === 'pt-pt-grave' ? 0.86 : profile === 'pt-pt-rapida' ? 1.04 : 1.0;
    utter.rate = profile === 'pt-pt-grave' ? 1.16 : profile === 'pt-pt-rapida' ? 1.45 : 1.3;
    utter.volume = 1.0;

    const releaseKey = () => {
      if (seq === currentSpeakSeq) {
        activeSpeakKey = null;
        endVoiceDucking();
      }
    };
    utter.onend = releaseKey;
    utter.onerror = releaseKey;
    activeKeyResetTimer = window.setTimeout(releaseKey, 6500);

    beginVoiceDucking();

    if (wasBusy) {
      pendingFallbackTimer = window.setTimeout(() => {
        pendingFallbackTimer = null;
        if (seq !== currentSpeakSeq) return;
        try {
          synth.speak(utter);
        } catch {
          releaseKey();
        }
      }, 25);
    } else {
      synth.speak(utter);
    }
    return true;
  } catch {
    endVoiceDucking();
    return false;
  }
}

export async function speakPortugueseOrSpanish(
  rawMessage: string,
  locale: AppLocale,
  overrideProfile?: VoiceProfileId
): Promise<void> {
  const clean = stripHtml(rawMessage);
  if (!clean) return;

  const profile = overrideProfile ?? activeVoiceProfile;
  const cacheKey = `${locale}:${profile}:${clean}`;
  if (activeSpeakKey === cacheKey) {
    return;
  }

  clearPendingTimers();
  activeSpeakKey = cacheKey;
  const seq = ++currentSpeakSeq;

  let dataUri = clientAudioCache.get(cacheKey);

  // 1. Fetch server-synthesized European Portuguese / Spanish audio
  if (!dataUri && Date.now() >= serverTtsRetryAfter) {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4500);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, locale, voiceProfile: profile }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (seq !== currentSpeakSeq) return;

      if (res.ok) {
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.audioBase64) {
          dataUri = `data:${data.mimeType || 'audio/mpeg'};base64,${data.audioBase64}`;
          if (clientAudioCache.size >= 50) {
            const first = clientAudioCache.keys().next().value;
            if (first) clientAudioCache.delete(first);
          }
          clientAudioCache.set(cacheKey, dataUri);
        }
      } else {
        serverTtsRetryAfter = Date.now() + 8000;
      }
    } catch {
      serverTtsRetryAfter = Date.now() + 8000;
    }
  }

  if (seq !== currentSpeakSeq) return;

  if (dataUri) {
    try {
      const audio = getSharedAudio();
      if (audio) {
        audio.pause();
        audio.src = dataUri;
        audio.volume = 1;
        audio.currentTime = 0;
        const audioWithPitch = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        if (profile === 'pt-pt-grave') {
          audioWithPitch.preservesPitch = false;
          audioWithPitch.webkitPreservesPitch = false;
          audio.playbackRate = 1.12;
        } else if (profile === 'pt-pt-rapida') {
          audioWithPitch.preservesPitch = true;
          audioWithPitch.webkitPreservesPitch = true;
          audio.playbackRate = 1.42;
        } else {
          audioWithPitch.preservesPitch = true;
          audioWithPitch.webkitPreservesPitch = true;
          audio.playbackRate = 1.28;
        }
        isAudioPlaying = true;
        beginVoiceDucking();
        activeKeyResetTimer = window.setTimeout(() => {
          isAudioPlaying = false;
          if (seq === currentSpeakSeq) {
            activeSpeakKey = null;
            endVoiceDucking();
          }
        }, 8000);
        await audio.play();
        return;
      }
    } catch (err) {
      isAudioPlaying = false;
      endVoiceDucking();
      if (seq !== currentSpeakSeq) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }
  }

  if (seq !== currentSpeakSeq) return;

  // 2. Fallback to browser Web Speech API
  const spoke = speakViaWebSpeechFallback(clean, locale, seq, profile);
  if (!spoke) {
    activeSpeakKey = null;
    beginVoiceDucking();
    playSubtleChime();
    window.setTimeout(() => {
      if (seq === currentSpeakSeq) endVoiceDucking();
    }, 320);
  }
}

export function stopSpeech(): void {
  currentSpeakSeq += 1;
  activeSpeakKey = null;
  isAudioPlaying = false;
  clearPendingTimers();
  endVoiceDucking();
  try {
    const audio = getSharedAudio();
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
