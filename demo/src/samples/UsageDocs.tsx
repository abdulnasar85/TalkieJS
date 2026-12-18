import type { TabId } from '../App';
import { CodeBlock } from '../components/CodeBlock';

export interface UsageDocsProps {
  onNavigate: (tab: TabId) => void;
}

const INSTALL_SNIPPET = `# From a checkout of this repository
npm install
npm run build
npm pack

# In your app — once published under your name or scope
npm install @your-scope/talkiejs

# Or install the local tarball directly
npm install /path/to/talkiejs-2.0.0.tgz`;

const REACT_PROVIDER_SNIPPET = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TalkieProvider } from 'talkiejs/react';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TalkieProvider lang="en-US" rate={1.05}>
      <App />
    </TalkieProvider>
  </StrictMode>,
);`;

const REACT_COMPONENT_SNIPPET = `import {
  MicButton,
  SpeakButton,
  VoicePicker,
  useSpeak,
} from 'talkiejs/react';

export function VoiceCard() {
  const { speaking, paused, pause, resume, cancel, error, clearError } =
    useSpeak();

  return (
    <section>
      <VoicePicker />
      <SpeakButton text="Hello from TalkieJS!" />
      <MicButton
        stopWhileListening
        listenOptions={{ interimResults: true, timeout: 8000 }}
        onResult={(result) => console.log('Heard:', result.transcript)}
      />

      {speaking ? <button onClick={pause}>Pause</button> : null}
      {paused ? <button onClick={resume}>Resume</button> : null}
      {speaking || paused ? <button onClick={cancel}>Stop</button> : null}

      {error ? (
        <p role="alert">
          {error.message} <button onClick={clearError}>Dismiss</button>
        </p>
      ) : null}
    </section>
  );
}`;

const NEXT_LAYOUT_SNIPPET = `// app/layout.tsx — Server Component
import type { ReactNode } from 'react';
import { TalkieProvider } from 'talkiejs/react';
import './globals.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TalkieProvider lang="en-US">{children}</TalkieProvider>
      </body>
    </html>
  );
}`;

const NEXT_CLIENT_SNIPPET = `// app/components/VoiceBox.tsx
'use client';

import { SpeakButton, useSpeechRecognition } from 'talkiejs/react';

export function VoiceBox() {
  const { listening, transcript, start, stop, supported } =
    useSpeechRecognition({ interimResults: true, timeout: 8000 });

  return (
    <div>
      <SpeakButton text="Hello from Next.js!" />
      <button
        type="button"
        disabled={!supported}
        onClick={() => (listening ? stop() : start())}
      >
        {listening ? 'Stop listening…' : 'Listen'}
      </button>
      {transcript ? <p aria-live="polite">{transcript}</p> : null}
    </div>
  );
}`;

const CORE_SNIPPET = `import { Talkie, defineCommand } from 'talkiejs';

const talkie = new Talkie({ lang: 'en-US' });

// Voices load asynchronously in most browsers.
await talkie.ready();

await talkie.speak('Hello from TalkieJS!');

