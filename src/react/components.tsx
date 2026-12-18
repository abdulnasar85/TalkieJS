import {
  useMemo,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { toTalkieError, type TalkieError } from '../core/errors';
import type {
  ListenOptions,
  RecognitionResult,
  SpeakOptions,
  VoiceInput,
} from '../core/types';
import {
  getVoiceKey,
  getVoiceLabel,
  groupVoicesByLanguage,
  resolveVoice,
} from '../core/voices';
import { useSpeak, useSpeechRecognition } from './hooks';

export interface SpeakButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onClick' | 'children' | 'type' | 'onError'
  > {
  /** Text to speak. */
  text: string;
  /** Per-utterance synthesis options. */
  speakOptions?: SpeakOptions;
  /** Clicking while speaking cancels instead of queueing. Defaults to true. */
  stopWhileSpeaking?: boolean;
  /** Called when the button starts speaking. */
  onSpeak?: () => void;
  /** Called for non-cancellation speech errors. */
  onError?: (error: TalkieError) => void;
  children?: ReactNode;
  /** Label shown while speaking (used when `children` is omitted). */
  speakingChildren?: ReactNode;
  type?: 'button' | 'submit' | 'reset';
}

/**
 * Accessible button that speaks `text` and cancels when clicked while speaking.
 * Renders "Speak" / "Stop" by default; pass `children` to customize.
 */
export function SpeakButton({
  text,
  speakOptions,
  stopWhileSpeaking = true,
  onSpeak,
  onError,
  children,
  speakingChildren,
  disabled,
  type = 'button',
  title,
  ...rest
}: SpeakButtonProps) {
  const { speak, cancel, speaking, supported } = useSpeak();
  const empty = text.trim().length === 0;

  const handleClick = async () => {
    if (!supported || empty) return;
    if (speaking && stopWhileSpeaking) {
      cancel();
      return;
    }
    onSpeak?.();
    try {
      await speak(text, { interrupt: true, ...speakOptions });
    } catch (cause) {
      const error = toTalkieError(cause);
      if (!error.isAbort) onError?.(error);
    }
  };

  const content =
    children ??
    (speaking && stopWhileSpeaking
      ? (speakingChildren ?? 'Stop')
      : 'Speak');

  return (
    <button
      {...rest}
      type={type}
      onClick={() => void handleClick()}
      disabled={disabled || !supported || empty}
      aria-pressed={speaking}
      title={
        title ??
        (supported
          ? undefined
          : 'Speech synthesis is not supported in this browser')
      }
    >
      {content}
    </button>
  );
}

export interface MicButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onClick' | 'children' | 'type' | 'onError'
  > {
  /** Called with each final recognition result. */
  onResult?: (result: RecognitionResult) => void;
  /** Called with interim results while the user speaks. */
  onInterim?: (result: RecognitionResult) => void;
  /** Called with normalized recognition errors. */
  onError?: (error: TalkieError) => void;
  /** Recognition options applied to the session started by this button. */
  listenOptions?: ListenOptions;
  /** Clicking while listening stops the session. Defaults to true. */
  stopWhileListening?: boolean;
  children?: ReactNode;
  /** Label shown while listening (used when `children` is omitted). */
  listeningChildren?: ReactNode;
  type?: 'button' | 'submit' | 'reset';
}

/**
 * Accessible microphone toggle. Uses one-shot recognition by default (pass
 * `listenOptions={{ continuous: true }}` to keep listening).
 */
export function MicButton({
  onResult,
  onInterim,
  onError,
  listenOptions,
  stopWhileListening = true,
  children,
  listeningChildren,
  disabled,
  type = 'button',
  title,
  ...rest
}: MicButtonProps) {
  const { listening, supported, start, stop } = useSpeechRecognition();

  const handleClick = () => {
    if (!supported) return;
    if (listening) {
      if (stopWhileListening) stop();
      return;
    }
    start({
      ...listenOptions,
      onInterim: (result) => {
        listenOptions?.onInterim?.(result);
        onInterim?.(result);
      },
      onFinal: (result) => {
        listenOptions?.onFinal?.(result);
        onResult?.(result);
      },
      onError: (error) => {
        listenOptions?.onError?.(error);
        onError?.(error);
      },
    });
  };

  const content =
    children ??
    (listening ? (listeningChildren ?? 'Stop listening') : 'Listen');

  return (
    <button
      {...rest}
      type={type}
      onClick={handleClick}
      disabled={disabled || !supported}
      aria-pressed={listening}
      title={
        title ??
        (supported
          ? undefined
          : 'Speech recognition is not supported in this browser')
      }
    >
      {content}
    </button>
  );
}

export interface VoicePickerProps
  extends Omit<
    SelectHTMLAttributes<HTMLSelectElement>,
    'onChange' | 'value' | 'children'
  > {
  /** Controlled voice preference. When omitted, uses and updates the Talkie option. */
  value?: VoiceInput;
  onVoiceChange?: (voice: SpeechSynthesisVoice | null) => void;
  /** Include the "Auto (browser default)" option. Defaults to true. */
  includeAuto?: boolean;
  /** Group options by language. Defaults to true. */
  groupByLanguage?: boolean;
  filter?: (voice: SpeechSynthesisVoice) => boolean;
  autoLabel?: string;
}

/**
 * Select control for voices. Shows loading/unsupported states and labels
 * on-device vs. network voices.
 */
export function VoicePicker({
  value,
  onVoiceChange,
  includeAuto = true,
  groupByLanguage = true,
  filter,
  autoLabel = 'Auto (browser default)',
  disabled,
  'aria-label': ariaLabel,
  ...rest
}: VoicePickerProps) {
  const { voices, voicesLoading, supported, voice, setVoice, options } =
    useSpeak();

  const current = value !== undefined ? value : voice;
  const available = useMemo(
    () => (filter ? voices.filter(filter) : voices),
    [voices, filter],
  );

  const resolved = current
    ? resolveVoice(current, voices, options.lang)
    : null;
  const selectedKey = current ? (resolved?.voiceURI ?? getVoiceKey(current)) : '';

  const groups = useMemo(
    () => groupVoicesByLanguage(available),
    [available],
  );

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextKey = event.target.value;
    const selected =
      available.find((candidate) => candidate.voiceURI === nextKey) ?? null;
    if (value === undefined) setVoice(selected ?? undefined);
    onVoiceChange?.(selected);
  };

  const placeholder = voicesLoading
    ? 'Loading voices…'
    : !supported
      ? 'Speech synthesis unavailable'
      : available.length === 0
        ? 'No voices available'
        : null;

  return (
    <select
      {...rest}
      aria-label={ariaLabel ?? 'Voice'}
      value={selectedKey}
      onChange={handleChange}
      disabled={
        disabled || !supported || voicesLoading || available.length === 0
      }
    >
      {placeholder !== null ? (
        <option value="">{placeholder}</option>
      ) : groupByLanguage ? (
        <>
          {includeAuto ? <option value="">{autoLabel}</option> : null}
          {groups.map((group) => (
            <optgroup key={group.lang} label={group.lang}>
              {group.voices.map((candidate) => (
                <option key={candidate.voiceURI} value={candidate.voiceURI}>
                  {getVoiceLabel(candidate)}
                </option>
              ))}
            </optgroup>
          ))}
        </>
      ) : (
        <>
          {includeAuto ? <option value="">{autoLabel}</option> : null}
          {available.map((candidate) => (
            <option key={candidate.voiceURI} value={candidate.voiceURI}>
              {getVoiceLabel(candidate)}
            </option>
          ))}
        </>
      )}
    </select>
  );
}
