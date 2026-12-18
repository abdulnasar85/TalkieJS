import type {
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
} from './browser-types';
import { DEFAULT_LISTEN_TIMEOUT } from './constants';
import { Emitter } from './emitter';
import { getSpeechRecognitionCtor } from './env';
import { TalkieError, type TalkieErrorCode } from './errors';
import type {
  ListenOptions,
  RecognitionAlternative,
  RecognitionResult,
  RecognitionSession,
} from './types';

export interface RecognitionDefaults {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  autoRestart: boolean;
}

export interface RecognitionEngineEvents extends Record<string, unknown> {
  start: void;
  end: void;
  interim: RecognitionResult;
  result: RecognitionResult;
  error: TalkieError;
}

export interface RecognitionEngineOptions {
  getDefaults: () => RecognitionDefaults;
}

function mapRecognitionError(raw: string): {
  code: TalkieErrorCode;
  message: string;
} {
  switch (raw) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'permission-denied',
        message:
          'Microphone access was denied. Allow microphone access in your browser and try again.',
      };
    case 'audio-capture':
      return {
        code: 'audio-capture',
        message: 'No microphone was found or it could not be started.',
      };
    case 'no-speech':
      return {
        code: 'no-speech',
        message: 'No speech was detected. Please try again.',
      };
    case 'network':
      return {
        code: 'network',
        message: 'A network error interrupted speech recognition.',
      };
    case 'language-not-supported':
      return {
        code: 'language-not-supported',
        message: 'The requested recognition language is not supported.',
      };
    case 'aborted':
      return {
        code: 'aborted',
        message: 'Speech recognition was aborted.',
      };
    case 'bad-grammar':
      return {
        code: 'unknown',
        message: 'The recognition grammar could not be processed.',
      };
    default:
      return {
        code: 'unknown',
        message: `Speech recognition failed${raw ? `: ${raw}` : ''}.`,
      };
  }
}

function mapStartError(cause: unknown): TalkieError {
  const name = cause instanceof Error ? cause.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new TalkieError(
      'permission-denied',
      'Microphone access was denied. Allow microphone access and try again.',
      { cause },
    );
  }
  if (name === 'NotFoundError' || name === 'NotReadableError') {
    return new TalkieError(
      'audio-capture',
      'No microphone was found or it could not be started.',
      { cause },
    );
  }
  return new TalkieError(
    'unknown',
    'Speech recognition could not start.',
    { cause },
  );
}

function detachHandlers(recognition: SpeechRecognitionLike): void {
  recognition.onstart = null;
  recognition.onresult = null;
  recognition.onerror = null;
  recognition.onend = null;
}

function invokeOption<T>(
  callback: ((arg: T) => void) | undefined,
  label: string,
  arg: T,
): void {
  if (!callback) return;
  try {
    callback(arg);
  } catch (error) {
    console.error(`[TalkieJS] ${label} callback failed`, error);
  }
}

function invokeNoArg(callback: (() => void) | undefined, label: string): void {
  if (!callback) return;
  try {
    callback();
  } catch (error) {
    console.error(`[TalkieJS] ${label} callback failed`, error);
  }
}

/**
 * Wrapper around the Web Speech recognition API with normalized events,
 * promise-based single turns, continuous sessions with safe auto-restart,
 * timeouts, and precise error codes.
 */
export class RecognitionEngine {
  readonly events = new Emitter<RecognitionEngineEvents>();

  private readonly config: RecognitionEngineOptions;
  private activeSession: RecognitionSession | null = null;

  constructor(config: RecognitionEngineOptions) {
    this.config = config;
  }

  get supported(): boolean {
    return getSpeechRecognitionCtor() !== null;
  }

  get isListening(): boolean {
    return this.activeSession?.active ?? false;
  }

  /** Stops the active session, keeping its final result if one is pending. */
  stop(): void {
    this.activeSession?.stop();
  }

  /** Immediately aborts the active session and its pending result. */
  abort(): void {
    this.activeSession?.abort();
  }

