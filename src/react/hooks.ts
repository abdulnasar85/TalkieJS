import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { toTalkieError, type TalkieError } from '../core/errors';
import type {
  ListenOptions,
  RecognitionSession,
  SpeakOptions,
  TalkieEvents,
  TalkieOptions,
  TalkieState,
  VoiceInput,
} from '../core/types';
import { useTalkie } from './context';

const SERVER_OPTIONS: Readonly<TalkieOptions> = Object.freeze({});

/**
 * `false` during server rendering and the hydration render, then `true`.
 * Used to keep capability-dependent output identical on the server and during
 * hydration, avoiding React hydration mismatches in SSR frameworks.
 */
const noopSubscribe = () => () => undefined;
const getHydratedSnapshot = () => true;
const getServerHydratedSnapshot = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    getHydratedSnapshot,
    getServerHydratedSnapshot,
  );
}

/** Reactive Talkie state: `idle`, `speaking`, `paused`, or `listening`. */
export function useTalkieState(): TalkieState {
  const talkie = useTalkie();
  const subscribe = useCallback(
    (onStoreChange: () => void) => talkie.events.on('statechange', onStoreChange),
    [talkie],
  );
  return useSyncExternalStore(
    subscribe,
    () => talkie.state,
    () => 'idle' as const,
  );
}

/** Reactive configuration snapshot. Use `configure()` on the instance to change it. */
export function useTalkieOptions(): Readonly<TalkieOptions> {
  const talkie = useTalkie();
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      talkie.events.on('optionschange', onStoreChange),
    [talkie],
  );
  return useSyncExternalStore(
    subscribe,
    () => talkie.getOptions(),
    () => SERVER_OPTIONS,
  );
}

export interface UseVoicesResult {
  voices: SpeechSynthesisVoice[];
  loading: boolean;
  supported: boolean;
  refresh: () => Promise<SpeechSynthesisVoice[]>;
}

/**
 * Loads and subscribes to `SpeechSynthesisVoice`s. Handles asynchronous voice
 * loading across Chrome, Safari, Firefox, and Edge.
 */
export function useVoices(): UseVoicesResult {
  const talkie = useTalkie();
  const hydrated = useHydrated();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [loading, setLoading] = useState(false);
  // Browser capabilities are unknown on the server and during hydration.
  const supported = hydrated && talkie.support.speechSynthesis;

  useEffect(() => {
    let alive = true;

    const off = talkie.events.on('voiceschanged', (next) => {
      if (!alive) return;
      setVoices(next);
      if (next.length > 0) setLoading(false);
    });

    const current = talkie.getVoices();
    if (current.length > 0) {
      setVoices(current);
      setLoading(false);
    } else if (talkie.support.speechSynthesis) {
      setLoading(true);
      talkie
        .loadVoices()
        .then((next) => {
          if (!alive) return;
          setVoices(next);
          setLoading(false);
        })
        .catch(() => {
          if (alive) setLoading(false);
        });
    }

    return () => {
      alive = false;
      off();
    };
  }, [talkie]);

  const refresh = useCallback(() => talkie.loadVoices(), [talkie]);

  return {
    voices: hydrated ? voices : [],
    loading: !hydrated || loading,
    supported,
    refresh,
  };
}

export interface UseSpeakResult {
  /** Speaks text. Cancellation resolves silently; real errors reject and set `error`. */
  speak: (text: string, options?: SpeakOptions) => Promise<void>;
  cancel: () => void;
  pause: () => boolean;
  resume: () => boolean;
  speaking: boolean;
  paused: boolean;
  state: TalkieState;
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  voicesLoading: boolean;
  voice: VoiceInput;
  setVoice: (voice: VoiceInput) => void;
  options: Readonly<TalkieOptions>;
  error: TalkieError | null;
  clearError: () => void;
}

/**
 * Speech synthesis hook: speak/cancel/pause/resume with reactive state, voices,
 * and the current voice preference.
 *
 * @example
 * ```tsx
 * const { speak, cancel, speaking, voices, voice, setVoice } = useSpeak();
 * <button onClick={() => speak('Hello!')}>Speak</button>
 * ```
 */
export function useSpeak(): UseSpeakResult {
  const talkie = useTalkie();
  const state = useTalkieState();
  const options = useTalkieOptions();
  const { voices, loading: voicesLoading, supported } = useVoices();
  const [error, setError] = useState<TalkieError | null>(null);

  useEffect(() => {
    const off = talkie.events.on('speakerror', (next) => setError(next));
    return off;
  }, [talkie]);

  const speak = useCallback(
    async (text: string, speakOptions?: SpeakOptions): Promise<void> => {
      setError(null);
      try {
        await talkie.speak(text, speakOptions);
      } catch (cause) {
        const normalized = toTalkieError(cause);
        if (normalized.isAbort) return;
        setError(normalized);
        throw normalized;
      }
    },
    [talkie],
  );

  const cancel = useCallback(() => {
    talkie.cancel();
  }, [talkie]);

  const pause = useCallback(() => talkie.pause(), [talkie]);
  const resume = useCallback(() => talkie.resume(), [talkie]);
  const setVoice = useCallback(
    (voice: VoiceInput) => talkie.setVoice(voice),
    [talkie],
  );
  const clearError = useCallback(() => setError(null), []);

  return {
    speak,
    cancel,
    pause,
    resume,
    speaking: state === 'speaking',
    paused: state === 'paused',
    state,
    supported,
    voices,
    voicesLoading,
    voice: options.voice,
    setVoice,
    options,
    error,
    clearError,
  };
}

