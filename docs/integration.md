# Integrating TalkieJS in modern environments

TalkieJS wraps the browser's Web Speech API (`speechSynthesis` and
`SpeechRecognition`), which ships with most desktop browsers but still has
uneven behaviour across engines, operating systems, and embedded WebViews. This
guide covers what the library smooths over, what your app must handle, and how
to ship it safely.

## At a glance

- [ ] **Serve over HTTPS or `localhost`.** Microphone access requires a secure
      context.
- [ ] **Start speech and listening from a user gesture.** Required by iOS
      Safari and recommended for autoplay policies everywhere.
- [ ] **Feature-detect at runtime** with `talkie.support` / `getSupport()` and
      adapt the UI. Never gate on user-agent strings alone.
- [ ] **Provide a text fallback** for every voice command. Firefox (and many
      WebViews) do not expose speech recognition.
- [ ] **Handle typed errors** (`TalkieError.code`) for permission, network,
      silence, and timeouts.
- [ ] **Grant iframe permission** with `allow="microphone"` and a matching
      `Permissions-Policy` header when embedding.
- [ ] **Disclose voice data flows.** Browser-vendor speech services may upload
      audio/text. TalkieJS itself sends nothing.
- [ ] **Clean up** with `talkie.destroy()` or let `TalkieProvider` do it.

## What TalkieJS handles for you

| Browser quirk | TalkieJS behavior |
| --- | --- |
| `speechSynthesis.getVoices()` is empty at first in Chrome, Safari, and Edge. | Voice loading waits for `voiceschanged`, polls every 100 ms as a Safari fallback, and times out after `voicesTimeout` (1.5 s). `ready()`, `useVoices()`, and `loadVoices()` expose the result. |
| Voice names differ by OS and browser (`Samantha`, `Google US English`, `Microsoft Aria`, …). | `resolveVoice()` accepts a voice object, name, URI, language preference, or nothing, and falls back to a matching language → browser default → first voice. |
| Chrome/Chromium silently stops long utterances after roughly 15 seconds. | Text is split into sentence-sized chunks (`chunkLength`, default 220 chars), and a 9-second keep-alive calls `resume()` while Chromium is speaking. |
| Chrome can stay paused after `cancel()`. | Cancelling calls `resume()` when the engine reports `paused`. |
| Recognition ending events arrive in different orders and can fire after stop/abort. | Sessions use a generation/active guard; `stop()` has a fallback completion timer; superseded callbacks are ignored. |
| Errors are inconsistent strings like `not-allowed`, `no-speech`, `network`. | Mapped to stable `TalkieError.code` values with readable messages. |
| Voices, speech events, and `SpeechRecognition` don't exist on the server. | Core is import- and render-safe without a DOM; React hooks return server-safe snapshots during SSR/hydration. |
| React StrictMode double-invokes effects in development. | `TalkieProvider` defers instance destruction by a macrotask and the recognition/hook cleanup uses generation guards. |
| `'use client'` is required by React Server Components. | `talkiejs/react` ships `'use client'` in both ESM and CJS builds. |

## Browser and platform support

Support changes as browsers update; treat this as a snapshot and always
feature-detect at runtime.

