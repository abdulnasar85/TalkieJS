/**
 * TalkieJS React bindings: provider, hooks, and accessible components.
 *
 * @example
 * ```tsx
 * import { TalkieProvider, useSpeak } from 'talkiejs/react';
 * ```
 */
export * from '../index';

export { TalkieContext, TalkieProvider, useTalkie } from './context';
export type { TalkieProviderProps } from './context';

export {
  useSpeak,
  useSpeechRecognition,
  useSpeechSynthesis,
  useTalkieEvent,
  useTalkieOptions,
  useTalkieState,
  useVoices,
} from './hooks';
export type {
  UseSpeakResult,
  UseSpeechRecognitionResult,
  UseVoicesResult,
} from './hooks';

export { MicButton, SpeakButton, VoicePicker } from './components';
export type {
  MicButtonProps,
  SpeakButtonProps,
  VoicePickerProps,
} from './components';
