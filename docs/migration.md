# Migrating from TalkieJS 1 (RequireJS + jQuery) to TalkieJS 2

TalkieJS 1 lived in `TalkieJS/www/` as an AMD module that depended on jQuery and
exposed a mutable global singleton (`talkieJS`). TalkieJS 2 is a typed library:
a dependency-free core (`talkiejs`) and optional React bindings
(`talkiejs/react`).

The legacy files were removed from the working tree in version 2; they remain
available in git history (the original import is commit `15ad902`). This guide
maps every v1 API to its v2 replacement.

## At a glance

| | TalkieJS 1 | TalkieJS 2 |
| --- | --- | --- |
| Loading | RequireJS `define(["jquery"], …)`, `require.js`, `jquery.js` | `import { Talkie } from 'talkiejs'` (ESM) or `require('talkiejs')` (CJS) |
| Dependencies | jQuery (declared, mostly unused), RequireJS | None (React is an optional peer for `talkiejs/react`) |
| State | One global mutable object | `new Talkie(options)` instances; one per `TalkieProvider` in React |
| Distribution | Copy files into a web page | npm package with ESM, CJS, source maps, `.d.ts` |
| Voice selection | Hardcoded `voice: "Veena"`, synchronous `getVoices()` filter at `init()` | Async voice loading (`voiceschanged` + polling) and `resolveVoice()` fallbacks |
| Speech | Fire-and-forget `speechSynthesis.speak(utterance)` | Promise-based `speak()` with queue, chunking, pause/resume/cancel, Chrome stall workaround |
| Listening | New `SpeechRecognition` per turn, no stop/abort/timeout | One-shot `listen()`, streaming sessions, continuous auto-restart, timeouts, typed errors |
| Errors | `console.log` only | `TalkieError` with stable `code` values and callbacks/events |
| Tests / types | None | TypeScript everywhere; 46 Vitest specs (core + SSR) |
| License | (unstated; original author) | MIT, Copyright Mohamed Abdul Nasar |

## API mapping

### Configuration

| v1 | v2 |
| --- | --- |
| `talkieJS.lang = 'en-US'` | `new Talkie({ lang: 'en-US' })`, `<TalkieProvider lang="en-US">`, or `talkie.configure({ lang })` |
| `talkieJS.voice = 'Veena'` | `voice: 'Veena'` / `voice: { name: 'Veena' }` / `voice: { lang: 'en-US' }` / `talkie.setVoice(...)`. Prefer auto or a language preference — voice names are OS/browser-specific. |
| `talkieJS.introSpeech = 'Hi Guys, …'` | No built-in field; call `await talkie.speak('Hi Guys, …')`. |
| `talkieJS.interimResults = false` | `interimResults: false` (v2 default is `true`). |
| `talkieJS.maxAlternatives = 3` | `maxAlternatives: 3` (v2 default is `1`). |
| `talkieJS.yes = 'yes'` / `talkieJS.no = 'no'` | `yesWords: ['yes']` / `noWords: ['no']` — arrays of whole words/phrases, matched case-insensitively. |
| `talkieJS.sorryMessage = '…'` | `sorryMessage: '…'`. |
| `talkieJS.registry` | Internal. Use `registerCommand()` / `getCommands()`. |

### Methods

