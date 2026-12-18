import { compileCommand, type CompiledCommand } from './commands';
import {
  DEFAULT_CHUNK_LENGTH,
  DEFAULT_LANG,
  DEFAULT_LISTEN_TIMEOUT,
  DEFAULT_NO_WORDS,
  DEFAULT_SORRY_MESSAGE,
  DEFAULT_VOICES_TIMEOUT,
  DEFAULT_YES_WORDS,
} from './constants';
import { Emitter } from './emitter';
import {
  getSpeechRecognitionCtor,
  getSpeechSynthesis,
  getSupport,
  isBrowser,
} from './env';
import { TalkieError, toTalkieError } from './errors';
import { RecognitionEngine } from './recognition';
import { SpeechEngine } from './synthesis';
import { matchYesNo } from './text';
import type {
  AskOptions,
  CommandResult,
  ConfirmOptions,
  ListenOptions,
  RecognitionResult,
  RecognitionSession,
  SpeakOptions,
  TalkieCommand,
  TalkieEvents,
  TalkieOptions,
  TalkieState,
  TalkieSupport,
  VoiceInput,
} from './types';
import { valuesEqual } from './utils';
import {
  getCachedVoices,
  loadVoices as loadSynthVoices,
} from './voices';

interface ResolvedOptions {
  lang: string;
  voice: VoiceInput;
  rate: number;
  pitch: number;
  volume: number;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  autoRestart: boolean;
  yesWords: string[];
  noWords: string[];
  sorryMessage: string;
  voicesTimeout: number;
  chunkLength: number;
}

function resolveOptions(options: TalkieOptions = {}): ResolvedOptions {
  return {
    lang: options.lang ?? DEFAULT_LANG,
    voice: options.voice,
    rate: options.rate ?? 1,
    pitch: options.pitch ?? 1,
    volume: options.volume ?? 1,
    continuous: options.continuous ?? false,
    interimResults: options.interimResults ?? true,
    maxAlternatives: options.maxAlternatives ?? 1,
    autoRestart: options.autoRestart ?? true,
    yesWords: options.yesWords ? [...options.yesWords] : [...DEFAULT_YES_WORDS],
    noWords: options.noWords ? [...options.noWords] : [...DEFAULT_NO_WORDS],
    sorryMessage: options.sorryMessage ?? DEFAULT_SORRY_MESSAGE,
    voicesTimeout: options.voicesTimeout ?? DEFAULT_VOICES_TIMEOUT,
    chunkLength: options.chunkLength ?? DEFAULT_CHUNK_LENGTH,
  };
}

function sameVoiceList(
  a: readonly SpeechSynthesisVoice[],
  b: readonly SpeechSynthesisVoice[],
): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (
      !left ||
      !right ||
      left.voiceURI !== right.voiceURI ||
      left.name !== right.name ||
      left.lang !== right.lang
    ) {
      return false;
    }
  }
  return true;
}

function optionsEqual(a: ResolvedOptions, b: ResolvedOptions): boolean {
  const keys = Object.keys(a) as Array<keyof ResolvedOptions>;
  return keys.every((key) => valuesEqual(a[key], b[key]));
}

/**
 * Framework-agnostic TalkieJS controller. Combines speech synthesis and speech
 * recognition, adds voice-to-API command routing and yes/no confirmation flows,
 * and is safe to construct during server-side rendering.
 *
 * @example
 * ```ts
 * const talkie = new Talkie({ lang: 'en-US' });
 * await talkie.ready();
 * await talkie.speak('Hello from TalkieJS');
 * const transcript = await talkie.ask('What is your name?');
 * ```
 */
export class Talkie {
  static readonly version = '2.0.0';

  /** True when either synthesis or recognition is available. */
  static isSupported(): boolean {
    return (
      getSpeechSynthesis() !== null || getSpeechRecognitionCtor() !== null
    );
  }

  readonly events = new Emitter<TalkieEvents>();

  private readonly synthesis: SpeechEngine;
  private readonly recognition: RecognitionEngine;
  private options: ResolvedOptions;
  private voices: SpeechSynthesisVoice[];
  private commands: CompiledCommand[] = [];
  private destroyed = false;

