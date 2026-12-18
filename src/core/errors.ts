export type TalkieErrorCode =
  | 'unsupported'
  | 'interrupted'
  | 'aborted'
  | 'timeout'
  | 'permission-denied'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'language-not-supported'
  | 'speech-error'
  | 'no-match'
  | 'unknown';

const MESSAGES: Record<TalkieErrorCode, string> = {
  unsupported: 'This feature is not supported in the current environment.',
  interrupted: 'Speech was interrupted.',
  aborted: 'The operation was aborted.',
  timeout: 'The operation timed out.',
  'permission-denied':
    'Microphone access was denied. Allow microphone access and try again.',
  'no-speech': 'No speech was detected.',
  'audio-capture': 'No microphone was found or it could not be started.',
  network: 'A network error interrupted speech recognition.',
  'language-not-supported': 'The requested language is not supported.',
  'speech-error': 'Speech synthesis failed.',
  'no-match': 'The answer did not match the expected options.',
  unknown: 'An unknown voice error occurred.',
};

/**
 * Normalized error thrown by TalkieJS. `code` is stable and safe to branch on.
 */
export class TalkieError extends Error {
  readonly code: TalkieErrorCode;

  constructor(
    code: TalkieErrorCode,
    message?: string,
    options?: { cause?: unknown },
  ) {
    super(message ?? MESSAGES[code], options);
    this.name = 'TalkieError';
    this.code = code;
  }

  /** True when the operation ended because it was cancelled or aborted. */
  get isAbort(): boolean {
    return this.code === 'aborted' || this.code === 'interrupted';
  }
}

export function toTalkieError(value: unknown): TalkieError {
  if (value instanceof TalkieError) return value;
  if (value instanceof Error) {
    return new TalkieError('unknown', value.message, { cause: value });
  }
  return new TalkieError('unknown', String(value));
}

export { MESSAGES as TALKIE_ERROR_MESSAGES };