talkie.registerCommand(
  defineCommand({
    name: 'weather',
    patterns: [/weather in (?<city>[\\p{L}\\s'-]+?)(?:\\?|$)/iu, 'forecast'],
    handler: async (_input, match) => {
      const city = match?.groups?.city?.trim() || 'London';
      const data = await fetch(
        \`/api/weather?city=\${encodeURIComponent(city)}\`
      ).then((response) => response.json());
      return \`It is \${data.temperature}°C and \${data.condition} in \${city}.\`;
    },
  }),
);

// Listen for one answer, route it to a command, and speak its result.
const { transcript } = await talkie.listen({ timeout: 8000 });
await talkie.handle(transcript);

talkie.destroy();`;

const CONVERSATION_SNIPPET = `import { toTalkieError, type Talkie } from 'talkiejs';

export async function orderCoffee(talkie: Talkie) {
  try {
    const name = await talkie.ask('What should I call you?');

    const confirmed = await talkie.confirm(
      \`Nice to meet you, \${name}. Should I order you a coffee?\`,
      { attempts: 2, timeout: 9000 },
    );

    if (!confirmed) {
      await talkie.speak('No problem. Maybe next time.');
      return;
    }

    const order = await fetch('/api/orders', { method: 'POST' })
      .then((response) => response.json());
    await talkie.speak(\`Order \${order.id} is on its way.\`);
  } catch (cause) {
    const error = toTalkieError(cause);
    if (!error.isAbort) console.error(error.code, error.message);
  }
}`;

const OPTIONS_SNIPPET = `import { Talkie, DEFAULT_YES_WORDS, DEFAULT_NO_WORDS } from 'talkiejs';

const talkie = new Talkie({
  lang: 'en-US',          // default
  voice: undefined,       // auto: match lang, then default, then first voice
  rate: 1,                // clamped 0.1 – 10
  pitch: 1,               // clamped 0 – 2
  volume: 1,              // clamped 0 – 1
  continuous: false,      // keep listening across turns
  interimResults: true,   // emit partial transcripts
  maxAlternatives: 1,
  autoRestart: true,      // restart continuous sessions after browser end
  voicesTimeout: 1500,    // ms to wait for voiceschanged
  chunkLength: 220,       // split long text (effective minimum 40)
  yesWords: DEFAULT_YES_WORDS,
  noWords: DEFAULT_NO_WORDS,
  sorryMessage: 'Sorry, I could not understand what you said.',
});`;

const EVENTS: Array<[string, string]> = [
  ['statechange', 'Synthesis or recognition state changed.'],
  ['voiceschanged', 'The loaded voice list changed.'],
  ['optionschange', 'configure() produced a different resolved snapshot.'],
  ['speakstart', 'The first chunk of a speak() job started.'],
  ['speakend', 'All chunks of a speak() job finished.'],
  ['speakerror', 'Synthesis failed (not fired for cancellation).'],
  ['speechboundary', 'Browser boundary event while speaking (word/char progress).'],
  ['listenstart', 'A recognition session started.'],
  ['listenend', 'A recognition session finished.'],
  ['interim', 'Interim transcript while the user is speaking.'],
  ['result', 'A final recognition result arrived.'],
  ['recognitionerror', 'Recognition failed, including unsupported.'],
];

const ERRORS: Array<[string, string]> = [
  ['unsupported', 'Speech synthesis or recognition is not available here.'],
  ['permission-denied', 'Microphone blocked by the user, an insecure context, or an iframe policy.'],
  ['no-speech', 'No speech detected, or listen() ended before a final result.'],
  ['timeout', 'No final result arrived within the timeout.'],
  ['audio-capture', 'No microphone was found or the OS could not open it.'],
  ['network', 'The browser’s recognition service was unreachable.'],
  ['language-not-supported', 'The requested language or voice is unavailable.'],
  ['speech-error', 'Other synthesis failure (including network voices).'],
  ['no-match', 'confirm() could not classify the answer as yes or no.'],
  ['interrupted', 'Speech was cancelled or replaced by interrupt: true.'],
  ['aborted', 'The operation was aborted or the instance destroyed.'],
  ['unknown', 'Anything that could not be mapped to a known code.'],
];

const DOC_LINKS = [
  {
    href: 'https://github.com/abdulnasar85/TalkieJS/blob/master/docs/api.md',
    title: 'API reference ↗',
    description:
      'Every export, option, event, error code, hook, and component prop.',
  },
  {
    href: 'https://github.com/abdulnasar85/TalkieJS/blob/master/docs/integration.md',
    title: 'Integration guide ↗',
    description:
      'SSR, iframes, Permissions-Policy, privacy, accessibility, testing, and troubleshooting.',
  },
  {
    href: 'https://github.com/abdulnasar85/TalkieJS/blob/master/docs/migration.md',
    title: 'Migration guide ↗',
    description:
      'Move from the original RequireJS/jQuery TalkieJS to version 2.',
  },
  {
    href: 'https://github.com/abdulnasar85/TalkieJS/tree/master/samples',
    title: 'Samples ↗',
    description:
      'Next.js App Router, React + Vite, and plain HTML with an import map.',
  },
];

export function UsageDocs({ onNavigate }: UsageDocsProps) {
  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="usage-heading">
        <div className="card-head">
          <div>
            <p className="card-kicker">Documentation</p>
            <h2 id="usage-heading">Usage guide</h2>
          </div>
          <span className="pill pill-accent">v2.0.0</span>
        </div>
        <p className="lead">
          TalkieJS ships as two entry points: a dependency-free core and optional
          React bindings. Install the package, wrap your app in{' '}
          <code className="inline-code">TalkieProvider</code>, then speak,
          listen, and route voice commands with hooks or the core API. The
          snippets below are copy-ready — every live sample in the other tabs
          runs on this same build.
        </p>
        <nav className="doc-jump" aria-label="Usage guide sections">
          <a className="chip" href="#usage-install">Install</a>
          <a className="chip" href="#usage-react">React</a>
          <a className="chip" href="#usage-next">Next.js</a>
          <a className="chip" href="#usage-core">Core &amp; vanilla</a>
          <a className="chip" href="#usage-commands">Commands</a>
          <a className="chip" href="#usage-api">API map</a>
          <a className="chip" href="#usage-integration">Integration</a>
        </nav>
        <div className="callout">
          <strong>See it in action.</strong> Every other tab is a working
          example: speech playback, voices, voice → API commands, and the
          ask/confirm assistant. Check the Environment tab for a live capability
          report in this browser.
          <div className="actions doc-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('speech')}
            >
              Speech basics
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('api')}
            >
              Voice → API
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('environment')}
            >
              Environment
            </button>
          </div>
        </div>
      </section>

      <section
        id="usage-install"
        className="card stack doc-anchor"
        aria-labelledby="usage-install-heading"
      >
        <div>
          <p className="card-kicker">01 · Install</p>
          <h2 id="usage-install-heading">Add TalkieJS to your project</h2>
        </div>
        <p className="lead">
          The core has zero runtime dependencies. React bindings declare{' '}
          <code className="inline-code">react &gt;= 18</code> as an optional
          peer dependency, so apps that only use the core never pull React in.
        </p>
        <CodeBlock code={INSTALL_SNIPPET} filename="Terminal" />
        <div className="doc-entries">
          <div className="doc-entry">
            <h3><code>talkiejs</code></h3>
            <p>
              Core entry — ESM, CJS, and TypeScript types. Framework-agnostic
              and SSR-safe: no <code>window</code> access at import time or in
              the constructor.
            </p>
          </div>
          <div className="doc-entry">
            <h3><code>talkiejs/react</code></h3>
            <p>
              React entry — provider, hooks, and accessible components.
              Re-exports the core and begins with <code>&apos;use client&apos;;</code>{' '}
              for React Server Component frameworks.
            </p>
          </div>
          <div className="doc-entry">
            <h3><code>talkiejs/package.json</code></h3>
            <p>
              Package manifest, exported for tools that need to read it (version
              checks, bundler diagnostics, and so on).
            </p>
          </div>
        </div>
        <p className="hint">
          <strong>Publishing note:</strong> the public npm name{' '}
          <code className="inline-code">talkiejs</code> is currently taken by an
          unrelated package. Rename or scope this package before publishing, or
          install a local tarball in the meantime. The samples in this repository
          consume the local build via <code className="inline-code">file:../..</code>.
        </p>
      </section>

      <div className="grid-2">
        <section
          id="usage-react"
          className="card stack doc-anchor"
          aria-labelledby="usage-react-heading"
        >
          <div>
            <p className="card-kicker">02 · React</p>
            <h2 id="usage-react-heading">Provider, hooks, and buttons</h2>
          </div>
          <p className="lead">
            One <code className="inline-code">TalkieProvider</code> per app owns
            the <code className="inline-code">Talkie</code> instance, loads
            voices, applies option props, and cleans up on unmount.
          </p>
          <CodeBlock code={REACT_PROVIDER_SNIPPET} filename="main.tsx" />
          <CodeBlock code={REACT_COMPONENT_SNIPPET} filename="VoiceCard.tsx" />
          <ul className="notes">
            <li>
              <span aria-hidden="true">🎙️</span>
              <span>
                <strong>Recognition hook.</strong>{' '}
                <code className="inline-code">useSpeechRecognition()</code>{' '}
                returns <code className="inline-code">start</code>,{' '}
                <code className="inline-code">stop</code>,{' '}
                <code className="inline-code">abort</code>,{' '}
                <code className="inline-code">toggle</code>,{' '}
                <code className="inline-code">interimTranscript</code>,{' '}
                <code className="inline-code">transcript</code>, and{' '}
                <code className="inline-code">error</code>. Defaults passed to
                the hook merge into every session.
              </span>
            </li>
            <li>
              <span aria-hidden="true">🛡️</span>
              <span>
                <strong>Unsupported browsers.</strong> Hooks expose{' '}
                <code className="inline-code">supported</code>, and the buttons
                disable themselves with an explanatory title. Always keep a text
                alternative.
              </span>
            </li>
            <li>
              <span aria-hidden="true">⚠️</span>
              <span>
                <strong>Errors.</strong>{' '}
                <code className="inline-code">speak()</code> from{' '}
                <code className="inline-code">useSpeak()</code> sets{' '}
                <code className="inline-code">error</code> and rethrows
                non-abort failures — catch it when calling directly. Aborts
                resolve silently.
              </span>
            </li>
          </ul>
        </section>

        <section
          id="usage-next"
          className="card stack doc-anchor"
          aria-labelledby="usage-next-heading"
        >
          <div>
            <p className="card-kicker">03 · Next.js</p>
            <h2 id="usage-next-heading">App Router ready</h2>
          </div>
          <p className="lead">
            The React entry is marked{' '}
            <code className="inline-code">&apos;use client&apos;;</code>, so a
            Server Component layout can import{' '}
            <code className="inline-code">TalkieProvider</code> directly. Add{' '}
            <code className="inline-code">&apos;use client&apos;;</code> to
            your own files that call hooks.
          </p>
          <CodeBlock code={NEXT_LAYOUT_SNIPPET} filename="app/layout.tsx" />
          <CodeBlock
            code={NEXT_CLIENT_SNIPPET}
            filename="app/components/VoiceBox.tsx"
          />
          <ul className="notes">
            <li>
              <span aria-hidden="true">💧</span>
              <span>
                <strong>Hydration-safe.</strong> During SSR and the hydration
                render, hooks report{' '}
                <code className="inline-code">supported: false</code> and{' '}
                <code className="inline-code">loading: true</code>, so server
                and client markup match. Real values appear after hydration.
              </span>
            </li>
            <li>
              <span aria-hidden="true">🗺️</span>
              <span>
                <strong>Routes and APIs.</strong> Keep pages as Server
                Components and call your Route Handlers from command handlers —
                see{' '}
                <code className="inline-code">
                  samples/nextjs/app/api/weather/route.ts
                </code>
                .
              </span>
            </li>
            <li>
              <span aria-hidden="true">📦</span>
              <span>
                <strong>Static export.</strong> Works with{' '}
                <code className="inline-code">output: &apos;export&apos;</code>{' '}
                and the Pages Router (wrap{' '}
                <code className="inline-code">_app.tsx</code> in the provider).
              </span>
            </li>
          </ul>
        </section>
      </div>

      <section
        id="usage-core"
        className="card stack doc-anchor"
        aria-labelledby="usage-core-heading"
      >
        <div>
          <p className="card-kicker">04 · Core &amp; vanilla JS</p>
          <h2 id="usage-core-heading">No framework required</h2>
        </div>
        <p className="lead">
          Import the core in vanilla ES modules, Vue, Svelte, Astro, or any
          other stack. Create one instance per page or component, call{' '}
          <code className="inline-code">ready()</code> to wait for voices, and{' '}
          <code className="inline-code">destroy()</code> when you are finished.
        </p>
        <div className="grid-2">
          <CodeBlock code={CORE_SNIPPET} filename="voice.ts" />
          <CodeBlock code={CONVERSATION_SNIPPET} filename="conversation.ts" />
        </div>
        <ul className="notes">
          <li>
            <span aria-hidden="true">⏳</span>
            <span>
              <strong>Voices load asynchronously.</strong> Call{' '}
              <code className="inline-code">await talkie.ready()</code> before
              resolving a voice by name or rendering a picker.{' '}
              <code className="inline-code">loadVoices()</code> refreshes the
              list; <code className="inline-code">getVoices()</code> reads it.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🧵</span>
            <span>
              <strong>Queue vs. interrupt.</strong>{' '}
              <code className="inline-code">speak()</code> queues behind
              current speech by default; pass{' '}
              <code className="inline-code">interrupt: true</code> to replace
              it. Long text is chunked automatically (default 220 characters),
              and Chromium gets a keep-alive for long utterances.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🎧</span>
            <span>
              <strong>Sessions.</strong>{' '}
              <code className="inline-code">listen()</code> resolves with the
              first final result and defaults to a 10-second timeout.{' '}
              <code className="inline-code">startListening()</code> returns a
              streaming session with{' '}
              <code className="inline-code">stop()</code> and{' '}
              <code className="inline-code">abort()</code>; enable{' '}
              <code className="inline-code">continuous: true</code> to
              auto-restart when the browser ends recognition.
            </span>
          </li>
          <li>
            <span aria-hidden="true">📱</span>
            <span>
              <strong>iOS Safari.</strong> Start speech and recognition directly
              from a click or tap.{' '}
              <code className="inline-code">ask()</code> and{' '}
              <code className="inline-code">confirm()</code> are fine on
              desktop browsers; on iOS-critical flows call{' '}
              <code className="inline-code">speak()</code> and{' '}
              <code className="inline-code">startListening()</code> inside the
              gesture instead.
            </span>
          </li>
        </ul>
      </section>

      <section
        id="usage-commands"
        className="card stack doc-anchor"
        aria-labelledby="usage-commands-heading"
      >
        <div>
          <p className="card-kicker">05 · Commands</p>
          <h2 id="usage-commands-heading">Route “voice → API” with commands</h2>
        </div>
        <p className="lead">
          A command pairs match patterns with an async handler. Register
          commands once (for example in an effect) and route transcripts from
          recognition or a text fallback through the same{' '}
          <code className="inline-code">handle()</code> call. Handlers can fetch
          your API and return a string for TalkieJS to speak.
        </p>
        <div className="table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Pattern</th>
                <th scope="col">How it matches</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>&apos;weather&apos; (string)</code></td>
                <td>
                  Case-insensitive <strong>whole-word or phrase</strong> match
                  anywhere in the transcript: “weather” matches “What&apos;s
                  the weather?” but not “weatherproof”.
                </td>
              </tr>
              <tr>
                <td><code>/weather in (?&lt;city&gt;…)/iu</code></td>
                <td>
                  <code>exec()</code> against the trimmed transcript. Named
                  groups arrive in <code>match.groups</code>;{' '}
                  <code>g</code> and <code>y</code> flags are stripped so
                  matching stays stateless.
                </td>
              </tr>
              <tr>
                <td><code>(input) =&gt; boolean</code></td>
                <td>
                  Predicate function evaluated on the raw transcript; a thrown
                  error counts as no match.
                </td>
              </tr>
              <tr>
                <td>omitted</td>
                <td>Catch-all: matches every non-empty input.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="notes">
          <li>
            <span aria-hidden="true">1️⃣</span>
            <span>
              <strong>First match wins</strong> in registration order.
              Registering an existing{' '}
              <code className="inline-code">name</code> replaces that command in
              place.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🗣️</span>
            <span>
              <strong>Automatic speech.</strong>{' '}
              <code className="inline-code">handle()</code> speaks a non-empty
              string returned by the handler; use{' '}
              <code className="inline-code">
                speak: (result) =&gt; string
              </code>{' '}
              for custom phrasing or{' '}
              <code className="inline-code">speak: false</code> to stay silent.{' '}
              <code className="inline-code">dispatch()</code> never speaks.
            </span>
          </li>
          <li>
            <span aria-hidden="true">⌨️</span>
            <span>
              <strong>Text fallback.</strong> Wire a form to the same{' '}
              <code className="inline-code">talkie.handle(typed)</code> call so
              every command works without a microphone. The Voice → API tab
              demonstrates it.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🔐</span>
            <span>
              <strong>Treat transcripts as untrusted input.</strong> Validate
              extracted parameters at your API boundary, and use{' '}
              <code className="inline-code">confirm()</code> before destructive
              actions.
            </span>
          </li>
        </ul>
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('api')}
          >
            Try the Voice → API sample
          </button>
        </div>
      </section>

      <section
        id="usage-api"
        className="card stack doc-anchor"
        aria-labelledby="usage-api-heading"
      >
        <div>
          <p className="card-kicker">06 · API map</p>
          <h2 id="usage-api-heading">Quick reference</h2>
        </div>
        <p className="lead">
          The essentials at a glance. The full reference — every option, event,
          type, helper, and error code — lives in{' '}
          <a
            href="https://github.com/abdulnasar85/TalkieJS/blob/master/docs/api.md"
            target="_blank"
            rel="noreferrer"
          >
            docs/api.md
          </a>
          .
        </p>
        <div className="grid-2">
          <div className="stack">
            <h3 className="subheading">
              Core: <code className="inline-code">talkie.*</code>
            </h3>
            <div className="table-wrap">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>speak(text, opts?)</code></td>
                    <td>
                      Speaks text; resolves when all chunks finish. Queues by
                      default; <code>interrupt: true</code> replaces current
                      speech. Rejects with <code>TalkieError</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>pause()</code> / <code>resume()</code></td>
                    <td>Pause or resume the active utterance; both return a boolean.</td>
                  </tr>
                  <tr>
                    <td><code>cancel()</code> / <code>stop()</code></td>
                    <td>
                      <code>cancel()</code> rejects current and queued speech
                      with <code>interrupted</code>; <code>stop()</code> also
                      stops recognition.
                    </td>
                  </tr>
                  <tr>
                    <td><code>listen(opts?)</code></td>
                    <td>
                      One-shot recognition; resolves with{' '}
                      <code>
                        {'{ transcript, confidence, alternatives, isFinal }'}
                      </code>
                      . Default timeout 10s.
                    </td>
                  </tr>
                  <tr>
                    <td><code>startListening(opts?)</code></td>
                    <td>
                      Streaming <code>RecognitionSession</code> with{' '}
                      <code>stop()</code> / <code>abort()</code>.{' '}
                      <code>continuous: true</code> auto-restarts after the
                      browser ends.
                    </td>
                  </tr>
                  <tr>
                    <td><code>ask(q, opts?)</code></td>
                    <td>Speaks a question, then returns the recognized answer.</td>
                  </tr>
                  <tr>
                    <td><code>confirm(q, opts?)</code></td>
                    <td>
                      Yes/no question; retries unclear answers up to{' '}
                      <code>attempts</code> (default 2) and resolves{' '}
                      <code>true</code> or <code>false</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>registerCommand(cmd)</code></td>
                    <td>
                      Registers or replaces a command. Returns an unregister
                      function.
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>dispatch(input)</code> / <code>handle(input)</code>
                    </td>
                    <td>
                      Runs the first matching command; <code>handle()</code>{' '}
                      also speaks the returned string.
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>ready(timeout?)</code> / <code>loadVoices()</code>
                    </td>
                    <td>
                      Waits for async voice loading, or reloads the list.{' '}
                      <code>getVoices()</code> reads the current voices.
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>configure(partial)</code> / <code>setVoice(v)</code>
                    </td>
                    <td>
                      Updates resolved options and emits{' '}
                      <code>optionschange</code> only when something changed.
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>on</code> / <code>once</code> / <code>off</code>
                    </td>
                    <td>
                      Subscribe to typed events. <code>on()</code> returns an
                      unsubscribe function.
                    </td>
                  </tr>
                  <tr>
                    <td><code>support</code> / <code>state</code></td>
                    <td>
                      Live capability report and current{' '}
                      <code>&apos;idle&apos; | &apos;speaking&apos; | &apos;paused&apos; | &apos;listening&apos;</code>{' '}
                      state.
                    </td>
                  </tr>
                  <tr>
                    <td><code>destroy()</code></td>
                    <td>
                      Cancels everything, removes browser listeners, unregisters
                      commands, and clears listeners.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="stack">
            <h3 className="subheading">
              React: <code className="inline-code">talkiejs/react</code>
            </h3>
            <div className="table-wrap">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th scope="col">Export</th>
                    <th scope="col">Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>TalkieProvider</code></td>
                    <td>
                      Creates one <code>Talkie</code> per provider, applies
                      option props, loads voices, and destroys it on unmount.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useTalkie()</code></td>
                    <td>
                      The provider&apos;s <code>Talkie</code> instance. Throws
                      outside a provider.
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>useSpeak()</code> /{' '}
                      <code>useSpeechSynthesis()</code>
                    </td>
                    <td>
                      Speech state and controls: <code>speak</code>,{' '}
                      <code>cancel</code>, <code>pause</code>,{' '}
                      <code>resume</code>, <code>speaking</code>,{' '}
                      <code>paused</code>, <code>voices</code>,{' '}
                      <code>error</code>, <code>clearError</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useSpeechRecognition(defaults?)</code></td>
                    <td>
                      Recognition state and controls: <code>supported</code>,{' '}
                      <code>listening</code>, <code>interimTranscript</code>,{' '}
                      <code>transcript</code>, <code>results</code>,{' '}
                      <code>error</code>, <code>start</code>,{' '}
                      <code>stop</code>, <code>abort</code>,{' '}
                      <code>toggle</code>, <code>reset</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useVoices()</code></td>
                    <td>
                      <code>{'{ voices, loading, supported, refresh }'}</code>;
                      follows <code>voiceschanged</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useTalkieState()</code></td>
                    <td>
                      Reactive state via <code>useSyncExternalStore</code>;
                      server snapshot is <code>idle</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useTalkieOptions()</code></td>
                    <td>
                      Reactive resolved options snapshot; server snapshot is{' '}
                      <code>{'{}'}</code>.
                    </td>
                  </tr>
                  <tr>
                    <td><code>useTalkieEvent(event, handler)</code></td>
                    <td>
                      Subscribes to a core event for the component&apos;s
                      lifetime without stale closures.
                    </td>
                  </tr>
                  <tr>
                    <td><code>&lt;SpeakButton /&gt;</code></td>
                    <td>
                      Speak/stop button with <code>text</code>,{' '}
                      <code>speakOptions</code>,{' '}
                      <code>stopWhileSpeaking</code>, <code>onSpeak</code>,{' '}
                      <code>onError</code>. Disabled when unsupported or text is
                      empty.
                    </td>
                  </tr>
                  <tr>
                    <td><code>&lt;MicButton /&gt;</code></td>
                    <td>
                      Listen/stop button with <code>listenOptions</code>,{' '}
                      <code>stopWhileListening</code>,{' '}
                      <code>onResult</code>, <code>onInterim</code>,{' '}
                      <code>onError</code>. Disabled when unsupported.
                    </td>
                  </tr>
                  <tr>
                    <td><code>&lt;VoicePicker /&gt;</code></td>
                    <td>
                      Language-grouped native select with on-device/network
                      labels and an optional auto option.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="grid-2">
          <details className="doc-details">
            <summary>Options and defaults</summary>
            <div className="doc-details-body">
              <CodeBlock
                code={OPTIONS_SNIPPET}
                filename="All options (defaults shown)"
              />
            </div>
          </details>
          <details className="doc-details">
            <summary>Events ({EVENTS.length})</summary>
            <div className="doc-details-body">
              <ul className="doc-rows">
                {EVENTS.map(([name, description]) => (
                  <li key={name}>
                    <code>{name}</code>
                    <span>{description}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
        <details className="doc-details">
          <summary>Error codes ({ERRORS.length})</summary>
          <div className="doc-details-body">
            <ul className="doc-rows">
              {ERRORS.map(([code, description]) => (
                <li key={code}>
                  <code>{code}</code>
                  <span>{description}</span>
                </li>
              ))}
            </ul>
            <p className="hint">
              Every rejection is a{' '}
              <code className="inline-code">TalkieError</code> with a stable{' '}
              <code className="inline-code">code</code>, a readable{' '}
              <code className="inline-code">message</code>, and an{' '}
              <code className="inline-code">isAbort</code> flag for{' '}
              <code className="inline-code">interrupted</code> /{' '}
              <code className="inline-code">aborted</code>. Normalize unknown
              thrown values with <code className="inline-code">toTalkieError()</code>.
            </p>
          </div>
        </details>
      </section>

      <section
        id="usage-integration"
        className="card stack doc-anchor"
        aria-labelledby="usage-integration-heading"
      >
        <div>
          <p className="card-kicker">07 · Integration</p>
          <h2 id="usage-integration-heading">Run it safely in production</h2>
        </div>
        <p className="lead">
          The Web Speech API is implemented by the browser, not TalkieJS. Plan
          for permissions, autoplay policies, and engines that differ between
          browsers and operating systems.
        </p>
        <ul className="checklist">
          <li>
            <span aria-hidden="true">🔒</span>
            <div>
              <strong>HTTPS or localhost.</strong> Microphone access requires a
              secure context. Most static hosts provide HTTPS automatically.
            </div>
          </li>
          <li>
            <span aria-hidden="true">👆</span>
            <div>
              <strong>Start from a user gesture.</strong> iOS Safari needs a
              tap or click to start audio and the microphone. Use{' '}
              <code className="inline-code">MicButton</code> or call{' '}
              <code className="inline-code">startListening()</code> from a
              click handler; prefer that over{' '}
              <code className="inline-code">ask()</code> there.
            </div>
          </li>
          <li>
            <span aria-hidden="true">🧯</span>
            <div>
              <strong>Keep a text fallback.</strong> Firefox and many WebViews
              do not expose speech recognition. Disable or hide mic controls
              using <code className="inline-code">support</code>, and accept
              typed commands.
            </div>
          </li>
          <li>
            <span aria-hidden="true">🪟</span>
            <div>
              <strong>Iframes need explicit permission.</strong> Add{' '}
              <code className="inline-code">
                allow=&quot;microphone; autoplay&quot;
              </code>{' '}
              and a matching{' '}
              <code className="inline-code">Permissions-Policy</code> header
              on the embedding page.
            </div>
          </li>
          <li>
            <span aria-hidden="true">🔐</span>
            <div>
              <strong>Voice privacy.</strong>{' '}
              <code className="inline-code">
                voice.localService === true
              </code>{' '}
              means synthesis is on-device; otherwise a browser vendor service
              may process the text. Chrome and Edge recognition is commonly
              network-backed. TalkieJS itself sends no data anywhere.
            </div>
          </li>
        </ul>
        <div className="actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('environment')}
          >
            Check this browser&apos;s support
          </button>
          <a
            className="btn btn-ghost btn-sm"
            href="https://github.com/abdulnasar85/TalkieJS/blob/master/docs/integration.md"
            target="_blank"
            rel="noreferrer"
          >
            Full integration guide ↗
          </a>
        </div>
      </section>

      <section className="card stack" aria-labelledby="usage-links-heading">
        <div>
          <p className="card-kicker">Keep reading</p>
          <h2 id="usage-links-heading">Full documentation &amp; source</h2>
        </div>
        <div className="doc-links">
          {DOC_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noreferrer"
            >
              <strong>{link.title}</strong>
              <span>{link.description}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
