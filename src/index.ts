/**
 * TalkieJS core — framework-agnostic voice I/O for the web.
 *
 * @example
 * ```ts
 * import { Talkie } from 'talkiejs';
 * const talkie = new Talkie();
 * await talkie.speak('Hello!');
 * ```
 */
export { Talkie, createTalkie } from './core/Talkie';
export type { TalkieOptions, TalkieCommand } from './core/types';
export type {
  AskOptions,
  BoundaryDetail,
  CommandResult,
  ConfirmOptions,
  ListenOptions,
  RecognitionAlternative,
  RecognitionResult,
  RecognitionSession,
  SpeakOptions,
  SpeechConfig,
  SupportLevel,
  TalkieEvents,
  TalkieState,
  TalkieSupport,
  VoiceInput,
  VoicePreference,
} from './core/types';
export type { TalkieErrorCode } from './core/errors';
export { TalkieError, TALKIE_ERROR_MESSAGES, toTalkieError } from './core/errors';
export { Emitter } from './core/emitter';
export type { Listener } from './core/emitter';
export {
  getBrowserName,
  getSpeechRecognitionCtor,
  getSpeechSynthesis,
  getSupport,
  getUserAgent,
  hasMicrophoneApi,
  isBrowser,
  isChromium,
  isFirefox,
  isIOS,
  isSafari,
  isSecureContext,
} from './core/env';
export {
  splitText,
  normalizeText,
  includesPhrase,
  matchYesNo,
  escapeRegExp,
} from './core/text';
export {
  getCachedVoices,
  getVoiceKey,
  getVoiceLabel,
  groupVoicesByLanguage,
  isSpeechSynthesisVoice,
  languageMatches,
  loadVoices,
  resolveVoice,
} from './core/voices';
export { compileCommand, defineCommand } from './core/commands';
export type { CommandMatch, CompiledCommand } from './core/commands';
export {
  DEFAULT_CHUNK_LENGTH,
  DEFAULT_LANG,
  DEFAULT_LISTEN_TIMEOUT,
  DEFAULT_NO_WORDS,
  DEFAULT_SORRY_MESSAGE,
  DEFAULT_VOICES_TIMEOUT,
  DEFAULT_YES_WORDS,
} from './core/constants';
