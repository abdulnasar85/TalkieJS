import type { SpeechRecognitionCtor } from './browser-types';
import type { TalkieSupport } from './types';

export function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  return window.speechSynthesis ?? null;
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function hasMicrophoneApi(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

export function isSecureContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
  return (
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

export function getUserAgent(): string {
  return typeof navigator === 'undefined' ? '' : navigator.userAgent;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ reports itself as desktop Safari.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  );
}

export function isChromium(): boolean {
  const ua = getUserAgent();
  return /Chrome\//.test(ua) && !/Edg\//.test(ua) && !/OPR\//.test(ua);
}

export function isFirefox(): boolean {
  return /Firefox\//.test(getUserAgent());
}

export function isSafari(): boolean {
  const ua = getUserAgent();
  return /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua);
}

/** Detects the current browser family without a heavy UA-parsing dependency. */
export function getBrowserName(): string {
  const ua = getUserAgent();
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\/|Chromium\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Unknown';
}

export function getSupport(): TalkieSupport {
  const synthesis = getSpeechSynthesis();
  const recognition = getSpeechRecognitionCtor();
  const microphone = hasMicrophoneApi();
  const secure = isSecureContext();

  let voices = 0;
  if (synthesis) {
    try {
      voices = synthesis.getVoices().length;
    } catch {
      voices = 0;
    }
  }

  const notes: string[] = [];
  if (!synthesis && !recognition) {
    notes.push('This browser does not expose the Web Speech API.');
  }
  if (!synthesis) {
    notes.push('Speech synthesis is unavailable; TalkieJS cannot speak.');
  }
  if (!recognition) {
    notes.push(
      'Speech recognition is unavailable. Chrome, Edge, and Safari support it; Firefox currently does not.',
    );
  }
  if (recognition && !secure) {
    notes.push(
      'Microphone access requires a secure context. Use HTTPS or localhost.',
    );
  }
  if (isIOS()) {
    notes.push(
      'On iOS Safari, speech and recognition must start from a user gesture and recognition turns are short.',
    );
  }
  if (synthesis && voices === 0) {
    notes.push(
      'No voices are available yet. Browsers load voices asynchronously; call ready() or wait for voiceschanged.',
    );
  }
  if (isFirefox() && !recognition) {
    notes.push(
      'Firefox does not implement SpeechRecognition; use the text-input fallback.',
    );
  }

  const level =
    synthesis && recognition ? 'full' : synthesis || recognition ? 'partial' : 'none';

  return {
    speechSynthesis: Boolean(synthesis),
    speechRecognition: Boolean(recognition),
    microphone,
    secureContext: secure,
    voices,
    level,
    notes,
  };
}
