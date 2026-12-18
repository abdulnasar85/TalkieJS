import { DEFAULT_CHUNK_LENGTH, DEFAULT_LANG } from './constants';
import { Emitter } from './emitter';
import { isChromium, getSpeechSynthesis } from './env';
import { TalkieError, type TalkieErrorCode } from './errors';
import { splitText } from './text';
import type {
  BoundaryDetail,
  SpeakOptions,
  SpeechConfig,
  VoiceInput,
} from './types';
import { clamp } from './utils';
import { resolveVoice } from './voices';

export type SynthesisState = 'idle' | 'speaking' | 'paused';

export interface SpeechEngineEvents extends Record<string, unknown> {
  state: SynthesisState;
  start: { text: string };
  end: { text: string };
  error: TalkieError;
  boundary: BoundaryDetail;
}

export interface SpeechEngineConfig extends SpeechConfig {
  lang?: string;
  chunkLength?: number;
}

export interface SpeechEngineOptions {
  getVoices: () => SpeechSynthesisVoice[];
  getDefaults: () => SpeechEngineConfig;
}

interface SpeechJob {
  text: string;
  options: SpeakOptions;
  chunks: string[];
  index: number;
  resolve: () => void;
  reject: (error: TalkieError) => void;
  settled: boolean;
  started: boolean;
  utterance: SpeechSynthesisUtterance | null;
}

/**
 * Chrome's speech engine silently pauses long utterances after roughly
 * 15 seconds. Calling `resume()` periodically while speaking keeps it alive.
 */
const CHROMIUM_KEEPALIVE_MS = 9000;

function mapSpeechError(raw: string): { code: TalkieErrorCode; message: string } {
  switch (raw) {
    case 'canceled':
    case 'interrupted':
      return { code: 'interrupted', message: 'Speech was interrupted.' };
    case 'not-allowed':
      return {
        code: 'permission-denied',
        message: 'The browser blocked speech synthesis.',
      };
    case 'language-unavailable':
    case 'voice-unavailable':
      return {
        code: 'language-not-supported',
        message: `The selected voice or language is unavailable (${raw}).`,
      };
    case 'network':
      return {
        code: 'speech-error',
        message: 'A network voice could not be reached.',
      };
    default:
      return {
        code: 'speech-error',
        message: `Speech synthesis failed${raw ? `: ${raw}` : ''}.`,
      };
  }
}

function invoke(callback: (() => void) | undefined, label: string): void {
  if (!callback) return;
  try {
    callback();
  } catch (error) {
    console.error(`[TalkieJS] ${label} callback failed`, error);
  }
}

/**
 * Robust wrapper around `window.speechSynthesis`:
 * - queues utterances and resolves a promise when each finishes,
 * - splits long text into chunks,
 * - works around Chrome's long-utterance stall,
 * - normalizes errors and cancellation,
 * - is safe to construct during server rendering.
 */
export class SpeechEngine {
  readonly events = new Emitter<SpeechEngineEvents>();

  private readonly synth: SpeechSynthesis | null;
  private readonly config: SpeechEngineOptions;
  private readonly queue: SpeechJob[] = [];
  private active: SpeechJob | null = null;
  private current: SynthesisState = 'idle';
  private keepAlive: ReturnType<typeof setInterval> | null = null;

  constructor(config: SpeechEngineOptions) {
    this.config = config;
    this.synth = getSpeechSynthesis();
  }

  get supported(): boolean {
    return this.synth !== null;
  }

  get state(): SynthesisState {
    return this.current;
  }

  get isSpeaking(): boolean {
    return this.current === 'speaking';
  }

  get isPaused(): boolean {
    return this.current === 'paused';
  }

  /**
   * Speaks `text`. Queues behind current speech unless `interrupt` is true.
   * Resolves when this utterance completes; rejects with a TalkieError when
   * it fails or is cancelled.
   */
  speak(text: string, options: SpeakOptions = {}): Promise<void> {
    if (!this.synth) {
      return Promise.reject(
        new TalkieError(
          'unsupported',
          'Speech synthesis is not supported in this environment.',
        ),
      );
    }

    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) return Promise.resolve();