  private readonly onVoicesChanged = (): void => {
    void this.loadVoices().catch(() => undefined);
  };

  constructor(options: TalkieOptions = {}) {
    this.options = resolveOptions(options);
    this.voices = getCachedVoices();

    this.synthesis = new SpeechEngine({
      getVoices: () => this.readVoices(),
      getDefaults: () => ({
        lang: this.options.lang,
        rate: this.options.rate,
        pitch: this.options.pitch,
        volume: this.options.volume,
        voice: this.options.voice,
        chunkLength: this.options.chunkLength,
      }),
    });

    this.recognition = new RecognitionEngine({
      getDefaults: () => ({
        lang: this.options.lang,
        continuous: this.options.continuous,
        interimResults: this.options.interimResults,
        maxAlternatives: this.options.maxAlternatives,
        autoRestart: this.options.autoRestart,
      }),
    });

    this.forwardEngineEvents();

    const synth = getSpeechSynthesis();
    if (synth) {
      try {
        synth.addEventListener('voiceschanged', this.onVoicesChanged);
      } catch {
        // Older engines only support onvoiceschanged; polling covers them.
      }
    }

    if (isBrowser()) {
      // Voices load asynchronously in most browsers; warm them up immediately.
      void this.loadVoices().catch(() => undefined);
    }
  }

  /** Current capability report for this environment. */
  get support(): TalkieSupport {
    return getSupport();
  }

  /** True when at least one speech feature is available. */
  get isSupported(): boolean {
    return Talkie.isSupported();
  }

  /** `listening` takes precedence when a recognition session is active. */
  get state(): TalkieState {
    if (this.recognition.isListening) return 'listening';
    return this.synthesis.state;
  }

  /** Resolves once the browser's voice list has loaded (or timed out). */
  async ready(timeout?: number): Promise<this> {
    await this.loadVoices(timeout);
    return this;
  }

  /**
   * Loads the asynchronous voice list. Safe to call repeatedly; `voiceschanged`
   * listeners are notified only when the list actually changes.
   */
  async loadVoices(timeout?: number): Promise<SpeechSynthesisVoice[]> {
    if (this.destroyed) return [];
    const loaded = await loadSynthVoices(
      timeout ?? this.options.voicesTimeout,
    );
    this.applyVoices(loaded);
    return this.getVoices();
  }

  /** Returns the currently known voices (refreshing from the browser if possible). */
  getVoices(): SpeechSynthesisVoice[] {
    return this.readVoices().slice();
  }

  /** Returns a stable snapshot of the current configuration. */
  getOptions(): Readonly<TalkieOptions> {
    return this.options;
  }

  /** Updates configuration defaults and emits `optionschange` when needed. */
  configure(partial: Partial<TalkieOptions>): void {
    const next = resolveOptions({ ...this.options, ...partial });
    if (optionsEqual(this.options, next)) return;
    this.options = next;
    this.events.emit('optionschange', this.options);
  }

  /** Sets the preferred voice. Accepts a voice object, URI, name, or preference. */
  setVoice(voice: VoiceInput): void {
    this.configure({ voice });
  }

  /**
   * Speaks text. Queues by default (pass `interrupt: true` to stop current
   * speech first). Resolves when this text finishes playing.
   */
  speak(text: string, options: SpeakOptions = {}): Promise<void> {
    return this.synthesis.speak(text, options);
  }

  /** Stops current speech and rejects queued `speak()` promises. */
  cancel(): void {
    this.synthesis.cancel(
      new TalkieError('interrupted', 'Speech was cancelled.'),
    );
  }

  /** Pauses current speech. Returns false when nothing is speaking. */
  pause(): boolean {
    return this.synthesis.pause();
  }

  /** Resumes paused speech. Returns false when speech is not paused. */
  resume(): boolean {
    return this.synthesis.resume();
  }

  /** Stops all speech and recognition. */
  stop(): void {
    this.cancel();
    this.stopListening();
  }