| Environment | Speech synthesis | Speech recognition | Notes |
| --- | --- | --- | --- |
| **Chrome / Edge (desktop)** | Yes | Yes | Best-supported target. Local + network voices. Recognition is typically network-backed and may require a working connection to the browser vendor's service. |
| **Firefox (desktop)** | Yes | No (not exposed by default) | Speech synthesis uses OS voices. Provide a text fallback for commands. |
| **Safari (macOS)** | Yes | Yes | Voices load asynchronously. Some voices are network-based. Speech and recognition usually need a user gesture. |
| **Safari (iOS / iPadOS)** | Yes | Yes, with limits | Start speech and listening directly inside a tap/click handler. Recognition sessions are short and continuous listening is less reliable. The microphone may require a user gesture and an active audio session. |
| **Chrome (Android)** | Yes | Yes (varies by device) | Depends on OS speech services and the device's Google speech provider. |
| **Other Chromium browsers** (Opera, Brave, Vivaldi, …) | Usually | Varies | Some disable or break the vendor speech service. Feature-detect. |
| **In-app WebViews / embedded browsers** (Instagram, Facebook, WeChat, …) | Varies | Often missing or restricted | Test the exact WebView; treat as partial at best. Offer a text fallback. |
| **Cross-origin iframes** | Yes, subject to autoplay policy | Only with explicit permission | See [Iframes and Permissions-Policy](#iframes-and-permissions-policy). |
| **React Native / Expo (native), Node.js** | No Web Speech API | No | Import is SSR-safe in Node, but there are no speech APIs. Use a native module on mobile. |

### Runtime detection

```ts
import { getSupport } from 'talkiejs';

const support = getSupport();
// {
//   speechSynthesis, speechRecognition, microphone, secureContext,
//   voices, level: 'full' | 'partial' | 'none', notes: string[]
// }

if (!support.speechRecognition) {
  // Hide or disable mic controls; show the text input.
}
if (!support.secureContext) {
  // Warn: "Voice input needs HTTPS."
}
```

In React, `useSpeak().supported` and `useSpeechRecognition().supported` give
the same capability booleans (hydration-safe), and the bundled components
disable themselves when unsupported. `support.notes` contains human-readable
caveats (missing APIs, insecure context, iOS, Firefox, no voices yet).

`getSupport().voices` reflects the voice list at the moment of the call. For a
live count in React, use `useVoices().voices.length`.

## Secure context, permissions, and user gestures

### HTTPS / localhost

`navigator.mediaDevices.getUserMedia` (and microphone permission) requires a
**secure context**: `https://` or `http://localhost` / `http://127.0.0.1`.
Microphone access from an `http://` LAN IP or custom hostname will fail even
though `SpeechRecognition` may exist. `talkie.support.secureContext` tells you
which side of the line you are on.

### User gestures

Autoplay and privacy policies mean speech should start from a click or tap:

- **Desktop Chrome / Edge / Firefox / Safari:** programmatic speech after page
  load is often allowed, but starting from a click is the reliable path.
- **iOS Safari:** audio playback and microphone access need a user gesture.
  `ask()`/`confirm()` await speech before calling `startListening()`, which is
  outside the gesture. On iOS-critical flows, start recognition directly in the
  click handler and speak separately:

  ```ts
  button.addEventListener('click', () => {
    const session = talkie.startListening({ timeout: 8000 });
    void talkie.speak('Say a command.'); // optional; may overlap on iOS
  });
  ```

  In React, use `MicButton` or call `useSpeechRecognition().start()` from the
  click handler. The demo's Assistant pane shows `ask()`/`confirm()` and notes
  this restriction.

- **Permission prompts:** the first `startListening()`/`listen()` triggers the
  browser's microphone prompt. If the user denies it, the error code is
  `permission-denied`; browsers usually remember a denial until the user
  changes the site permission. There is no reliable cross-browser API to
  re-prompt programmatically. `navigator.permissions.query({ name: 'microphone' })`
  support is inconsistent, so rely on `TalkieError.code`.

```ts
try {
  const result = await talkie.listen({ timeout: 8000 });
} catch (cause) {
  const error = toTalkieError(cause);
  if (error.code === 'permission-denied') {
    showMessage('Allow microphone access in your browser settings, or type instead.');
  }
}
```

### Overlapping speech and listening

Browsers do not reliably cancel an active recognition session when synthesis
starts, and speakers can be picked up by the microphone. Start listening after
speech finishes, or use `ask()`/`confirm()` (which sequence them). In custom
flows, `await talkie.speak(...)` before `startListening()`. `talkie.stop()`
stops both at once.

## Iframes and Permissions-Policy

For a page that embeds TalkieJS inside an `<iframe>`, the embedder must grant
microphone access; otherwise recognition fails with `permission-denied` or
`not-allowed`. Speech playback can also be blocked by autoplay policy.

```html
<!-- Embedding page -->
<iframe
  src="https://voice.example.com/app"
  allow="microphone; autoplay"
  allowfullscreen
></iframe>
```

If the embedder serves a `Permissions-Policy` header, include the iframe origin
explicitly:

```http
Permissions-Policy: microphone=(self "https://voice.example.com"), autoplay=(self "https://voice.example.com")
```

Notes:

- The embedded page must itself be HTTPS.
- `allow="microphone"` is the attribute equivalent of the header; both are
  checked by Chromium-based browsers. Safari has historically been stricter
  about cross-origin microphone access in iframes — verify your exact setup.
- If you use a `sandbox` attribute, include at least `allow-scripts` (and
  `allow-same-origin` if your app needs storage); microphone access still
  requires `allow`.
- Same-origin iframes inherit the embedding page's permissions more readily,
  but still require HTTPS.

## CSP and network behavior

- **No `eval`, `new Function`, or inline scripts.** TalkieJS works with a
  strict Content Security Policy. It makes **no network requests of its own**;
  only your command handlers issue `fetch`/XHR calls (so configure
  `connect-src` for your APIs).
- **Browser speech services** (network voices and Chrome/Edge/Safari
  recognition) are handled by the browser, not by page JavaScript, and are not
  governed by your page's `connect-src`.
- **No external assets, fonts, or workers** are loaded by the library.
- The React entry only imports `react` and `react/jsx-runtime`; everything
  else is self-contained.

## Framework recipes

### React (Vite, CRA, Remix, Gatsby, …)

```tsx
import { TalkieProvider } from 'talkiejs/react';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TalkieProvider lang="en-US">
      <App />
    </TalkieProvider>
  </StrictMode>,
);
```

Add `'use client'` to your own components that call hooks. React `>= 18` is
required. Vite 4+ / esbuild / webpack 5 resolve the `exports` map out of the
box; no transpilation of `node_modules` is needed.

### Next.js App Router

The `talkiejs/react` entry starts with `'use client';`, so importing it from a
Server Component is valid and creates the client boundary automatically.

```tsx
// app/layout.tsx — Server Component
import { TalkieProvider } from 'talkiejs/react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TalkieProvider lang="en-US">{children}</TalkieProvider>
      </body>
    </html>
  );
}
```

```tsx
// app/components/VoiceButton.tsx — Client Component
'use client';
import { SpeakButton } from 'talkiejs/react';

export function VoiceButton() {
  return <SpeakButton text="Hello from Next.js!" />;
}
```

- `app/page.tsx` can stay a Server Component and render `<VoiceButton />`.
- Call `getSupport()` in Server Components or Route Handlers if you need a
  server-side snapshot; it reports no browser speech APIs on the server.
- Hooks return server-safe values during SSR and the hydration render, so
  component markup matches and React reports no hydration errors. Capability-
  dependent controls render disabled/loading on the server and enable after
  hydration.
- **Pages Router** works too: wrap `_app.tsx` in `TalkieProvider`; the
  `'use client'` directive is ignored outside RSC.
- Static export (`output: 'export'`) works as long as interactive components
  are client components.

See [`samples/nextjs/`](../samples/nextjs/) for a complete App Router example
with a Route Handler (`/api/weather`) called by a voice command.

### Vanilla JS / import maps

```html
<script type="importmap">
  { "imports": { "talkiejs": "/node_modules/talkiejs/dist/index.js" } }
</script>
<script type="module">
  import { Talkie, defineCommand } from 'talkiejs';
  const talkie = new Talkie();
  // …
</script>
```

There is no UMD/global build; use ES modules (native or bundled) or the CJS
entry via `require('talkiejs')`. See [`samples/vanilla/`](../samples/vanilla/).

### Astro, SvelteKit, Nuxt, Vue, Solid, etc.

Use the core entry in your islands/components (hooks are React-only):

```ts
import { Talkie, defineCommand } from 'talkiejs';

const talkie = new Talkie({ lang: 'en-US' });
// In React-less frameworks, wire talkie.on('statechange', …) to your state.
// Destroy on component unmount.
```

Because the core is SSR-safe, you can import it at module scope. Create the
instance in browser-only lifecycle hooks (e.g. Svelte `onMount`, Vue
`onMounted`, Astro `client:*` islands) so you don't hold an unused instance on
the server.

> **Note on bundle duplication:** if you import `talkiejs` and
> `talkiejs/react` in the same app, both share the same internal chunk; the
> core is evaluated once.

## Speech synthesis guidance

### Voices load asynchronously

In Chrome and Safari, `speechSynthesis.getVoices()` often returns `[]` on the
first call. Call `await talkie.ready()` (or use `useVoices()`) before showing
voice pickers or resolving a voice by name. `TalkieProvider` calls `ready()`
automatically and passes the instance to `onReady`.

### Selecting voices

- Prefer a **language + quality** strategy over hardcoding a voice name.
  Hardcoded names such as `"Veena"` (from the original TalkieJS) don't exist on
  most systems.
- `voice: 'Samantha'` matches URI → exact name → unique partial name →
  fallback. `voice: { lang: 'en-US', default: true }` or `voice: 'en-GB'`
  expresses a preference that degrades gracefully.
- `resolveVoice(voice, voices, lang)` and `getVoiceLabel(voice)` help build
  pickers. `getVoiceLabel` includes on-device/network and default markers.

### On-device vs. network voices

`voice.localService === true` means the voice is synthesized locally by the OS
or browser. Otherwise the browser may send text to a vendor cloud service
(e.g. Chrome's Google voices). For privacy-sensitive apps:

- Prefer or filter for `localService` voices, and tell users when no local
  voice is available.
- Remember that fallback behavior can silently pick a network voice. Check
  `resolveVoice(preference, voices)?.localService` if local-only is a hard
  requirement.
- Network voices also need connectivity and can fail with `speech-error`.

### Long text, queueing, and interruptions

- Long text is chunked automatically; `chunkLength` (default 220) trades fewer
  utterance boundaries for shorter per-utterance risk. Values below 40 are
  clamped to 40.
- `speak()` queues by default. Use `interrupt: true` to replace current speech
  (buttons and `handle()` do this). Interrupted promises reject with
  `interrupted` — always treat `error.isAbort` as non-fatal.
- `speakstart` fires once per job (first chunk), `speakend` once at the end.
  `speechboundary` is per chunk and per browser boundary; voices differ in
  whether they emit word boundaries at all. Don't build critical UI that
  requires boundary events.
- `pause()`/`resume()` pause/resume the active utterance. On some voices pause
  is ignored; check the boolean return value if your UI depends on it.

### Chrome's long-utterance stall

Chromium can stop speaking after ~15 seconds and stay `speaking === true`.
TalkieJS applies two mitigations: sentence chunking and a 9-second keep-alive
that calls `resume()` while `speaking` (and not `paused`). If you still see
stalls with very long single sentences, lower `chunkLength`.

## Speech recognition guidance

### Choose the right mode

| Need | Use |
| --- | --- |
| One command / one answer | `listen({ timeout })`, `useSpeechRecognition().start()` (one-shot default), `MicButton`, `ask()`. |
| Live captions while the user speaks | `start({ interimResults: true })` and render `interimTranscript` + `transcript`. |
| Hands-free, repeated commands | `startListening({ continuous: true })` or `useSpeechRecognition({ continuous: true })`. |
| Yes/no confirmation | `confirm()`. |

### Continuous mode and auto-restart

Browsers end recognition sessions on their own: after silence, after a final
result, after network hiccups, or after a time limit (Chrome's sessions are
finite). With `continuous: true` and `autoRestart: true` (the defaults for
those options when enabled), TalkieJS restarts recognition 250 ms after the
browser ends it, ignoring `no-speech` events. Things to know:

- Set `autoRestart: false` if you want a single turn with `continuous` browser
  behavior.
- Restarts are fresh recognition sessions; context/grammar hints are not
  preserved.
- Always give the user a visible way to stop (the bundled `MicButton` does;
  `stop()` stops after the current turn, `abort()` stops immediately).
- The `timeout` option is not enforced while auto-restart is active.
- On iOS Safari, long-running continuous sessions are less reliable; expect
  shorter captures and re-taps.

### Timeouts and silence

- `listen()` defaults to a 10-second timeout (`DEFAULT_LISTEN_TIMEOUT`). Set
  `timeout: 0` or a non-positive value to disable it for a session; `listen()`
  always uses the passed/default timeout.
- A timeout rejects with `code: 'timeout'`; the browser ending without speech
  rejects with `no-speech`; both fire `onError` callbacks first.
- If the user denies permission or no microphone exists, you get
  `permission-denied` / `audio-capture` immediately (not retried by
  `confirm()`).

### Alternatives and confidence

`RecognitionResult.alternatives` contains up to `maxAlternatives` transcripts
with confidences (0 when the browser doesn't report one). Most engines provide
only one alternative. For fuzzy matching, inspect `alternatives` in the
`onFinal` callback or a `dispatch()` wrapper; TalkieJS's built-in `matchYesNo`
and phrase matching are intentionally deterministic.

## Designing voice → API flows

1. **Register commands, not if/else chains.** Commands keep matching rules and
   handlers together and make it easy to list what the assistant can do.
2. **Use named capture groups** to extract parameters, and re-validate the
   extracted values at your API boundary. Treat every transcript as untrusted
   user input — never interpolate it into HTML, shell commands, or SQL.
3. **Return strings for speech.** `handle()` speaks a string result
   automatically; return objects and provide `speak: (result) => string` when
   you need custom phrasing.
4. **Confirm destructive actions.** Use `confirm()` before deletes, payments,
   or orders, and make the spoken question state the consequence.
5. **Keep latency visible.** Recognition has no streaming partial command
   dispatch in TalkieJS — commands run on the final transcript. Show a
   processing state and let users cancel (`talkie.stop()`).
6. **Provide every command as text input too.** The demo and samples use a
   form that calls the same `handle()` function.
7. **Time-box network calls.** `handle()` awaits your handler; if speech
   should start only after the API responds, that's correct, but bound your
   fetches with `AbortSignal.timeout()` and map failures to spoken fallbacks.

```ts
talkie.registerCommand(
  defineCommand({
    name: 'delete-note',
    patterns: [/delete note (?<id>[\w-]+)/i],
    handler: async (_input, match) => {
      const id = match?.groups?.id;
      if (!id) return 'I could not work out which note to delete.';
      const sentence = `Delete note ${id}? Say yes to confirm.`;
      const confirmed = await talkie.confirm(sentence, { attempts: 2 });
      if (!confirmed) return 'I kept the note.';
      const response = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) return 'The note could not be deleted.';
      return 'The note was deleted.';
    },
  }),
);
```

## Privacy and security

- **TalkieJS collects and transmits nothing.** All processing happens in the
  browser through Web Speech APIs.
- **Synthesis:** `voice.localService === true` → on-device. Otherwise the
  browser may send the spoken text to a vendor service. Don't send secrets or
  regulated data to network voices; filter by `localService` if needed.
- **Recognition:** Chrome/Edge use a network speech service; Safari's and
  Chrome's implementations commonly upload audio to vendor servers and vary by
  OS/language. Audio may also be used to improve vendor services depending on
  the browser and account settings. If that is unacceptable for your data,
  don't offer browser recognition for those flows (or use a self-hosted /
  on-device speech engine behind your own UI). State this clearly in your
  privacy notice.
- **Transcripts are sensitive.** They can contain personal data; keep them in
  memory, avoid logging them, and send them only to your own API over HTTPS.
- **HTTPS everywhere** for microphone access and to protect transcripts in
  transit. Consider `Permissions-Policy` to scope microphone access to the
  pages that need it.
- **Subresource / supply chain:** the package has no runtime dependencies. The
  React entry expects a compatible `react` peer provided by your app.

## Accessibility

- The bundled buttons expose `aria-pressed`, `disabled`, `title` reasons for
  unsupported states, and configurable text children. The voice picker is a
  labeled native `<select>` grouped by language.
- Announce transcripts with `aria-live="polite"` (samples use `.interim` boxes
  and log lists) and errors with `role="alert"`.
- Never make voice the only input method. Every command needs a keyboard/text
  path; every important message should also be visible as text.
- Avoid auto-starting speech or listening without an explicit user action;
  unexpected audio is disruptive to screen-reader users and blocked on mobile.
- Respect `prefers-reduced-motion` for animations (the demo does; TalkieJS
  itself ships no animations or CSS).
- Support localization: pass `lang` to match the user's language. Matching
  helpers are Unicode-aware, including non-Latin scripts, but custom
  `yesWords`/`noWords` should include the user's language.

## Performance

- The core adds a handful of small modules; nothing is loaded from the network.
- `useVoices()` loads once per provider; `resolveVoice()` is O(n) over the
  voice list. For very large lists, memoize the resolved voice.
- `speechSynthesis.speak` cannot overlap utterances; batch and queue text
  rather than firing many `speak()` calls. Use `interrupt: true` only when the
  user intends to replace current speech.
- Avoid keeping continuous recognition running when it isn't needed; it uses
  the microphone and (usually) network bandwidth. Stop sessions on unmount and
  when the tab is hidden if privacy matters.

## SSR and hydration

- **Core:** no module-scope browser access; `new Talkie()` is safe on the
  server (it simply has no synthesis/recognition engines). `getSupport()`
  reports an unsupported environment on the server.
- **React hooks:** during SSR and the hydration render, `supported` is `false`,
  voices are empty with `loading: true`, `state` is `'idle'`, and options are an
  empty object. Real values appear after hydration, so server HTML and client
  markup match. Components render determinate loading/disabled markup on the
  server.
- **Avoid creating your own `Talkie` at module scope** on the server: it would
  be shared across requests. Create it inside a Server Component render, a
  Client Component, or via `TalkieProvider` (which is per-instance).
- **Next.js** example: see [`samples/nextjs/`](../samples/nextjs/).

## Testing and troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Mic button disabled, `supported === false` | Browser lacks `SpeechRecognition` (Firefox, WebView) or SSR/hydration not finished. | Keep a text fallback. Confirm you wait for hydration in SSR apps. |
| `permission-denied` | User denied permission, insecure context, iframe missing `allow="microphone"`, or Permissions-Policy blocks it. | Serve HTTPS; add iframe `allow` + header; guide the user to site settings. |
| `audio-capture` | No microphone or the OS/browser cannot open it. | Check OS microphone permissions and input devices. |
| `no-speech` | User stayed silent or recognition ended without speech. | Offer a retry; this is normal in continuous sessions (ignored there). |
| `timeout` | No final result within `timeout`. | Increase timeout or retry; prompt the user closer to the mic. |
| `network` | Recognition service unreachable (offline, blocked vendor service, corporate proxy). | Fall back to text; check connectivity. |
| `language-not-supported` / `speech-error` from synthesis | Requested voice/language missing or network voice unavailable. | Use `resolveVoice()` fallback or let `voice` be auto. Check `localService`. |
| `speaking` stays `true` and `speakend` never fires | Audio blocked (autoplay policy), no output device, or a headless/automation browser that never completes utterances. | Start from a user gesture; test in a real browser with audio; `cancel()` resets state. |
| No voices (`voices.length === 0`) | Voices not loaded yet, or OS has no speech voices installed. | `await talkie.ready()`; on Linux install speech-dispatcher/voices; listen for `voiceschanged`. |
| Iframe speaks only after a click | Autoplay policy. | Start speech from a user gesture; add `allow="autoplay"` to the iframe. |
| Long text stops midway (Chrome) | Engine stall. | Already mitigated by chunking + keep-alive; try a lower `chunkLength`. |

**Manual testing matrix:** at minimum test Chrome/Edge desktop, Safari desktop,
Safari on a real iOS device (gestures!), Firefox (text fallback + synthesis),
and your target embedded WebView/iframe. Automated headless browsers generally
do not complete synthetic speech (`onend`) and often lack microphones — verify
voice flows manually.

**Automated tests:** the core is plain TypeScript. Mock
`window.speechSynthesis` / `SpeechRecognition` or test pure helpers
(`splitText`, `matchYesNo`, `resolveVoice`, `compileCommand`, `getSupport`)
directly — the repository's Vitest suite does both core and SSR rendering
tests.

## Production checklist

- [ ] HTTPS enabled; HSTS considered.
- [ ] Voice controls disabled or hidden when `support` says unavailable, with a
      clear explanation and a text alternative.
- [ ] `permission-denied`, `no-speech`, `timeout`, `audio-capture`, and
      `network` errors all produce actionable UI.
- [ ] Speech and microphone start from user gestures (especially iOS Safari).
- [ ] `ask()`/`confirm()` flows reviewed for iOS gesture constraints.
- [ ] Iframes use `allow="microphone; autoplay"` and matching
      `Permissions-Policy`.
- [ ] Privacy notice explains browser-vendor speech processing; network voices
      avoided or disclosed for sensitive text.
- [ ] Commands treat transcripts as untrusted input; destructive actions use
      `confirm()`.
- [ ] `destroy()`/unmount cleanup verified (no microphone left open after
      navigation).
- [ ] `TalkieProvider` wraps the app once; no duplicate providers creating
      competing recognition sessions.
- [ ] Manual test pass on Chrome, Edge, Safari (macOS + iOS), Firefox fallback,
      and target iframes/WebViews.
