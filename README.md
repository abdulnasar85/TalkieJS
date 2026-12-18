# TalkieJS 2.0

**Give your web apps a voice.** TalkieJS turns speech into commands and API
responses into speech using the browser's Web Speech API. Version 2 is a
ground-up rewrite of the original RequireJS/jQuery experiment as a typed,
zero-dependency core with first-class React bindings, hooks, and components.

- **Core entry (`talkiejs`)** — framework-agnostic, zero runtime dependencies,
  SSR-safe, ESM + CJS + TypeScript declarations.
- **React entry (`talkiejs/react`)** — provider, hooks, and accessible
  components. Marked with `'use client'` for Next.js App Router and other
  React Server Component frameworks.
- **Samples that run** — an interactive demo with an in-page usage guide, a
  plain HTML/JS sample, a Next.js App Router sample, and a minimal React + Vite
  consumer.

> **Publishing note — read before `npm publish`.** The `talkiejs` name on the
> public npm registry is currently used by an unrelated slideshow library
> (`ahomu/Talkie`). This repository keeps `"name": "talkiejs"` for local
> installs and private registries. Before publishing publicly, rename the
> package (for example `@your-scope/talkiejs`) or pick another unscoped name,
> and check the contents with `npm pack --dry-run`.

## Contents

- [Why TalkieJS](#why-talkiejs)
- [Install](#install)
- [Quick start: React](#quick-start-react)
- [Quick start: vanilla JavaScript](#quick-start-vanilla-javascript)
- [Voice → API in one flow](#voice--api-in-one-flow)
- [Samples](#samples)
- [Deploying the demo to Vercel](#deploying-the-demo-to-vercel)
- [Browser support and modern-environment notes](#browser-support-and-modern-environment-notes)
- [Package anatomy](#package-anatomy)
- [Development scripts](#development-scripts)
- [Documentation](#documentation)
- [Credits and license](#credits-and-license)

## Why TalkieJS

| Area | What TalkieJS 2 gives you |
| --- | --- |
| **Speech synthesis** | Promise-based `speak()` with a queue, long-text chunking, Chrome's long-utterance stall workaround (keep-alive + chunking), pause/resume/cancel, boundary events, and normalized errors. |
| **Speech recognition** | One-shot `listen()` with timeout, streaming `startListening()` sessions with interim results, continuous mode with safe auto-restart, and typed error codes. |
| **Voice commands** | A command registry that matches transcripts against strings, regular expressions (with named groups), or predicates — then routes them to your API handlers. |
| **Conversations** | `ask()` for one answer and `confirm()` for yes/no questions with configurable word lists and retries. |
| **Capability detection** | `talkie.support` / `getSupport()` reports synthesis, recognition, microphone, secure-context, voice count, an overall level, and human-readable notes. |
| **React** | `TalkieProvider`, `useTalkie`, `useSpeak`/`useSpeechSynthesis`, `useSpeechRecognition`, `useVoices`, `useTalkieState`, `useTalkieOptions`, `useTalkieEvent`, plus `SpeakButton`, `MicButton`, and `VoicePicker`. |
| **Today's environments** | SSR-safe core, hydration-safe hooks, `'use client'` React entry, ESM/CJS exports, full types, and no runtime dependencies. |

## Install

```bash
npm install talkiejs
```

React bindings require `react >= 18` (declared as an optional peer dependency).
The core entry works without React.

Until the package is published under a name you control, install it from this
repository:

```bash
# In this repository
npm install
npm run build

# Produce an installable tarball
npm pack

# In your app
npm install /path/to/talkiejs-2.0.0.tgz
```

The samples in `samples/` use `"talkiejs": "file:../.."` to consume the built
package locally.

## Quick start: React

Wrap your app (or the subtree that needs voice) in `TalkieProvider`.

```tsx
// app/layout.tsx (Next.js App Router) or src/main.tsx (Vite)
import { TalkieProvider } from 'talkiejs/react';

export function Providers({ children }: { children: React.ReactNode }) {
  return <TalkieProvider lang="en-US">{children}</TalkieProvider>;
}
```

Use hooks and components in any client component:

```tsx
'use client';

import { useState } from 'react';
import {
  MicButton,
  SpeakButton,
  VoicePicker,
  useSpeak,
  useTalkie,
} from 'talkiejs/react';

export function VoiceCard() {
  const talkie = useTalkie();
  const { speaking, paused, pause, resume, cancel, error, clearError } =
    useSpeak();
  const [heard, setHeard] = useState('');

  return (
    <section>
      <VoicePicker />

      <SpeakButton
        text="Hello! TalkieJS is speaking through your browser."
        speakOptions={{ rate: 1.05 }}
      />

      {speaking ? <button onClick={pause}>Pause</button> : null}
      {paused ? <button onClick={resume}>Resume</button> : null}
      {speaking || paused ? <button onClick={cancel}>Stop</button> : null}

      <MicButton
        stopWhileListening
        listenOptions={{ interimResults: true, timeout: 8000 }}
        onResult={(result) => setHeard(result.transcript)}
      />

      {heard ? <p>Heard: “{heard}”</p> : null}
      {error ? (
        <p role="alert">
          {error.message} <button onClick={clearError}>Dismiss</button>
        </p>
      ) : null}
    </section>
  );
}
```

When an app is in a Next.js Server Component, the `'use client'` directive
must be at the top of the file that uses hooks/components — the
`talkiejs/react` entry already carries its own `'use client'` boundary, so it
can be imported from Server Components (such as a layout) as well.

## Quick start: vanilla JavaScript

The core is framework-agnostic:

```ts
import { Talkie, defineCommand, toTalkieError } from 'talkiejs';

const talkie = new Talkie({ lang: 'en-US' });

// Voices load asynchronously in most browsers.
await talkie.ready();

await talkie.speak('Hello from TalkieJS!');

// Register a voice command.
talkie.registerCommand(
  defineCommand({
    name: 'weather',
    patterns: [/weather in (?<city>[\p{L}\s'-]+?)(?:\?|$)/iu, 'weather'],
    handler: async (_input, match) => {
      const city = match?.groups?.city?.trim() ?? 'London';
      const data = await fetch(`/api/weather?city=${encodeURIComponent(city)}`)
        .then((response) => response.json());
      return `It is ${data.temperature}°C and ${data.condition} in ${city}.`;
    },
  }),
);

// Listen for one command, then route it. `handle()` speaks string results.
try {
  const { transcript } = await talkie.listen({ timeout: 8000 });
  const result = await talkie.handle(transcript);
  console.log(result?.command.name, result?.result);
} catch (cause) {
  const error = toTalkieError(cause);
  if (!error.isAbort) console.error(error.code, error.message);
}

// Call when you are done (or let TalkieProvider manage it in React).
talkie.destroy();
```

The core can also be loaded without a bundler using an import map — see
[`samples/vanilla/`](samples/vanilla/).

## Voice → API in one flow

`confirm()` asks a yes/no question, retries unclear answers, and resolves
`true` or `false`:

```ts
const ok = await talkie.confirm('Should I order you a coffee?', {
  attempts: 2,
  timeout: 9000,
});

if (ok) {
  const order = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ item: 'coffee' }),
  }).then((response) => response.json());

  await talkie.speak(`Order ${order.id} is on its way.`);
}
```

`ask('What should I call you?')` is the open-ended counterpart. Both helpers
throw a `TalkieError` with a stable `code` (`timeout`, `no-speech`,
`no-match`, `permission-denied`, `unsupported`, …) so you can branch on the
failure instead of parsing messages.

## Samples

| Path | What it shows | How to run |
| --- | --- | --- |
| [`demo/`](demo/) | Full showcase app with six panes: speech playground, voice lab, voice → API commands (with text fallback), assistant flows (`ask`/`confirm`), a live environment check + integration guide, and in-page usage docs (install, React/Next.js/vanilla quick starts, commands, API map). | `npm run dev` |
| [`samples/vanilla/`](samples/vanilla/) | The core build in a plain HTML page via import map. No bundler, no framework. | `npm run build`, then serve the repo root (e.g. `npx serve .`) and open `/samples/vanilla/` |
| [`samples/nextjs/`](samples/nextjs/) | App Router: `TalkieProvider` in a Server Component layout, a client voice console, commands calling a Route Handler (`/api/weather`), and typed components. | `cd samples/nextjs && npm install && npm run dev` |
| [`samples/react-vite/`](samples/react-vite/) | Minimal Vite + React consumer importing the built package (voice todo list). | `cd samples/react-vite && npm install && npm run dev` |

Build the library (`npm run build`) before opening the vanilla sample or
installing the package in the sample apps. Microphone features require a secure
context (`https://` or `localhost`).

The samples are deliberately dependency-light (no CSS framework). Copy the
patterns, not necessarily the styles.

## Deploying the demo to Vercel

The repository ships a root [`vercel.json`](vercel.json), so the interactive
demo and its in-page usage guide can be hosted as a static site with HTTPS (and
therefore microphone access) without dashboard overrides:

1. Push the repository to GitHub.
2. In Vercel, choose **Add New… → Project** and import the repository.
3. Keep the root directory as `./` and deploy. Vercel runs `npm ci` and
   `npm run build:demo` on Node 24 (pinned by [`.nvmrc`](.nvmrc)), then
   publishes `demo/dist`.

To deploy from the command line instead: `npx vercel`.

`vercel.json` also sets `Permissions-Policy: microphone=(self),
autoplay=(self)` plus `X-Content-Type-Options` and `Referrer-Policy` headers.

## Browser support and modern-environment notes

| Capability | Chrome / Edge | Safari (macOS / iOS) | Firefox | WebViews |
| --- | --- | --- | --- | --- |
| Speech synthesis | Yes | Yes; must start from a user gesture on iOS | Yes | Varies |
| Speech recognition | Yes (commonly network-backed) | Yes; short turns, gesture required on iOS | Not available by default | Varies; often missing in in-app WebViews |
| Async voices | `voiceschanged` | `voiceschanged` + polling fallback | `voiceschanged` | Varies |
| Long utterances | Chunking + 9s keep-alive workaround | Chunking | Chunking | Chunking |

Key points for production:

- **Feature-detect at runtime.** `talkie.support` (or `getSupport()`) reports
  what the current browser exposes and includes plain-language notes.
- **Serve over HTTPS (or localhost).** Microphone access requires a secure
  context. See [docs/integration.md](docs/integration.md) for iframe and
  `Permissions-Policy` details.
- **Start from a user gesture.** iOS Safari and autoplay policies block
  automatic speech and microphone starts. `ask()`/`confirm()` work on desktop
  browsers; on iOS-critical flows wire `speak()` and `startListening()` (or
  the bundled buttons) directly to a click handler.
- **Always keep a text fallback.** Firefox (and several WebViews) do not expose
  speech recognition. Disable mic controls when unsupported and let users type
  the same commands.
- **Be explicit about voice privacy.** `voice.localService === true` means
  on-device synthesis; otherwise a browser vendor service may be used. Speech
  recognition in Chrome/Edge/Safari commonly uses a cloud service provided by
  the browser vendor. TalkieJS itself sends no data anywhere.
- **Not for React Native / Node.** The Web Speech API is a browser API. Import
  is SSR-safe (nothing touches `window` at module load or during server
  render), but speech only works in a browser document.

Full integration guidance, a production checklist, and troubleshooting live in
[docs/integration.md](docs/integration.md).

## Package anatomy

```
talkiejs                 → dist/index.js | dist/index.cjs | dist/types/index.d.ts
talkiejs/react           → dist/react.js | dist/react.cjs | dist/types/react/index.d.ts
talkiejs/package.json
```

- The React entry re-exports the entire core plus the React bindings.
- `dist/react.js` and `dist/react.cjs` begin with `'use client';`.
- Both entries share an internal chunk emitted by Vite (`src-*.js` / `src-*.cjs`);
  publish the whole `dist/` folder (already covered by `"files"`).
- `"sideEffects": false` lets bundlers tree-shake unused exports.
- Source maps and `.d.ts.map` files are included.

```ts
// Core only — no React in the dependency graph
import { Talkie, defineCommand, getSupport } from 'talkiejs';

// React bindings (also re-export everything from the core)
import { TalkieProvider, useSpeak, MicButton } from 'talkiejs/react';
```

## Development scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite demo app (imports source via aliases). |
| `npm run build` | Clean `dist/`, emit declarations (`build:types`), then bundle the library (`build:lib`). |
| `npm run build:demo` | Production build of the demo app into `demo/dist/`. |
| `npm run preview` | Preview the built demo. |
| `npm run typecheck` | Type-check the library, tests, demo, and configs. |
| `npm test` | Run the Vitest suite once (core, commands, SSR rendering). |
| `npm run test:watch` | Run Vitest in watch mode. |

Requirements for development: Node 20.19+ or 22.12+ (Vite 8's requirement; tested on Node 24), npm 10+.

## Documentation

- [API reference](docs/api.md) — every export, option, event, error code, hook,
  and component prop.
- [Integration guide](docs/integration.md) — Next.js, Vite, vanilla, iframes,
  CSP/Permissions-Policy, iOS, privacy, accessibility, and troubleshooting.
- [Migration guide](docs/migration.md) — moving from the original
  RequireJS/jQuery TalkieJS to version 2.

## Credits and license

Original TalkieJS concept and implementation by Mohamed Abdul Nasar
(`abdul.nasar85@gmail.com`). Version 2 rewrite is distributed under the
[MIT License](LICENSE).