  /** Starts a streaming recognition session. */
  start(options: ListenOptions = {}): RecognitionSession {
    if (this.activeSession) this.activeSession.abort();

    const ctor = getSpeechRecognitionCtor();
    if (!ctor) {
      const session: RecognitionSession = {
        get active() {
          return false;
        },
        stop() {},
        abort() {},
      };
      queueMicrotask(() => {
        const error = new TalkieError(
          'unsupported',
          'Speech recognition is not supported in this environment.',
        );
        invokeOption(options.onError, 'onError', error);
        this.events.emit('error', error);
        invokeNoArg(options.onEnd, 'onEnd');
        this.events.emit('end', undefined);
      });
      return session;
    }

    const defaults = this.config.getDefaults();
    const settings = {
      lang: options.lang ?? defaults.lang,
      continuous: options.continuous ?? defaults.continuous,
      interimResults: options.interimResults ?? defaults.interimResults,
      maxAlternatives: Math.max(
        1,
        options.maxAlternatives ?? defaults.maxAlternatives,
      ),
      autoRestart: options.autoRestart ?? defaults.autoRestart,
    };
    const shouldRestart = settings.continuous && settings.autoRestart;
    const timeoutEnabled =
      typeof options.timeout === 'number' &&
      options.timeout > 0 &&
      !shouldRestart;

    let recognition: SpeechRecognitionLike | null = null;
    let active = true;
    let userStopped = false;
    let started = false;
    let session: RecognitionSession;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let stopFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (restartTimer !== null) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (stopFallbackTimer !== null) {
        clearTimeout(stopFallbackTimer);
        stopFallbackTimer = null;
      }
      if (timeoutTimer !== null) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
    };

    const releaseRecognition = () => {
      const current = recognition;
      recognition = null;
      if (!current) return;
      detachHandlers(current);
      try {
        current.abort();
      } catch {
        // Ignore engines that throw while aborting.
      }
    };

    const finish = () => {
      if (!active) return;
      active = false;
      clearTimers();
      releaseRecognition();
      if (this.activeSession === session) this.activeSession = null;
      invokeNoArg(options.onEnd, 'onEnd');
      this.events.emit('end', undefined);
    };

    const fail = (error: TalkieError) => {
      if (!active) return;
      invokeOption(options.onError, 'onError', error);
      this.events.emit('error', error);
      finish();
    };

    const handleResult = (event: SpeechRecognitionEventLike) => {
      if (!active) return;

      const resultIndex = event.resultIndex ?? 0;
      const results = event.results;
      let interimText = '';
      let interimConfidence = 0;
      const finals: RecognitionResult[] = [];

      for (let i = resultIndex; i < results.length; i += 1) {
        const item = results[i];
        if (!item) continue;

        const alternatives: RecognitionAlternative[] = [];
        for (let j = 0; j < item.length; j += 1) {
          const alt = item[j];
          if (!alt) continue;
          alternatives.push({
            transcript: alt.transcript ?? '',
            confidence:
              typeof alt.confidence === 'number' && !Number.isNaN(alt.confidence)
                ? alt.confidence
                : 0,
          });
        }
        const primary = alternatives[0];
        if (!primary) continue;

        const result: RecognitionResult = {
          transcript: primary.transcript,
          confidence: primary.confidence,
          alternatives,
          isFinal: Boolean(item.isFinal),
        };

        if (result.isFinal) finals.push(result);
        else {
          interimText += primary.transcript;
          interimConfidence = Math.max(interimConfidence, primary.confidence);
        }
      }

      if (interimText.trim()) {
        const interim: RecognitionResult = {
          transcript: interimText,
          confidence: interimConfidence,
          alternatives: [
            { transcript: interimText, confidence: interimConfidence },
          ],
          isFinal: false,
        };
        invokeOption(options.onInterim, 'onInterim', interim);
        if (!active) return;
        this.events.emit('interim', interim);
      }

      for (const final of finals) {
        if (!active) return;
        invokeOption(options.onFinal, 'onFinal', final);
        if (!active) return;
        this.events.emit('result', final);
      }
    };