/** Alias for {@link useSpeak} with a more explicit name. */
export function useSpeechSynthesis(): UseSpeakResult {
  return useSpeak();
}

export interface UseSpeechRecognitionResult {
  supported: boolean;
  listening: boolean;
  /** Latest non-final transcript while the user is speaking. */
  interimTranscript: string;
  /** Final transcripts accumulated in the current session. */
  transcript: string;
  /** Final transcript segments accumulated in the current session. */
  results: string[];
  error: TalkieError | null;
  /** Starts a session. Options override the hook defaults for this session. */
  start: (options?: ListenOptions) => RecognitionSession;
  /** Stops after the current turn, keeping any pending final result. */
  stop: () => void;
  /** Stops immediately and discards interim text. */
  abort: () => void;
  toggle: (options?: ListenOptions) => void;
  /** Clears transcript, results, and error. */
  reset: () => void;
  clearError: () => void;
}

/**
 * Speech recognition hook. By default listens for a single turn; pass
 * `{ continuous: true }` to keep listening with automatic restart.
 *
 * @example
 * ```tsx
 * const { start, stop, listening, interimTranscript, transcript } =
 *   useSpeechRecognition({ interimResults: true });
 * <button onClick={() => (listening ? stop() : start())}>
 *   {listening ? 'Stop' : 'Listen'}
 * </button>
 * ```
 */
export function useSpeechRecognition(
  defaults: ListenOptions = {},
): UseSpeechRecognitionResult {
  const talkie = useTalkie();
  const hydrated = useHydrated();
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const sessionRef = useRef<RecognitionSession | null>(null);
  const generationRef = useRef(0);
  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [transcript, setTranscript] = useState('');
  const [results, setResults] = useState<string[]>([]);
  const [error, setError] = useState<TalkieError | null>(null);
  const supported = hydrated && talkie.support.speechRecognition;

  const clearError = useCallback(() => setError(null), []);

  const start = useCallback(
    (options: ListenOptions = {}): RecognitionSession => {
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      const previous = sessionRef.current;
      sessionRef.current = null;
      if (previous) previous.abort();

      setError(null);
      setInterimTranscript('');
      setListening(true);

      const merged: ListenOptions = { ...defaultsRef.current, ...options };
      const session = talkie.startListening({
        ...merged,
        onInterim: (result) => {
          if (generationRef.current !== generation) return;
          setInterimTranscript(result.transcript);
          merged.onInterim?.(result);
        },
        onFinal: (result) => {
          if (generationRef.current !== generation) return;
          setInterimTranscript('');
          setTranscript((current) =>
            current ? `${current} ${result.transcript}` : result.transcript,
          );
          setResults((current) => [...current, result.transcript]);
          merged.onFinal?.(result);
        },
        onError: (nextError) => {
          if (generationRef.current !== generation) return;
          setError(nextError);
          merged.onError?.(nextError);
        },
        onEnd: () => {
          merged.onEnd?.();
          if (generationRef.current !== generation) return;
          setListening(false);
          setInterimTranscript('');
          sessionRef.current = null;
        },
      });

      if (generationRef.current === generation && session.active) {
        sessionRef.current = session;
      }
      return session;
    },
    [talkie],
  );

  const stop = useCallback(() => {
    sessionRef.current?.stop();
  }, []);

  const abort = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    session?.abort();
    setListening(false);
    setInterimTranscript('');
  }, []);

  const toggle = useCallback(
    (options?: ListenOptions) => {
      if (sessionRef.current?.active) sessionRef.current.stop();
      else start(options);
    },
    [start],
  );

  const reset = useCallback(() => {
    setTranscript('');
    setResults([]);
    setInterimTranscript('');
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      const session = sessionRef.current;
      sessionRef.current = null;
      session?.abort();
    };
  }, [talkie]);

  return {
    supported,
    listening,
    interimTranscript,
    transcript,
    results,
    error,
    start,
    stop,
    abort,
    toggle,
    reset,
    clearError,
  };
}

/**
 * Subscribes to any core Talkie event from a component without stale closures.
 * The handler is always called with the latest render's function.
 */
export function useTalkieEvent<K extends keyof TalkieEvents>(
  event: K,
  handler: (payload: TalkieEvents[K]) => void,
): void {
  const talkie = useTalkie();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    return talkie.events.on(event, (payload) => handlerRef.current(payload));
  }, [talkie, event]);
}