| v1 | v2 replacement |
| --- | --- |
| `talkieJS.init()` / `talkieJS.filteredVoice()` | Automatic: constructing `Talkie` (or mounting `TalkieProvider`) subscribes to `voiceschanged` and starts loading voices. Call `await talkie.ready()` and `talkie.getVoices()` when you need the list. Resolve names with `resolveVoice()`. |
| `talkieJS.justSpeak(message)` | `await talkie.speak(message)` or `<SpeakButton text={message} />`. |
| `talkieJS.speak(message, type, yesCallback, noCallback)` (speaks, then listens for yes/no, then calls a callback) | Compose the flow explicitly: `const yes = await talkie.confirm(message, { attempts: 2, yesWords, noWords }); if (yes) … else …` or use `ask()` for open answers. In React, call from a click handler with `useTalkie()`. |
| `talkieJS.register(message, type, yesCallback, noCallback)` | Register a command with `registerCommand({ name, patterns, handler })`; route transcripts with `handle(transcript)` (or use `confirm()` inside the handler for yes/no). |
| `talkieJS.startListening(type, yesCallback, noCallback)` | `await talkie.listen()` (one answer), `talkie.startListening(options)` (streaming session), or `useSpeechRecognition()` / `<MicButton />` in React. Match answers with `matchYesNo()`, `confirm()`, or commands. |
| `talkieJS.checkRegistry(detectedMessage)` | `await talkie.dispatch(transcript)` (silent, returns `{ command, match, result }` or `null`) or `await talkie.handle(transcript)` (also speaks string results). |
| `talkieJS.isCompatible()` | `talkie.support` / `getSupport()` — `{ speechSynthesis, speechRecognition, microphone, secureContext, voices, level, notes }`. The bundled components disable themselves automatically. |
| `talkieJS.browser()` | `getBrowserName()` (for display) and `getSupport()` (for capability decisions). `isChromium()`, `isFirefox()`, `isSafari()`, `isIOS()` are exported as well. Prefer feature detection over UA checks. |

New capabilities with no v1 equivalent:

- `pause()`, `resume()`, `cancel()`, `stop()`, `destroy()`
- `startListening()` sessions with `stop()` / `abort()` and continuous auto-restart
- `ask()` for open-ended questions
- `speak()` queueing vs. `interrupt: true`
- `on()` / `once()` / `off()` events (`statechange`, `voiceschanged`,
  `speakstart`, `speakend`, `speakerror`, `speechboundary`, `listenstart`,
  `listenend`, `interim`, `result`, `recognitionerror`), and `useTalkieEvent()`
- `useSpeak()`, `useSpeechRecognition()`, `useVoices()`, `TalkieProvider`,
  `SpeakButton`, `MicButton`, `VoicePicker`
- Typed errors: `TalkieError.code` and `toTalkieError()`

## Side by side: the v1 sample app

**v1** (`www/js/app/main.js` and `www/js/lib/TalkieJS.js`):

```js
// www/js/app.js
requirejs.config({ baseUrl: 'js/lib', paths: { app: '../app' } });
requirejs(['app/main']);

// www/js/app/main.js
define(['jquery', '../TalkieJS'], function ($, talkiejs) {
  $(function () {
    var talk = talkiejs;
    talk.speak('hey buddy..');
    talk.start(); // not defined in v1 — the call did nothing
  });
});

// www/js/lib/TalkieJS.js (AMD module, singleton)
define(['jquery'], function ($) {
  var talkieJS = {
    lang: 'en-US',
    introSpeech: 'Hi Guys, Welcome to TalkieJS',
    voice: 'Veena',
    interimResults: false,
    maxAlternatives: 3,
    registry: [],
    yes: 'yes',
    no: 'no',
    sorryMessage: 'Sorry, I could not get what you are saying',
    init: function () { this.newVoice = this.filteredVoice(); },
    filteredVoice: function () {
      var voices = window.speechSynthesis.getVoices();
      return voices.filter(function (voi) { return voi.name == self.voice; })[0];
    },
    register: function (message, type, yesCallback, noCallback) {
      this.registry.push({ message: message, yesCallback: yesCallback, noCallback: noCallback });
      this.startAction(message, type, yesCallback, noCallback);
    },
    speak: function (message, type, yesCallback, noCallback) {
      var msgUtterance = new SpeechSynthesisUtterance(message);
      msgUtterance.voice = this.newVoice;
      window.speechSynthesis.speak(msgUtterance);
      msgUtterance.onend = function () {
        self.startListening(type, yesCallback, noCallback);
      };
    },
    startListening: function (type, yesCallback, noCallback) {
      var speechRecognitionObject = webkitSpeechRecognition; // Chrome only
      this.recognition = new speechRecognitionObject({ lang: this.lang });
      this.recognition.start();
      this.recognition.onresult = function (event) {
        var detectedMessage = event.results[0][0].transcript;
        if (self.yes.indexOf(detectedMessage) != -1) yesCallback();
        else if (self.no.indexOf(detectedMessage) != -1) noCallback();
        else this.speak(this.sorryMessage);
      };
    },
    checkRegistry: function (detectedMessage) {
      return this.registry.filter(function (reg) {
        detectedMessage.indexOf(reg.message) !== -1 ? true : false; // never returned
      });
    },
    isCompatible: function () {
      if (!window.speechSynthesis) { console.error('…'); return false; }
      // returns undefined when compatible
    }
  };
  return talkieJS;
});
```