  /** Starts a streaming recognition session (with auto-restart when continuous). */
  startListening(options: ListenOptions = {}): RecognitionSession {
    return this.recognition.start(options);
  }

  /** Stops the active recognition session after its final result. */
  stopListening(): void {
    this.recognition.stop();
  }

  /** Immediately aborts the active recognition session. */
  abortListening(): void {
    this.recognition.abort();
  }

  /**
   * Listens for one final result. Rejects with a `TalkieError` on timeout,
   * permission errors, or when no speech is detected.
   */
  listen(options: ListenOptions = {}): Promise<RecognitionResult> {
    return this.recognition.listen(options);
  }

  /**
   * Speaks a question (unless `speak: false`) then listens for one answer.
   * Resolves with the recognized transcript.
   *
   * Note: iOS Safari requires microphone access to start from a user gesture.
   * For maximum iOS compatibility, call `speak()` and `startListening()` from
   * the click handler instead.
   */
  async ask(question: string, options: AskOptions = {}): Promise<string> {
    if (options.speak !== false) {
      await this.speak(question, { interrupt: true, ...options.speech });
    }

    const listenOptions: ListenOptions = { ...options.listen };
    if (listenOptions.timeout === undefined) {
      listenOptions.timeout = options.timeout ?? DEFAULT_LISTEN_TIMEOUT;
    }

    const result = await this.listen(listenOptions);
    return result.transcript;
  }

  /**
   * Asks a yes/no question and resolves `true` or `false`. Unrecognized or
   * silent answers are retried up to `attempts` times, then reject with
   * `no-match`, `no-speech`, or `timeout`.
   */
  async confirm(
    question: string,
    options: ConfirmOptions = {},
  ): Promise<boolean> {
    const attempts = Math.max(1, Math.floor(options.attempts ?? 2));
    const yesWords = options.yesWords ?? this.options.yesWords;
    const noWords = options.noWords ?? this.options.noWords;
    const sorryMessage = options.sorryMessage ?? this.options.sorryMessage;
    let lastError: TalkieError | null = null;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const answer = await this.ask(question, {
          speak: options.speak,
          speech: options.speech,
          listen: options.listen,
          timeout: options.timeout,
        });
        const match = matchYesNo(answer, { yesWords, noWords });
        if (match === 'yes') return true;
        if (match === 'no') return false;
        lastError = new TalkieError(
          'no-match',
          'The answer did not match yes or no.',
        );
      } catch (error) {
        const normalized = toTalkieError(error);
        if (
          normalized.isAbort ||
          normalized.code === 'unsupported' ||
          normalized.code === 'permission-denied' ||
          normalized.code === 'audio-capture'
        ) {
          throw normalized;
        }
        lastError = normalized;
      }

