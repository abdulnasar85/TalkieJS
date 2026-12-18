/**
 * Public types for the framework-agnostic TalkieJS core.
 */

import type { TalkieError } from './errors';
import type { Talkie } from './Talkie';

export type TalkieState = 'idle' | 'speaking' | 'paused' | 'listening';

export type SupportLevel = 'full' | 'partial' | 'none';

export interface TalkieSupport {
  /** Web Speech synthesis (`window.speechSynthesis`) is available. */
  speechSynthesis: boolean;
  /** Web Speech recognition (`SpeechRecognition`/`webkitSpeechRecognition`) is available. */
  speechRecognition: boolean;
  /** `navigator.mediaDevices.getUserMedia` is available. */
  microphone: boolean;
  /** Page runs in a secure context (HTTPS or localhost). */
  secureContext: boolean;
  /** Number of voices reported by the browser at the time of the check. */
  voices: number;
  /** `full` when both synthesis and recognition are available. */
  level: SupportLevel;
  /** Human-readable caveats for the current environment. */
  notes: string[];
}

export interface VoicePreference {
  /** Voice name, e.g. `"Samantha"`. */
  name?: string;
  /** BCP-47 language tag, e.g. `"en-US"`. */
  lang?: string;
  /** `SpeechSynthesisVoice.voiceURI`. */
  uri?: string;
  /** Prefer the browser's default voice. */
  default?: boolean;
}

export type VoiceInput =
  | SpeechSynthesisVoice
  | VoicePreference
  | string
  | null
  | undefined;

export interface SpeechConfig {
  voice?: VoiceInput;
  lang?: string;
  /** 0.1 – 10. Defaults to 1. */
  rate?: number;
  /** 0 – 2. Defaults to 1. */
  pitch?: number;
  /** 0 – 1. Defaults to 1. */
  volume?: number;
}

export interface SpeakOptions extends SpeechConfig {
  /**
   * Stop speech that is already playing before speaking. Defaults to `false`,
   * matching the Web Speech API's queueing behaviour.
   */
  interrupt?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: TalkieError) => void;
  onBoundary?: (event: SpeechSynthesisEvent) => void;
}

export interface TalkieOptions extends SpeechConfig {
  /** Default recognition language. Defaults to `"en-US"`. */
  lang?: string;
  /** Keep listening across browser `end` events. Defaults to `false`. */
  continuous?: boolean;
  /** Emit interim recognition results. Defaults to `true`. */
  interimResults?: boolean;
  /** Number of recognition alternatives. Defaults to `1`. */
  maxAlternatives?: number;
  /** Restart a continuous session when the browser ends it. Defaults to `true`. */
  autoRestart?: boolean;
  /** Words that count as "yes" for `confirm()`. */
  yesWords?: string[];
  /** Words that count as "no" for `confirm()`. */
  noWords?: string[];
  /** Spoken when an answer cannot be understood. */
  sorryMessage?: string;
  /** How long to wait for asynchronous voice loading, in ms. Defaults to 1500. */
  voicesTimeout?: number;
  /** Maximum characters per synthesized chunk. Defaults to 220. */
  chunkLength?: number;
}

export interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface RecognitionResult {
  transcript: string;
  confidence: number;
  alternatives: RecognitionAlternative[];
  isFinal: boolean;
}

export interface ListenOptions {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
  maxAlternatives?: number;
  /** Restart a continuous session when the browser ends it. Defaults to `true`. */
  autoRestart?: boolean;
  /** One-shot timeout in ms. Defaults to 10s for `listen()`, unset for sessions. */
  timeout?: number;
  onInterim?: (result: RecognitionResult) => void;
  onFinal?: (result: RecognitionResult) => void;
  onError?: (error: TalkieError) => void;
  onEnd?: () => void;
}

export interface RecognitionSession {
  readonly active: boolean;
  stop(): void;
  abort(): void;
}

export interface AskOptions {
  /** Speak the question before listening. Defaults to `true`. */
  speak?: boolean;
  /** Options for the spoken question. */
  speech?: SpeakOptions;
  /** Options for the recognition turn. */
  listen?: ListenOptions;
  /** Shorthand for `listen.timeout`. */
  timeout?: number;
}

export interface ConfirmOptions extends AskOptions {
  yesWords?: string[];
  noWords?: string[];
  /** How many times to ask again after an unrecognised answer. Defaults to 2. */
  attempts?: number;
  /** Spoken after an unrecognised answer. */
  sorryMessage?: string;
}

export interface TalkieCommand {
  /** Unique command name. Registering the same name replaces the previous command. */
  name: string;
  description?: string;
  /**
   * Match the recognized text. Strings are matched as case-insensitive words or
   * phrases; regular expressions are tested against the raw input. Omit to
   * create a catch-all command.
   */
  patterns?: Array<string | RegExp> | ((input: string) => boolean);
  /** Executes the command. Return a string to have Talkie speak the response. */
  handler: (
    input: string,
    match: RegExpExecArray | null,
    talkie: Talkie,
  ) => unknown | Promise<unknown>;
  /**
   * `true` (default) speaks string results, `false` stays silent, and a
   * function can build the spoken response from the handler result.
   */
  speak?: boolean | ((result: unknown) => string | undefined | null | void);
}

export interface CommandResult {
  command: TalkieCommand;
  match: RegExpExecArray | null;
  result: unknown;
}

export interface BoundaryDetail {
  text: string;
  chunk: string;
  charIndex: number;
  charLength: number;
  elapsedTime: number;
  name: string;
}

export interface TalkieEvents extends Record<string, unknown> {
  statechange: TalkieState;
  voiceschanged: SpeechSynthesisVoice[];
  optionschange: Readonly<TalkieOptions>;
  speakstart: { text: string };
  speakend: { text: string };
  speakerror: TalkieError;
  speechboundary: BoundaryDetail;
  listenstart: void;
  listenend: void;
  interim: RecognitionResult;
  result: RecognitionResult;
  recognitionerror: TalkieError;
}