**v2 as a plain module:**

```ts
import { Talkie } from 'talkiejs';

const talkie = new Talkie({ lang: 'en-US' });

// Voices load asynchronously; ready() waits for them (or the timeout).
await talkie.ready();

// Replaces "speak + wait for onend + listen" with one call.
try {
  const yes = await talkie.confirm('Do you want to order coffee?', {
    attempts: 2,
    timeout: 9000,
    yesWords: ['yes', 'yeah', 'sure', 'ok'],
    noWords: ['no', 'nope', 'cancel'],
  });

  if (yes) {
    const order = await fetch('/api/orders', { method: 'POST' }).then((r) => r.json());
    await talkie.speak(`Order ${order.id} is on its way.`);
  } else {
    await talkie.speak('No problem. Maybe next time.');
  }
} catch (cause) {
  const error = toTalkieError(cause);
  if (!error.isAbort) {
    console.error(error.code, error.message);
    await talkie.speak('Sorry, I could not understand you. Please try again.');
  }
}
```

**v2 in React:**

```tsx
// main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TalkieProvider } from 'talkiejs/react';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TalkieProvider lang="en-US">
      <App />
    </TalkieProvider>
  </StrictMode>,
);
```

```tsx
// OrderCoffee.tsx
'use client';

import { toTalkieError } from 'talkiejs';
import { MicButton, SpeakButton, VoicePicker, useTalkie } from 'talkiejs/react';

export function OrderCoffee() {
  const talkie = useTalkie();

  const start = async () => {
    try {
      const yes = await talkie.confirm('Do you want to order coffee?', {
        attempts: 2,
        timeout: 9000,
      });
      if (!yes) {
        await talkie.speak('No problem. Maybe next time.');
        return;
      }
      const order = await fetch('/api/orders', { method: 'POST' }).then((r) => r.json());
      await talkie.speak(`Order ${order.id} is on its way.`);
    } catch (cause) {
      const error = toTalkieError(cause);
      if (!error.isAbort) console.error(error.code, error.message);
    }
  };

  return (
    <>
      <VoicePicker />
      <SpeakButton text="Welcome to TalkieJS!" />
      <button onClick={() => void start()}>Talk to me</button>
      {/* Or let MicButton capture one spoken command: */}
      <MicButton onResult={(result) => void talkie.handle(result.transcript)} />
    </>
  );
}
```

### Registering commands instead of a global registry

If v1 code pushed entries into `registry` and hoped `checkRegistry()` would
find them, use `registerCommand()`:

```ts
import { defineCommand } from 'talkiejs';

const unregister = talkie.registerCommand(
  defineCommand({
    name: 'order',
    patterns: ['order coffee', /i(?:'d| would) like (?<drink>coffee|tea)/i],
    handler: async (_input, match) => {
      const drink = match?.groups?.drink ?? 'coffee';
      const order = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: drink }),
      }).then((response) => response.json());
      return `Order ${order.id} for ${drink} is on its way.`; // spoken by handle()
    },
  }),
);

const result = await talkie.handle('I would like coffee'); // matches + speaks
unregister();
```

- String patterns match whole words/phrases case-insensitively (v1's
  `indexOf` matched arbitrary substrings).
- Regular expressions support named groups and are matched against the raw
  transcript.
- Handlers can be async (fetch your API inside), and `handle()` speaks a
  returned string.
- Registering the same `name` again replaces the command.

## Behaviour changes to be aware of