    const handleError = (event: SpeechRecognitionErrorEventLike) => {
      if (!active) return;
      const raw = event.error || 'unknown';

      // A user-initiated stop produces an "aborted" event before "end".
      if (userStopped && raw === 'aborted') return;

      if (raw === 'no-speech' && shouldRestart) {
        // Silence in a continuous session is normal; the browser will fire
        // "end" and we restart automatically.
        return;
      }

      const mapped = mapRecognitionError(raw);
      fail(new TalkieError(mapped.code, mapped.message, { cause: event }));
    };

    const handleEnd = (current: SpeechRecognitionLike) => {
      if (!active || recognition !== current) return;
      detachHandlers(current);
      recognition = null;

      if (userStopped) {
        finish();
        return;
      }

      if (shouldRestart) {
        restartTimer = setTimeout(() => {
          restartTimer = null;
          launch();
        }, 250);
        return;
      }

      finish();
    };

    const attachHandlers = (current: SpeechRecognitionLike) => {
      current.lang = settings.lang;
      current.continuous = settings.continuous;
      current.interimResults = settings.interimResults;
      current.maxAlternatives = settings.maxAlternatives;

      current.onstart = () => {
        if (!active || recognition !== current) return;
        if (!started) {
          started = true;
          this.events.emit('start', undefined);
        }
      };
      current.onresult = (event) => {
        if (!active || recognition !== current) return;
        handleResult(event);
      };
      current.onerror = (event) => {
        if (!active || recognition !== current) return;
        handleError(event);
      };
      current.onend = () => {
        if (!active || recognition !== current) return;
        handleEnd(current);
      };
    };

    const launch = () => {
      if (!active) return;
      let current: SpeechRecognitionLike;
      try {
        current = new ctor();
      } catch (cause) {
        fail(
          new TalkieError(
            'unknown',
            'Speech recognition could not be created.',
            { cause },
          ),
        );
        return;
      }
      recognition = current;
      attachHandlers(current);
      try {
        current.start();
      } catch (cause) {
        fail(mapStartError(cause));
      }
    };

    session = {
      get active() {
        return active;
      },
      stop() {
        if (!active) return;
        userStopped = true;
        const current = recognition;
        if (!current) {
          finish();
          return;
        }
        try {
          current.stop();
        } catch {
          finish();
          return;
        }
        // Some engines do not fire "end" after "stop"; guarantee completion.
        if (stopFallbackTimer === null) {
          stopFallbackTimer = setTimeout(() => {
            stopFallbackTimer = null;
            finish();
          }, 700);
        }
      },
      abort() {
        if (!active) return;
        userStopped = true;
        finish();
      },
    };

    this.activeSession = session;

    if (timeoutEnabled && options.timeout) {
      const milliseconds = options.timeout;
      timeoutTimer = setTimeout(() => {
        timeoutTimer = null;
        if (!active) return;
        fail(
          new TalkieError(
            'timeout',
            `No speech was recognized within ${Math.max(
              1,
              Math.round(milliseconds / 1000),
            )} seconds.`,
          ),
        );
      }, milliseconds);
    }

    launch();
    return session;
  }

  /**
   * Listens for a single final result. Resolves with the recognition result
   * and rejects with a TalkieError on timeout, error, or no speech.
   */
  listen(options: ListenOptions = {}): Promise<RecognitionResult> {
    const timeout =
      options.timeout !== undefined
        ? options.timeout
        : DEFAULT_LISTEN_TIMEOUT;

    return new Promise<RecognitionResult>((resolve, reject) => {
      let settled = false;
      let lastError: TalkieError | null = null;
      let session: RecognitionSession | null = null;

      const merged: ListenOptions = {
        ...options,
        timeout,
        onFinal: (result) => {
          invokeOption(options.onFinal, 'onFinal', result);
          if (settled) return;
          settled = true;
          resolve(result);
          session?.abort();
        },
        onError: (error) => {
          lastError = error;
          invokeOption(options.onError, 'onError', error);
        },
        onEnd: () => {
          invokeNoArg(options.onEnd, 'onEnd');
          if (settled) return;
          settled = true;
          reject(
            lastError ??
              new TalkieError('no-speech', 'No speech was recognized.'),
          );
        },
      };

      session = this.start(merged);
    });
  }

  destroy(): void {
    this.abort();
    this.events.clear();
  }
}