      if (attempt < attempts - 1) {
        await this.speak(sorryMessage, { interrupt: true });
      }
    }

    throw (
      lastError ??
      new TalkieError('no-match', 'The answer did not match yes or no.')
    );
  }

  /**
   * Registers a voice command. Registering the same name replaces the existing
   * command in place. Returns an unregister function.
   */
  registerCommand(command: TalkieCommand): () => void {
    const compiled = compileCommand(command);
    const index = this.commands.findIndex(
      (entry) => entry.command.name === command.name,
    );
    if (index >= 0) {
      this.commands[index] = compiled;
    } else {
      this.commands.push(compiled);
    }
    return () => {
      const currentIndex = this.commands.indexOf(compiled);
      if (currentIndex >= 0) this.commands.splice(currentIndex, 1);
    };
  }

  /** Registered commands in matching order. */
  getCommands(): TalkieCommand[] {
    return this.commands.map((entry) => entry.command);
  }

  /**
   * Matches a transcript against registered commands and runs the first match.
   * Returns `null` when nothing matches.
   */
  async dispatch(input: string): Promise<CommandResult | null> {
    const text = typeof input === 'string' ? input.trim() : '';
    if (!text) return null;

    for (const entry of [...this.commands]) {
      const result = entry.matcher(text);
      if (!result.matched) continue;
      const value = await entry.command.handler(text, result.match, this);
      return { command: entry.command, match: result.match, result: value };
    }
    return null;
  }

  /**
   * Like `dispatch()`, but speaks the handler's string result (or the command's
   * `speak` function). Speaks the configured sorry message when no command
   * matches. Pass `{ speak: false }` to stay silent.
   */
  async handle(
    input: string,
    options: { speak?: boolean } = {},
  ): Promise<CommandResult | null> {
    const result = await this.dispatch(input);
    const shouldSpeak = options.speak !== false;

    if (!result) {
      if (shouldSpeak) {
        await this.speak(this.options.sorryMessage, { interrupt: true });
      }
      return null;
    }

    if (!shouldSpeak || result.command.speak === false) return result;

    let spoken: string | undefined;
    if (typeof result.command.speak === 'function') {
      const value = result.command.speak(result.result);
      if (typeof value === 'string') spoken = value;
    } else if (typeof result.result === 'string') {
      spoken = result.result;
    }

    if (spoken && spoken.trim()) {
      await this.speak(spoken.trim(), { interrupt: true });
    }
    return result;
  }

  /** Subscribes to a Talkie event. Returns an unsubscribe function. */
  on<K extends keyof TalkieEvents>(
    event: K,
    listener: (payload: TalkieEvents[K]) => void,
  ): () => void {
    return this.events.on(event, listener);
  }

  /** Subscribes once to a Talkie event. */
  once<K extends keyof TalkieEvents>(
    event: K,
    listener: (payload: TalkieEvents[K]) => void,
  ): () => void {
    return this.events.once(event, listener);
  }

  /** Unsubscribes an event listener. */
  off<K extends keyof TalkieEvents>(
    event: K,
    listener: (payload: TalkieEvents[K]) => void,
  ): void {
    this.events.off(event, listener);
  }

  /** Stops speech/recognition, detaches browser listeners, and clears state. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    const synth = getSpeechSynthesis();
    if (synth) {
      try {
        synth.removeEventListener('voiceschanged', this.onVoicesChanged);
      } catch {
        // Ignore.
      }
    }

    this.synthesis.destroy();
    this.recognition.destroy();
    this.commands = [];
    this.events.clear();
  }

  private forwardEngineEvents(): void {
    this.synthesis.events.on('state', () => this.emitState());
    this.synthesis.events.on('start', (payload) =>
      this.events.emit('speakstart', payload),
    );
    this.synthesis.events.on('end', (payload) =>
      this.events.emit('speakend', payload),
    );
    this.synthesis.events.on('boundary', (payload) =>
      this.events.emit('speechboundary', payload),
    );
    this.synthesis.events.on('error', (error) =>
      this.events.emit('speakerror', error),
    );

    this.recognition.events.on('start', () => {
      this.events.emit('listenstart', undefined);
      this.emitState();
    });
    this.recognition.events.on('end', () => {
      this.events.emit('listenend', undefined);
      this.emitState();
    });
    this.recognition.events.on('interim', (result) =>
      this.events.emit('interim', result),
    );
    this.recognition.events.on('result', (result) =>
      this.events.emit('result', result),
    );
    this.recognition.events.on('error', (error) =>
      this.events.emit('recognitionerror', error),
    );
  }

  private emitState(): void {
    this.events.emit('statechange', this.state);
  }

  private applyVoices(voices: SpeechSynthesisVoice[]): void {
    if (voices.length === 0) return;
    if (sameVoiceList(voices, this.voices)) return;
    this.voices = voices;
    this.events.emit('voiceschanged', voices);
  }

  private readVoices(): SpeechSynthesisVoice[] {
    let live: SpeechSynthesisVoice[] = [];
    try {
      live = getSpeechSynthesis()?.getVoices() ?? [];
    } catch {
      live = [];
    }
    if (live.length > 0) this.applyVoices(live);
    return live.length > 0 ? live : this.voices;
  }
}

/** Factory helper for vanilla JS and dependency-injection friendly code. */
export function createTalkie(options?: TalkieOptions): Talkie {
  return new Talkie(options);
}