1. **`speak()` is asynchronous.** It returns a `Promise<void>` that resolves
   when all chunks finish and rejects on failure or cancellation. Cancelled
   speech rejects with `TalkieError` (`interrupted`) — check `error.isAbort`
   or use `try/catch`. If you fire and forget (`void talkie.speak(…)`), attach
   `.catch(() => {})` to avoid unhandled rejections.
2. **`speak()` queues by default** (like the native API). Pass
   `interrupt: true` to replace current speech. v1 effectively queued too, but
   had no way to cancel.
3. **Recognition is no longer Chrome-only.** `webkitSpeechRecognition` and the
   standard `SpeechRecognition` constructor are both detected; the old
   `mozSpeechRecognition` / `msSpeechRecognition` names never existed in
   browsers. Firefox has no recognition — v2 reports `supported: false` and
   returns a typed `unsupported` error instead of throwing a
   `ReferenceError`.
4. **Recognition settings are applied correctly.** v2 assigns `lang`,
   `continuous`, `interimResults`, and `maxAlternatives` on the recognition
   instance (the old code passed them to the constructor, which ignores
   arguments).
5. **Voice names are not hardcoded.** v1's `voice: 'Veena'` (a Windows voice)
   resolves to `undefined` on other systems. v2 falls back through language →
   default → first voice. If you must keep a specific name, pass it as `voice`
   and handle the automatic fallback.
6. **Voices are loaded asynchronously.** Avoid reading `getVoices()` at
   module load; `await talkie.ready()` (or `useVoices()`) instead.
7. **Yes/no matching is whole-word and configurable.** v1 checked
   `'yes'.indexOf(transcript) !== -1` (backwards substring containment).
   v2's `matchYesNo()` checks whole words/phrases in both the default and
   custom lists, and reports `no-match` when an answer is unclear so
   `confirm()` can retry.
8. **Errors are typed and deterministic.** Permission denial, silence,
   timeouts, network failures, unsupported environments, and synthesis
   failures each have a `TalkieError.code`. No more silent `undefined` returns.
9. **Lifecycle matters.** Instances own browser listeners and active sessions.
   Call `talkie.destroy()` when you're done, or let `TalkieProvider` do it on
   unmount. Never create a new `Talkie` on every render — create it once
   (module scope in the browser, `useState`/provider in React).
10. **No AMD/UMD global.** Add a bundler (Vite, esbuild, webpack), use native
    ES modules with an import map, or `require('talkiejs')`. For a drop-in
    script-tag setup with old browsers, bundle the library yourself (e.g.
    `esbuild` with `--format=iife --global-name=TalkieJS`) — ES2022 syntax is
    emitted, so very old browsers (IE11) are not supported.

## Migration checklist

- [ ] Remove `require.js`, `jquery.js` (if only used by TalkieJS),
      `TalkieJS/www/js/app.js`, and the `define(["jquery", …])` wrappers.
- [ ] Replace `talkieJS.lang` / `voice` / `interimResults` / `maxAlternatives`
      / `yes` / `no` / `sorryMessage` assignments with `new Talkie({ … })` or
      `<TalkieProvider …>` options (convert `yes`/`no` to `yesWords`/`noWords`
      arrays).
- [ ] Replace `init()`/`filteredVoice()` with `await talkie.ready()` (or rely
      on the provider) and `resolveVoice()` for any name lookup.
- [ ] Replace `justSpeak()` with `await talkie.speak()` or `<SpeakButton>`.
- [ ] Replace `register()` + `speak(..., callbacks)` with `confirm()`/`ask()`
      or `registerCommand()` + `handle()`.
- [ ] Replace `startListening()` callbacks with `listen()` / session options
      (`onFinal`, `onInterim`, `onError`, `onEnd`) or `<MicButton>`.
- [ ] Replace `isCompatible()` checks with `talkie.support` /
      `getSupport()` and keep a text fallback for unsupported browsers.
- [ ] Add error handling on `speak()`/`listen()` promises and check
      `error.isAbort`.
- [ ] Clean up with `destroy()` (vanilla) or `TalkieProvider` (React).
- [ ] Verify voice flows on real browsers over HTTPS/localhost — especially
      iOS Safari gestures, iframe permissions, and Firefox's missing
      recognition.