    if (options.interrupt) {
      this.cancel(new TalkieError('interrupted', 'Speech was interrupted.'));
    }

    const chunkLength =
      this.config.getDefaults().chunkLength ?? DEFAULT_CHUNK_LENGTH;
    const chunks = splitText(clean, chunkLength);
    if (chunks.length === 0) return Promise.resolve();

    return new Promise<void>((resolve, reject) => {
      this.queue.push({
        text: clean,
        options,
        chunks,
        index: 0,
        resolve,
        reject,
        settled: false,
        started: false,
        utterance: null,
      });
      this.pump();
    });
  }

  /** Stops current speech and rejects queued promises. */
  cancel(
    reason: TalkieError = new TalkieError('interrupted', 'Speech was cancelled.'),
  ): void {
    const active = this.active;
    const pending = this.queue.splice(0);
    this.active = null;
    this.stopKeepAlive();

    if (active) this.detachUtterance(active);

    if (active || pending.length > 0) {
      const synth = this.synth;
      if (synth) {
        try {
          synth.cancel();
        } catch {
          // Ignore engines that throw while cancelling.
        }
        try {
          // Chrome can remain paused after cancel(); resuming clears the state.
          if (synth.paused) synth.resume();
        } catch {
          // Ignore.
        }
      }
    }

    this.setState('idle');

    if (active && !active.settled) {
      active.settled = true;
      active.reject(reason);
    }
    for (const job of pending) {
      if (!job.settled) {
        job.settled = true;
        job.reject(reason);
      }
    }
  }

  pause(): boolean {
    if (!this.synth || this.current !== 'speaking' || !this.active) return false;
    try {
      this.synth.pause();
    } catch {
      return false;
    }
    this.setState('paused');
    return true;
  }

  resume(): boolean {
    if (!this.synth || this.current !== 'paused' || !this.active) return false;
    try {
      this.synth.resume();
    } catch {
      return false;
    }
    this.setState('speaking');
    return true;
  }

  destroy(): void {
    this.cancel(new TalkieError('aborted', 'TalkieJS was destroyed.'));
    this.stopKeepAlive();
    this.events.clear();
  }

  private setState(next: SynthesisState): void {
    if (this.current === next) return;
    this.current = next;
    this.events.emit('state', next);
  }

  private pump(): void {
    if (this.active || this.queue.length === 0 || !this.synth) return;
    const job = this.queue.shift();
    if (!job) return;
    this.active = job;
    this.speakChunk(job);
  }

  private speakChunk(job: SpeechJob): void {
    if (job.settled || this.active !== job) return;

    if (job.index >= job.chunks.length) {
      this.finishJob(job);
      return;
    }

    const synth = this.synth;
    if (!synth) {
      this.finishJob(
        job,
        new TalkieError(
          'unsupported',
          'Speech synthesis is not supported in this environment.',
        ),
      );
      return;
    }

    const chunk = job.chunks[job.index];
    job.index += 1;
    if (chunk === undefined) {
      this.finishJob(job);
      return;
    }

    let utterance: SpeechSynthesisUtterance;
    try {
      utterance = new SpeechSynthesisUtterance(chunk);
    } catch (cause) {
      this.finishJob(
        job,
        new TalkieError('speech-error', 'Could not create a speech utterance.', {
          cause,
        }),
      );
      return;
    }

    const defaults = this.config.getDefaults();
    const options = job.options;
    const lang = options.lang ?? defaults.lang ?? DEFAULT_LANG;

    utterance.lang = lang;
    utterance.rate = clamp(options.rate ?? defaults.rate ?? 1, 0.1, 10);
    utterance.pitch = clamp(options.pitch ?? defaults.pitch ?? 1, 0, 2);
    utterance.volume = clamp(options.volume ?? defaults.volume ?? 1, 0, 1);

    const voicePreference: VoiceInput =
      options.voice !== undefined ? options.voice : defaults.voice;
    const voice = resolveVoice(voicePreference, this.config.getVoices(), lang);
    if (voice) utterance.voice = voice;

    job.utterance = utterance;
    this.setState('speaking');

    utterance.onstart = () => {
      if (job.settled || this.active !== job || job.utterance !== utterance) {
        return;
      }
      this.startKeepAlive();
      if (!job.started) {
        job.started = true;
        invoke(job.options.onStart, 'onStart');
        this.events.emit('start', { text: job.text });
      }
    };

    utterance.onboundary = (event: SpeechSynthesisEvent) => {
      if (job.settled || this.active !== job || job.utterance !== utterance) {
        return;
      }
      try {
        job.options.onBoundary?.(event);
      } catch (error) {
        console.error('[TalkieJS] onBoundary callback failed', error);
      }
      this.events.emit('boundary', {
        text: job.text,
        chunk,
        charIndex: event.charIndex ?? 0,
        charLength: event.charLength ?? 0,
        elapsedTime: event.elapsedTime ?? 0,
        name: event.name ?? '',
      });
    };

    utterance.onend = () => {
      if (job.settled || this.active !== job || job.utterance !== utterance) {
        return;
      }
      this.detachUtterance(job, utterance);
      if (job.index >= job.chunks.length) {
        this.finishJob(job);
      } else {
        this.speakChunk(job);
      }
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      if (job.settled || this.active !== job || job.utterance !== utterance) {
        return;
      }
      const raw = String(event.error ?? 'unknown');
      const { code, message } = mapSpeechError(raw);
      this.detachUtterance(job, utterance);
      this.finishJob(job, new TalkieError(code, message, { cause: event }));
    };

    try {
      synth.speak(utterance);
    } catch (cause) {
      this.detachUtterance(job, utterance);
      this.finishJob(
        job,
        new TalkieError('speech-error', 'Speech synthesis could not start.', {
          cause,
        }),
      );
    }
  }

  private detachUtterance(
    job: SpeechJob,
    expected?: SpeechSynthesisUtterance,
  ): void {
    const utterance = job.utterance;
    if (!utterance) return;
    if (expected && utterance !== expected) return;
    utterance.onstart = null;
    utterance.onboundary = null;
    utterance.onend = null;
    utterance.onerror = null;
    job.utterance = null;
  }

  private finishJob(job: SpeechJob, error?: TalkieError): void {
    if (job.settled) return;
    job.settled = true;
    this.detachUtterance(job);
    if (this.active === job) this.active = null;
    this.stopKeepAlive();

    if (error) {
      this.setState('idle');
      this.safeCallback(() => job.options.onError?.(error), 'onError');
      this.events.emit('error', error);
      job.reject(error);
    } else {
      if (this.queue.length === 0) this.setState('idle');
      this.safeCallback(() => job.options.onEnd?.(), 'onEnd');
      this.events.emit('end', { text: job.text });
      job.resolve();
    }

    this.pump();
  }

  private safeCallback(callback: () => void, label: string): void {
    try {
      callback();
    } catch (error) {
      console.error(`[TalkieJS] ${label} callback failed`, error);
    }
  }

  private startKeepAlive(): void {
    if (this.keepAlive !== null || !isChromium()) return;
    this.keepAlive = setInterval(() => {
      const synth = this.synth;
      if (!synth || this.current !== 'speaking') return;
      try {
        if (!synth.paused && synth.speaking) synth.resume();
      } catch {
        // Ignore transient engine errors.
      }
    }, CHROMIUM_KEEPALIVE_MS);
  }

  private stopKeepAlive(): void {
    if (this.keepAlive === null) return;
    clearInterval(this.keepAlive);
    this.keepAlive = null;
  }
}
