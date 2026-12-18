import { getSpeechSynthesis } from './env';
import { DEFAULT_LANG } from './constants';
import type { VoiceInput, VoicePreference } from './types';

let cachedVoices: SpeechSynthesisVoice[] = [];

export function isSpeechSynthesisVoice(
  value: unknown,
): value is SpeechSynthesisVoice {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SpeechSynthesisVoice).voiceURI === 'string' &&
    typeof (value as SpeechSynthesisVoice).name === 'string' &&
    typeof (value as SpeechSynthesisVoice).lang === 'string'
  );
}

export function getCachedVoices(): SpeechSynthesisVoice[] {
  const synth = getSpeechSynthesis();
  if (!synth) return [];
  try {
    const voices = synth.getVoices();
    if (voices.length > 0) cachedVoices = voices;
  } catch {
    // Some browsers throw before the engine is ready; keep the cache.
  }
  return cachedVoices;
}

export function languageMatches(voiceLang: string, lang: string): boolean {
  if (!lang) return true;
  const voice = voiceLang.toLowerCase().replace(/_/g, '-');
  const requested = lang.toLowerCase().replace(/_/g, '-');
  return (
    voice === requested ||
    voice.split('-')[0] === requested.split('-')[0]
  );
}

function pickForLanguage(
  voices: SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  const requested = lang.toLowerCase().replace(/_/g, '-');
  const exact = voices.filter(
    (voice) => voice.lang.toLowerCase().replace(/_/g, '-') === requested,
  );
  const exactDefault = exact.find((voice) => voice.default);
  if (exactDefault) return exactDefault;
  if (exact[0]) return exact[0];

  const base = voices.filter((voice) => languageMatches(voice.lang, lang));
  return base.find((voice) => voice.default) ?? base[0] ?? null;
}

/**
 * Resolves a voice preference to a concrete `SpeechSynthesisVoice`.
 * Accepts a voice object, a `voiceURI`, a voice name, or a preference object.
 * Falls back to a matching language, the browser default, then the first voice.
 */
export function resolveVoice(
  input: VoiceInput,
  voices: SpeechSynthesisVoice[] = getCachedVoices(),
  lang: string = DEFAULT_LANG,
): SpeechSynthesisVoice | null {
  const fallback = (): SpeechSynthesisVoice | null =>
    pickForLanguage(voices, lang) ??
    voices.find((voice) => voice.default) ??
    voices[0] ??
    null;

  if (!input) return fallback();

  if (isSpeechSynthesisVoice(input)) {
    const current =
      voices.find((voice) => voice.voiceURI === input.voiceURI) ??
      voices.find(
        (voice) => voice.name === input.name && voice.lang === input.lang,
      );
    return current ?? input;
  }

  if (typeof input === 'string') {
    const needle = input.trim();
    if (!needle) return fallback();

    const byUri = voices.find((voice) => voice.voiceURI === needle);
    if (byUri) return byUri;

    const lower = needle.toLowerCase();
    const exact = voices.find((voice) => voice.name.toLowerCase() === lower);
    if (exact) return exact;

    const partial = voices.filter((voice) =>
      voice.name.toLowerCase().includes(lower),
    );
    if (partial.length === 1) return partial[0] ?? null;
    if (partial.length > 1) {
      const languageMatch = partial.find((voice) =>
        languageMatches(voice.lang, lang),
      );
      if (languageMatch) return languageMatch;
    }

    return fallback();
  }

  const preference = input as VoicePreference;

  if (preference.uri) {
    const byUri = voices.find(
      (voice) => voice.voiceURI === preference.uri,
    );
    if (byUri) return byUri;
  }

  if (preference.name) {
    const lower = preference.name.toLowerCase();
    const exact = voices.find(
      (voice) =>
        voice.name.toLowerCase() === lower &&
        (!preference.lang || languageMatches(voice.lang, preference.lang)),
    );
    if (exact) return exact;
    const anyExact = voices.find(
      (voice) => voice.name.toLowerCase() === lower,
    );
    if (anyExact) return anyExact;
  }

  if (preference.lang) {
    const byLanguage = pickForLanguage(voices, preference.lang);
    if (byLanguage) return byLanguage;
  }

  if (preference.default) {
    return voices.find((voice) => voice.default) ?? fallback();
  }

  return fallback();
}

/** A stable string key for a voice preference, suitable for `<select>` values. */
export function getVoiceKey(voice: VoiceInput): string {
  if (!voice) return '';
  if (typeof voice === 'string') return voice;
  if (isSpeechSynthesisVoice(voice)) return voice.voiceURI;
  return voice.uri ?? voice.name ?? voice.lang ?? '';
}

export function getVoiceLabel(voice: SpeechSynthesisVoice): string {
  const service = voice.localService ? 'on-device' : 'network';
  const isDefault = voice.default ? ' · default' : '';
  return `${voice.name} (${voice.lang} · ${service}${isDefault})`;
}

export function groupVoicesByLanguage(
  voices: SpeechSynthesisVoice[],
): Array<{ lang: string; voices: SpeechSynthesisVoice[] }> {
  const groups = new Map<string, SpeechSynthesisVoice[]>();
  for (const voice of voices) {
    const group = groups.get(voice.lang);
    if (group) group.push(voice);
    else groups.set(voice.lang, [voice]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([lang, groupVoices]) => ({
      lang,
      voices: groupVoices.sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

/**
 * Loads voices, waiting for `voiceschanged` and polling as a fallback for
 * browsers that do not fire the event reliably (notably some Safari versions).
 */
export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  const synth = getSpeechSynthesis();
  if (!synth) return Promise.resolve([]);

  try {
    const existing = synth.getVoices();
    if (existing.length > 0) {
      cachedVoices = existing;
      return Promise.resolve(existing);
    }
  } catch {
    // Fall through to the async loading path.
  }

  return new Promise((resolve) => {
    let settled = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let listening = false;

    const cleanup = () => {
      if (poll !== null) clearInterval(poll);
      if (timer !== null) clearTimeout(timer);
      if (listening) {
        try {
          synth.removeEventListener('voiceschanged', handleChange);
        } catch {
          // Ignore.
        }
      }
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      let voices: SpeechSynthesisVoice[] = [];
      try {
        voices = synth.getVoices();
      } catch {
        voices = [];
      }
      if (voices.length > 0) cachedVoices = voices;
      resolve(voices);
    };

    const handleChange = () => {
      try {
        if (synth.getVoices().length > 0) finish();
      } catch {
        finish();
      }
    };

    try {
      synth.addEventListener('voiceschanged', handleChange);
      listening = true;
    } catch {
      listening = false;
    }

    poll = setInterval(handleChange, 100);
    timer = setTimeout(finish, Math.max(0, timeoutMs));
  });
}
