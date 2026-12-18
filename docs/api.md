# TalkieJS API reference

Two entry points:

```ts
import { Talkie, defineCommand /*, … */ } from 'talkiejs';        // core
import { TalkieProvider, useSpeak /*, … */ } from 'talkiejs/react'; // React (+ re-exports core)
```

- [Core: `Talkie`](#core-talkie)
- [Options](#options)
- [Speech synthesis](#speech-synthesis)
- [Speech recognition](#speech-recognition)
- [Conversation helpers](#conversation-helpers)
- [Commands and voice → API routing](#commands-and-voice--api-routing)
- [Events](#events)
- [Errors](#errors)
- [Voice helpers](#voice-helpers)
- [Text helpers](#text-helpers)
- [Environment helpers](#environment-helpers)
- [Constants](#constants)
- [React API](#react-api)

## Core: `Talkie`

```ts
import { Talkie, createTalkie } from 'talkiejs';

const talkie = new Talkie({ lang: 'en-US' });
// createTalkie(options) is an alias for `new Talkie(options)`.
```

`Talkie` is safe to construct during server rendering: the constructor does not
touch `window` when it is absent. In a browser it immediately starts loading
voices and subscribes to `voiceschanged`.

### Static members

| Member | Description |
| --- | --- |
| `Talkie.version` | `'2.0.0'`. |
| `Talkie.isSupported()` | `true` when speech synthesis **or** speech recognition exists in the current environment. Returns `false` on the server. |

### Instance properties

| Property | Type | Description |
| --- | --- | --- |
| `support` | `TalkieSupport` | Live capability report (recomputed on each read). See [`getSupport()`](#environment-helpers). |
| `isSupported` | `boolean` | Same as `Talkie.isSupported()`. |
| `state` | `'idle' \| 'speaking' \| 'paused' \| 'listening'` | `'listening'` takes precedence while a recognition session is active; otherwise the synthesis state. |
| `events` | `Emitter<TalkieEvents>` | Low-level emitter. Prefer `on()` / `once()` / `off()`. |

### Methods

| Method | Signature | Description |
| --- | --- | --- |
| `ready` | `ready(timeout?: number): Promise<this>` | Resolves once the browser's voice list has loaded (or the timeout elapses). Default timeout: `voicesTimeout` (1500 ms). |
| `loadVoices` | `loadVoices(timeout?: number): Promise<SpeechSynthesisVoice[]>` | Reloads voices, emits `voiceschanged` only when the list actually changed, and returns the current list. Returns `[]` after `destroy()`. |
| `getVoices` | `getVoices(): SpeechSynthesisVoice[]` | Returns a copy of the known voices, refreshing from the browser when possible. |
| `getOptions` | `getOptions(): Readonly<TalkieOptions>` | Stable snapshot of resolved options. |
| `configure` | `configure(partial: Partial<TalkieOptions>): void` | Merges options, resolves defaults, and emits `optionschange` only if the resolved snapshot changed. |
| `setVoice` | `setVoice(voice: VoiceInput): void` | Shorthand for `configure({ voice })`. Accepts a voice object, name, URI, or preference object. |
| `speak` | `speak(text: string, options?: SpeakOptions): Promise<void>` | Speaks text. See [Speech synthesis](#speech-synthesis). |
| `cancel` | `cancel(): void` | Stops current speech and rejects current + queued `speak()` promises with `interrupted`. |
| `pause` | `pause(): boolean` | Pauses active speech. Returns `false` when nothing is speaking or the engine refuses. |
| `resume` | `resume(): boolean` | Resumes paused speech. Returns `false` when not paused. |
| `stop` | `stop(): void` | Cancels speech **and** stops recognition. |
| `startListening` | `startListening(options?: ListenOptions): RecognitionSession` | Starts a streaming session (aborts any active one first). |
| `stopListening` | `stopListening(): void` | Gracefully stops the active recognition session (keeps a pending final result). |
| `abortListening` | `abortListening(): void` | Immediately aborts recognition and discards pending results. |
| `listen` | `listen(options?: ListenOptions): Promise<RecognitionResult>` | One-shot recognition; resolves with the first final result. |
| `ask` | `ask(question: string, options?: AskOptions): Promise<string>` | Speaks a question (optional) then returns the recognized transcript. |
| `confirm` | `confirm(question: string, options?: ConfirmOptions): Promise<boolean>` | Yes/no question with retries. |
| `registerCommand` | `registerCommand(command: TalkieCommand): () => void` | Registers/replaces a command. Returns an unregister function. |
| `getCommands` | `getCommands(): TalkieCommand[]` | Registered commands in matching order. |
| `dispatch` | `dispatch(input: string): Promise<CommandResult \| null>` | Runs the first matching command handler. Returns `null` when nothing matches. |
| `handle` | `handle(input: string, options?: { speak?: boolean }): Promise<CommandResult \| null>` | `dispatch()` plus speaking the string result (or `command.speak`). Speaks `sorryMessage` when nothing matches and `speak !== false`. |
| `on` | `on(event, listener): () => void` | Subscribe to an event; returns an unsubscribe function. |
| `once` | `once(event, listener): () => void` | Subscribe once. |
| `off` | `off(event, listener): void` | Unsubscribe a listener. |
| `destroy` | `destroy(): void` | Cancels speech and recognition, removes browser listeners, unregisters all commands, and clears event listeners. Call it when you are finished with the instance. |

## Options

All options are optional.

```ts
interface TalkieOptions {
  lang?: string;                 // default 'en-US'
  voice?: VoiceInput;            // default: auto (resolveVoice fallback)
  rate?: number;                 // default 1 (clamped 0.1 – 10)
  pitch?: number;                // default 1 (clamped 0 – 2)
  volume?: number;               // default 1 (clamped 0 – 1)
  continuous?: boolean;          // default false
  interimResults?: boolean;      // default true
  maxAlternatives?: number;      // default 1
  autoRestart?: boolean;         // default true
  yesWords?: string[];           // default DEFAULT_YES_WORDS
  noWords?: string[];            // default DEFAULT_NO_WORDS
  sorryMessage?: string;         // default 'Sorry, I could not understand what you said.'
  voicesTimeout?: number;        // default 1500 (ms)
  chunkLength?: number;          // default 220 (characters; minimum effective 40)
}
```

`VoiceInput` is `SpeechSynthesisVoice | VoicePreference | string | null | undefined`, where

```ts
interface VoicePreference {
  name?: string;
  lang?: string;
  uri?: string;
  default?: boolean;
}
```

`configure({ key: undefined })` resets that key to its default.

## Speech synthesis

```ts
await talkie.speak('Hello world', {
  voice: 'Samantha',      // name, URI, voice object, or preference
  lang: 'en-US',
  rate: 1.1,
  pitch: 1,
  volume: 1,
  interrupt: false,       // true: cancel current + queued speech first
  onStart: () => {},
  onBoundary: (event) => {}, // raw SpeechSynthesisEvent
  onEnd: () => {},
  onError: (error) => {},    // TalkieError
});
```

Behavior:

- Text is trimmed and whitespace is normalized; empty text resolves immediately.
- `interrupt: true` cancels anything playing or queued first (those promises
  reject with `interrupted`). By default `speak()` **queues** behind current
  speech, matching the Web Speech API, and resolves when its own text finishes.
- Long text is split into chunks via `splitText(text, chunkLength)` (effective
  minimum 40 characters). Chunks are spoken in order as one logical job.
- `speakstart` fires once when the first chunk starts; `speakend` fires once
  when all chunks finish. `speechboundary` fires for each browser boundary event
  on each chunk.
- On Chromium, a keep-alive calls `resume()` every 9 seconds while speaking to
  work around Chrome's long-utterance stall. Chunking limits the blast radius of
  engines that silently stop.
- `cancel()` rejects the active job and all queued jobs with `TalkieError`
  (`code: 'interrupted'`). Engine failures reject with mapped codes (see
  [Errors](#errors)) and fire `speakerror`.
- `cancel()` also calls `resume()` on the engine if it reports `paused`, which
  clears Chrome's paused-after-cancel state.

Voice resolution: the per-call `voice` option wins, otherwise the configured
`TalkieOptions.voice`, otherwise automatic selection using `lang`. See
[`resolveVoice()`](#voice-helpers).

## Speech recognition

### One-shot: `listen()`

```ts
const result = await talkie.listen({
  lang: 'en-US',
  interimResults: true,
  maxAlternatives: 1,
  timeout: 10_000,       // default 10 seconds for listen()
  onInterim: (r) => {},  // fires while speaking
  onFinal: (r) => {},
  onError: (e) => {},    // also notified as TalkieError
  onEnd: () => {},
});
console.log(result.transcript, result.confidence, result.alternatives);
```

- Resolves with the first final `RecognitionResult`.
- Rejects with a `TalkieError` when it times out, fails (for example
  `permission-denied`, `no-speech`, `audio-capture`, `network`), or ends without
  a final result.
- Timeout tracking belongs to the session; the one-shot default is
  `DEFAULT_LISTEN_TIMEOUT` (10 seconds).

### Streaming sessions: `startListening()`

```ts
const session = talkie.startListening({
  continuous: true,        // default false
  autoRestart: true,       // default true
  interimResults: true,
  timeout: 8000,           // applies only when not (continuous && autoRestart)
  onInterim: (result) => {},
  onFinal: (result) => {},
  onError: (error) => {},
  onEnd: () => {},
});

session.active;  // boolean
session.stop();  // stop after the current turn, keep pending final results
session.abort(); // stop now and discard pending results
```

- Starting a new session aborts any previous one.
- If `SpeechRecognition` is unavailable, an inactive session is returned and
  `onError`/`onEnd` are invoked asynchronously (also emitted as
  `recognitionerror`/`listenend`).
- **Continuous mode**: when the browser ends the session and `autoRestart` is
  true, TalkieJS restarts recognition after 250 ms. `no-speech` errors are
  ignored while auto-restarting (silence is normal). When `autoRestart` is
  false, the session ends on the first browser `end`. The timeout is not
  enforced while auto-restart is active.
- `session.stop()` waits for the engine's final result where possible and
  guarantees completion with a fallback timer even if the browser never fires
  `end`. `session.abort()` finishes immediately.
- Session settings default from `TalkieOptions` (`lang`, `continuous`,
  `interimResults`, `maxAlternatives`).

```ts
interface RecognitionResult {
  transcript: string;
  confidence: number;               // 0 when the browser does not report one
  alternatives: Array<{ transcript: string; confidence: number }>;
  isFinal: boolean;
}
```

## Conversation helpers

### `ask(question, options?)`

```ts
const name = await talkie.ask('What should I call you?', {
  speak: true,                  // default true
  speech: { rate: 1.05 },       // SpeakOptions for the question
  listen: { interimResults: true }, // ListenOptions for the answer
  timeout: 9000,                // shorthand for listen.timeout (default 10s)
});
```

Speaks the question with `interrupt: true` (unless `speak: false`), then
listens for one final answer and resolves with its transcript.

> **iOS Safari:** microphone access must start inside a user gesture. `ask()`
> awaits speech before starting recognition, so on iOS-critical flows call
> `speak()` from the click handler and then `startListening()` directly (or use
> `SpeakButton` + `MicButton`). See
> [docs/integration.md](integration.md#ios-safari).

### `confirm(question, options?)`

```ts
const yes = await talkie.confirm('Should I order you a coffee?', {
  attempts: 2,                 // total attempts, default 2
  timeout: 9000,
  yesWords: ['yes', 'sure'],   // default: options.yesWords / DEFAULT_YES_WORDS
  noWords: ['no', 'nope'],     // default: options.noWords / DEFAULT_NO_WORDS
  sorryMessage: 'Please answer yes or no.',
  speech: { rate: 1 },
  listen: { lang: 'en-US' },
  speak: true,
});
```

- Asks the question, listens, and classifies the answer with `matchYesNo()`.
- `true` for yes answers, `false` for no answers.
- Unclear answers, silence, and timeouts are retried up to `attempts` total
  tries; between tries the sorry message is spoken. If it still cannot decide,
  it rejects with the last error (`no-match`, `no-speech`, `timeout`, …).
- `permission-denied`, `audio-capture`, `unsupported`, and aborts reject
  immediately without retrying.

## Commands and voice → API routing

```ts
import { defineCommand } from 'talkiejs'; // identity helper for type inference

const unregister = talkie.registerCommand(
  defineCommand({
    name: 'weather',
    description: 'Looks up the weather for a city.',
    patterns: [
      /weather in (?<city>[\p{L}\s'-]+?)(?:\?|$)/iu,
      'forecast',
    ],
    handler: async (input, match, instance) => {
      const city = match?.groups?.city?.trim() ?? 'London';
      const data = await fetch(`/api/weather?city=${encodeURIComponent(city)}`)
        .then((response) => response.json());
      return `It is ${data.temperature}°C and ${data.condition} in ${city}.`;
    },
    // speak: true (default) | false | (result) => string | undefined
  }),
);
```

```ts
interface TalkieCommand {
  name: string;                 // unique; registering the same name replaces in place
  description?: string;
  patterns?: Array<string | RegExp> | ((input: string) => boolean);
  handler: (
    input: string,
    match: RegExpExecArray | null,
    talkie: Talkie,
  ) => unknown | Promise<unknown>;
  speak?: boolean | ((result: unknown) => string | undefined | null | void);
}
```

Pattern semantics (`compileCommand()`):

| Pattern type | Matching |
| --- | --- |
| `string` | Case-insensitive **whole-word/phrase** match (`includesPhrase`): `"weather"` matches “What's the weather?” but not “weatherproof”. Multi-word phrases match across punctuation. |
| `RegExp` | Tested with `exec()` against the trimmed raw input. `g` and `y` flags are stripped so matching is stateless; other flags (e.g. `i`, `u`) apply. Named groups arrive in `match.groups`. |
| Predicate function | Receives the raw input; return truthy to match. Exceptions are logged and treated as no match. |
| Omitted / `undefined` | Catch-all: every input matches. |

Patterns are evaluated in order; the first match wins. `compileCommand()` runs
once at registration, so regular expressions are reused safely.

- `dispatch(input)` trims input, returns `null` for empty/unmatched input,
  runs the matched handler, and returns `{ command, match, result }`. Handler
  exceptions reject the promise.
- `handle(input, { speak })` calls `dispatch()` and then, unless
  `speak === false` or `command.speak === false`, speaks the response:
  - if `command.speak` is a function, speaks a string it returns;
  - otherwise if `result` is a non-empty string, speaks that string.
  - When nothing matches and speech is enabled, speaks `options.sorryMessage`
    (with `interrupt: true`) and returns `null`.
- Registering a command with an existing name replaces it in place (order is
  preserved). The unregister function returned by an earlier registration does
  not remove a later replacement.

## Events

Subscribe via `talkie.on(event, listener)` (returns an unsubscribe function) or
`talkie.events.on(...)`. React: `useTalkieEvent(event, handler)`.

| Event | Payload | When |
| --- | --- | --- |
| `statechange` | `TalkieState` | Synthesis state changes; recognition starts/ends. |
| `voiceschanged` | `SpeechSynthesisVoice[]` | The loaded voice list changed. |
| `optionschange` | `Readonly<TalkieOptions>` | `configure()` produced a different resolved snapshot. |
| `speakstart` | `{ text: string }` | First chunk of a `speak()` job starts. |
| `speakend` | `{ text: string }` | All chunks of a `speak()` job complete. |
| `speakerror` | `TalkieError` | Synthesis failed (not fired for cancellation). |
| `speechboundary` | `BoundaryDetail` | Browser boundary event while speaking. |
| `listenstart` | `undefined` | Recognition engine started. |
| `listenend` | `undefined` | Recognition session finished. |
| `interim` | `RecognitionResult` (`isFinal: false`) | Interim transcript while speaking. |
| `result` | `RecognitionResult` (`isFinal: true`) | Final recognition result. |
| `recognitionerror` | `TalkieError` | Recognition error (including `unsupported`). |

```ts
interface BoundaryDetail {
  text: string;        // full text of the speak() job
  chunk: string;       // chunk currently being spoken
  charIndex: number;   // offset inside the chunk
  charLength: number;
  elapsedTime: number; // seconds
  name: string;        // boundary type, e.g. 'word'
}
```

Listener errors are caught and logged with `console.error` so one failing
listener cannot break the engine.

## Errors

Every rejected promise or error callback uses `TalkieError`:

```ts
class TalkieError extends Error {
  readonly code: TalkieErrorCode;
  readonly isAbort: boolean; // code === 'aborted' || code === 'interrupted'
  constructor(code, message?, options?: { cause?: unknown });
}
```

| Code | Typical cause |
| --- | --- |
| `unsupported` | Speech synthesis or recognition is unavailable. |
| `interrupted` | Speech was cancelled/interrupted by `cancel()` or `interrupt: true`. |
| `aborted` | The instance or operation was destroyed/aborted. |
| `timeout` | Recognition did not produce a result within the timeout. |
| `permission-denied` | Microphone permission denied (`not-allowed`, `service-not-allowed`, `NotAllowedError`, `SecurityError`). |
| `no-speech` | No speech detected, or `listen()` ended without a final result. |
| `audio-capture` | No microphone found / could not start (`audio-capture`, `NotFoundError`, `NotReadableError`). |
| `network` | Recognition network error. (Synthesis network failures map to `speech-error`.) |
| `language-not-supported` | Recognition language unsupported; synthesis reported `language-unavailable` or `voice-unavailable`. |
| `speech-error` | Other synthesis failures. |
| `no-match` | `confirm()` could not classify the answer as yes/no. |
| `unknown` | Unmapped recognition error, unknown thrown values. |

Utilities:

- `toTalkieError(value: unknown): TalkieError` — returns existing
  `TalkieError`s unchanged; wraps `Error` (preserving `message` and `cause`)
  and other values as `unknown`.
- `TALKIE_ERROR_MESSAGES: Record<TalkieErrorCode, string>` — default messages.

```ts
try {
  await talkie.ask('How many?');
} catch (cause) {
  const error = toTalkieError(cause);
  if (error.isAbort) return;
  if (error.code === 'permission-denied') showPermissionHelp();
}
```

## Voice helpers

```ts
import {
  resolveVoice,
  loadVoices,
  getCachedVoices,
  getVoiceKey,
  getVoiceLabel,
  groupVoicesByLanguage,
  languageMatches,
  isSpeechSynthesisVoice,
} from 'talkiejs';
```

| Function | Description |
| --- | --- |
| `loadVoices(timeoutMs = 1500)` | Resolves with voices; returns immediately if `getVoices()` already has entries, otherwise listens for `voiceschanged` and polls every 100 ms until found or timeout. |
| `getCachedVoices()` | Returns the browser's voices if available, otherwise the last cached list (or `[]`). SSR-safe. |
| `resolveVoice(input, voices = getCachedVoices(), lang = 'en-US')` | Resolves a `VoiceInput` to a concrete voice or `null`. Strings match URI, exact name (case-insensitive), then a unique partial name (preferring a voice matching `lang`). Preference objects resolve by `uri`, then `name`, then `lang`, then `default`. Voice objects prefer the live instance. Fallback order: voice matching `lang` (exact tag, default, then same base language), browser default, first voice. |
| `languageMatches(voiceLang, lang)` | `true` for exact tags or matching base language, ignoring case and `_`/`-`. |
| `getVoiceKey(voice)` | Stable key: `''`, the string itself, the `voiceURI` for voice objects, or `uri ?? name ?? lang` for preferences. |
| `getVoiceLabel(voice)` | `"Name (lang · on-device[ · default])"` or `"Name (lang · network[ · default])"`. |
| `groupVoicesByLanguage(voices)` | `Array<{ lang, voices }>` sorted by language, voices sorted by name. |
| `isSpeechSynthesisVoice(value)` | Type guard for objects with string `voiceURI`, `name`, and `lang`. |

## Text helpers

```ts
import {
  splitText,
  normalizeText,
  includesPhrase,
  matchYesNo,
  escapeRegExp,
} from 'talkiejs';
```

| Function | Description |
| --- | --- |
| `splitText(text, maxLength = 220)` | Collapses whitespace and returns `[]` for empty input. Text within `maxLength` is one chunk. Longer text splits on sentence terminators (including `。！？`), then clause punctuation, then word packing, then hard character splits that never break surrogate pairs. `maxLength` is clamped to at least 40. |
| `normalizeText(value)` | NFKC-normalizes, lowercases, replaces punctuation/symbols with spaces, collapses whitespace, and trims. Works with non-Latin scripts. |
| `includesPhrase(haystack, phrase)` | Whole-word/phrase containment using normalized text. |
| `matchYesNo(input, { yesWords?, noWords? } = {})` | Returns `'yes'`, `'no'`, or `null`. Whole-word matching. If both a yes and no phrase occur, the earliest wins; ties go to the longer phrase. Defaults to `DEFAULT_YES_WORDS` / `DEFAULT_NO_WORDS`. |
| `escapeRegExp(value)` | Escapes regex metacharacters. |

## Environment helpers

```ts
import {
  getSupport,
  getBrowserName,
  getSpeechSynthesis,
  getSpeechRecognitionCtor,
  isBrowser,
  isIOS,
  isChromium,
  isFirefox,
  isSafari,
  hasMicrophoneApi,
  isSecureContext,
  getUserAgent,
} from 'talkiejs';
```

| Function | Description |
| --- | --- |
| `getSupport()` | SSR-safe capability report (below). |
| `getSpeechSynthesis()` | `window.speechSynthesis` or `null`. |
| `getSpeechRecognitionCtor()` | `SpeechRecognition` / `webkitSpeechRecognition` constructor or `null`. |
| `isBrowser()` | `true` when `window` and `document` exist. |
| `hasMicrophoneApi()` | `true` when `navigator.mediaDevices.getUserMedia` is a function. |
| `isSecureContext()` | `true` in a secure context (HTTPS or localhost). |
| `getUserAgent()` | `navigator.userAgent` or `''`. |
| `isIOS()` | iPhone/iPad/iPod, including iPadOS reporting as Macintosh with touch. |
| `isChromium()` | Chrome/Chromium excluding Edge/Opera (used for the synthesis keep-alive). |
| `isFirefox()`, `isSafari()` | UA-family checks for notes/UI hints. |
| `getBrowserName()` | `'Edge' \| 'Opera' \| 'Firefox' \| 'Chrome' \| 'Safari' \| 'Unknown'`. |

```ts
interface TalkieSupport {
  speechSynthesis: boolean;
  speechRecognition: boolean;
  microphone: boolean;
  secureContext: boolean;
  voices: number;                 // voices reported at the time of the check
  level: 'full' | 'partial' | 'none'; // full = synthesis + recognition
  notes: string[];                // human-readable caveats for this environment
}
```

`level` is `'full'` when both synthesis and recognition exist, `'partial'` when
only one exists, and `'none'` when neither does.

## Constants

| Constant | Value |
| --- | --- |
| `DEFAULT_LANG` | `'en-US'` |
| `DEFAULT_VOICES_TIMEOUT` | `1500` |
| `DEFAULT_CHUNK_LENGTH` | `220` |
| `DEFAULT_LISTEN_TIMEOUT` | `10_000` |
| `DEFAULT_SORRY_MESSAGE` | `'Sorry, I could not understand what you said.'` |
| `DEFAULT_YES_WORDS` | `yes, yeah, yep, yup, sure, ok, okay, correct, affirmative, absolutely, right, confirm, confirmed, do it, go ahead, please do` |
| `DEFAULT_NO_WORDS` | `no, nope, nah, never, negative, cancel, stop, don't, do not, not now, wrong, incorrect` |

Other exports: `Emitter` class and the `Listener<T>` type.

## React API

```tsx
import {
  TalkieProvider,
  useTalkie,
  useTalkieState,
  useTalkieOptions,
  useVoices,
  useSpeak,
  useSpeechSynthesis,
  useSpeechRecognition,
  useTalkieEvent,
  SpeakButton,
  MicButton,
  VoicePicker,
} from 'talkiejs/react';
```

`talkiejs/react` re-exports everything from the core as well. Its built files
start with `'use client';`.

### `TalkieProvider`

```tsx
<TalkieProvider lang="en-US" rate={1.05} onReady={(talkie) => {}}>
  {children}
</TalkieProvider>
```

| Prop | Description |
| --- | --- |
| `...TalkieOptions` | Initial configuration. Prop changes are applied with `configure()` without emitting on unchanged renders. |
| `children` | React nodes. |
| `talkie?: Talkie` | Use an existing instance instead. The provider then neither configures nor destroys it. |
| `onReady?: (talkie: Talkie) => void` | Called once after the instance's `ready()` resolves (voices loaded or timed out). |

- Creates one `Talkie` per provider instance.
- On unmount it destroys its own instance (cancels speech/recognition, removes
  listeners). The destroy is deferred by a macrotask so React 18/19 StrictMode's
  development double-effect does not destroy the instance that is immediately
  reused.
- **SSR:** safe to render on the server. The instance is created without
  touching browser APIs; effects load voices and subscribe after hydration.

### Hooks

| Hook | Returns / description |
| --- | --- |
| `useTalkie()` | The `Talkie` instance from the nearest provider. Throws outside `<TalkieProvider>`. |
| `useTalkieState()` | `'idle' \| 'speaking' \| 'paused' \| 'listening'` via `useSyncExternalStore`. Server snapshot: `'idle'`. |
| `useTalkieOptions()` | `Readonly<TalkieOptions>`; reactive to `optionschange`. Server snapshot: frozen `{}`. Use `talkie.configure()` to change options. |
| `useVoices()` | `{ voices, loading, supported, refresh }`. Loads voices on mount, follows `voiceschanged`, `refresh()` calls `loadVoices()`. |
| `useSpeak()` / `useSpeechSynthesis()` | Speech synthesis state and controls (below). `useSpeechSynthesis` is an alias. |
| `useSpeechRecognition(defaults?)` | Recognition state and controls (below). `defaults` are `ListenOptions` merged into every `start()`. |
| `useTalkieEvent(event, handler)` | Subscribes to a core event for the component's lifetime; the latest `handler` is always invoked (no stale closures). |

#### `useSpeak()`

```ts
interface UseSpeakResult {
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
  voice: VoiceInput;                 // current option
  setVoice: (voice: VoiceInput) => void;
  options: Readonly<TalkieOptions>;
  error: TalkieError | null;
  clearError: () => void;
}
```

`speak()` clears the previous error, calls `talkie.speak()`, and on failure:
aborts resolve silently (no error state), real failures set `error` **and**
rethrow — catch rejections when calling it directly (`try/await` or
`void speak(...).catch(...)`). `speakstart`/`speakerror` engine events also
flow into the reactive state.

#### `useSpeechRecognition(defaults?)`

```ts
interface UseSpeechRecognitionResult {
  supported: boolean;
  listening: boolean;
  interimTranscript: string;   // latest non-final transcript
  transcript: string;          // final results in this session joined by spaces
  results: string[];           // final result segments
  error: TalkieError | null;
  start: (options?: ListenOptions) => RecognitionSession;
  stop: () => void;            // graceful stop, keeps pending final result
  abort: () => void;           // immediate stop, discards interim text
  toggle: (options?: ListenOptions) => void; // stop if active, else start
  reset: () => void;           // clears transcript, results, error
  clearError: () => void;
}
```

- `start()` aborts any previous session from this hook and clears the error and
  interim text. Per-call options are merged over `defaults`; user callbacks
  (`onInterim`, `onFinal`, `onError`, `onEnd`) still run.
- A generation guard makes late callbacks from superseded sessions harmless.
- On unmount the active session is aborted.

### Components

All three components forward extra button/select attributes (`className`,
`id`, `style`, `aria-*`, `data-*`, …), set `aria-pressed` on the buttons, and
disable themselves when the required capability is unsupported.

#### `<SpeakButton />`

| Prop | Type / default | Description |
| --- | --- | --- |
| `text` | `string` (required) | Text to speak. Empty/whitespace text keeps the button disabled. |
| `speakOptions` | `SpeakOptions` | Per-click synthesis options. `interrupt: true` is always applied first; your options can override it. |
| `stopWhileSpeaking` | `boolean = true` | Clicking while speaking cancels instead of starting a new utterance. |
| `onSpeak` | `() => void` | Called on click before speaking starts. |
| `onError` | `(error: TalkieError) => void` | Called for non-abort failures. |
| `children` | `ReactNode` | Custom label. Default: `Speak` while idle, `Stop` while speaking (if `stopWhileSpeaking`). |
| `speakingChildren` | `ReactNode` | Custom label while speaking (default `Stop`). |
| `type` | `'button' \| 'submit' \| 'reset' = 'button'` | Button type. |
| `disabled` | `boolean` | Additional disabled condition. |

#### `<MicButton />`

| Prop | Type / default | Description |
| --- | --- | --- |
| `onResult` | `(result: RecognitionResult) => void` | Called with each final result via `onFinal`. |
| `onInterim` | `(result: RecognitionResult) => void` | Called with interim results. |
| `onError` | `(error: TalkieError) => void` | Called with recognition errors. |
| `listenOptions` | `ListenOptions` | Options for the session started on click (e.g. `{ continuous: true }`; one-shot by default). Its callbacks are chained. |
| `stopWhileListening` | `boolean = true` | Clicking while listening stops the session. |
| `children` | `ReactNode` | Custom label. Default: `Listen` / `Stop listening`. |
| `listeningChildren` | `ReactNode` | Custom label while listening (default `Stop listening`). |
| `type` | `'button' \| 'submit' \| 'reset' = 'button'` | Button type. |
| `disabled` | `boolean` | Additional disabled condition. |

`MicButton` owns a `useSpeechRecognition()` instance. When unsupported, it is
disabled and has a title explaining why.

#### `<VoicePicker />`

| Prop | Type / default | Description |
| --- | --- | --- |
| `value` | `VoiceInput` | Controlled voice preference. When omitted, the component reads and updates `talkie`'s `voice` option through `useSpeak()`. |
| `onVoiceChange` | `(voice: SpeechSynthesisVoice \| null) => void` | Called with the selected voice (`null` for Auto). |
| `includeAuto` | `boolean = true` | Include the auto/browser-default option (`value=""`). |
| `groupByLanguage` | `boolean = true` | Render `<optgroup>`s by language. |
| `filter` | `(voice: SpeechSynthesisVoice) => boolean` | Filter displayed voices. |
| `autoLabel` | `string = 'Auto (browser default)'` | Label for the auto option. |
| `disabled` | `boolean` | Additional disabled condition. |

Option labels come from `getVoiceLabel(voice)` and include on-device/network
and default markers. Placeholder option states: `Loading voices…`,
`Speech synthesis unavailable`, `No voices available`.

### SSR and hydration

The hooks are safe in SSR frameworks:

- During server rendering **and** the hydration render, `supported` is `false`,
  `useVoices()`/`useSpeak()` report `loading: true` with an empty list,
  `useTalkieState()` returns `'idle'`, and `useTalkieOptions()` returns `{}`.
  After hydration they update to real values. This keeps markup identical
  between server and client (no React hydration mismatch), and components
  render a determinate loading/disabled state on the server.
- Nothing accesses `window`, `navigator`, or `document` at module load time.
- If you need capability detection in a Server Component, `getSupport()` is
  SSR-safe and reports the server environment (no speech APIs). Gate on the
  client component or use client hooks for UI.
