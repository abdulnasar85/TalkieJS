import { useMemo } from 'react';
import { getBrowserName, type SupportLevel } from 'talkiejs';
import { useTalkie, useVoices } from 'talkiejs/react';
import { CodeBlock } from '../components/CodeBlock';
import { StatePill } from '../components/StatePill';

interface MatrixCell {
  text: string;
  tone: 'yes' | 'partial' | 'no';
}

interface MatrixRow {
  feature: string;
  chrome: MatrixCell;
  safari: MatrixCell;
  firefox: MatrixCell;
  webviews: MatrixCell;
}

const MATRIX: MatrixRow[] = [
  {
    feature: 'Text-to-speech (speechSynthesis)',
    chrome: { text: 'Yes', tone: 'yes' },
    safari: { text: 'Yes · gesture on iOS', tone: 'yes' },
    firefox: { text: 'Yes', tone: 'yes' },
    webviews: { text: 'Varies', tone: 'partial' },
  },
  {
    feature: 'Speech-to-text (SpeechRecognition)',
    chrome: { text: 'Yes', tone: 'yes' },
    safari: { text: 'Yes · short turns', tone: 'yes' },
    firefox: { text: 'No', tone: 'no' },
    webviews: { text: 'Varies', tone: 'partial' },
  },
  {
    feature: 'Async voice loading',
    chrome: { text: 'voiceschanged', tone: 'yes' },
    safari: { text: 'voiceschanged + polling', tone: 'yes' },
    firefox: { text: 'voiceschanged', tone: 'yes' },
    webviews: { text: 'Varies', tone: 'partial' },
  },
  {
    feature: 'Continuous listening',
    chrome: { text: 'Auto-restart', tone: 'yes' },
    safari: { text: 'Limited', tone: 'partial' },
    firefox: { text: 'Not available', tone: 'no' },
    webviews: { text: 'Varies', tone: 'partial' },
  },
  {
    feature: 'Long utterances',
    chrome: { text: 'Chunking + keep-alive', tone: 'yes' },
    safari: { text: 'Chunking', tone: 'yes' },
    firefox: { text: 'Chunking', tone: 'yes' },
    webviews: { text: 'Chunking', tone: 'partial' },
  },
];

const LEVEL_COPY: Record<
  SupportLevel,
  { label: string; className: string; summary: string }
> = {
  full: {
    label: 'Full support',
    className: 'pill pill-good',
    summary: 'Speech synthesis and speech recognition are both available in this browser.',
  },
  partial: {
    label: 'Partial support',
    className: 'pill pill-warn',
    summary: 'One half of the voice loop is available here. Check the notes below.',
  },
  none: {
    label: 'Not supported',
    className: 'pill pill-bad',
    summary: 'The Web Speech API is not exposed in this environment. Keep a text fallback.',
  },
};

const INTEGRATION_SNIPPET = `<!-- Embedding a TalkieJS app in an iframe -->
<iframe
  src="https://voice.example.com"
  allow="microphone; autoplay"
></iframe>

<!-- Server response header for embedded apps -->
Permissions-Policy: microphone=(self "https://voice.example.com")

// Next.js App Router — mark the consumer as a Client Component
'use client';
import { TalkieProvider, useSpeak } from 'talkiejs/react';

export function VoiceCard() {
  const { speak, speaking } = useSpeak();
  return <button onClick={() => speak('Hello!')}>{speaking ? '…' : 'Speak'}</button>;
}

// app/page.tsx (Server Component) renders <TalkieProvider><VoiceCard /></TalkieProvider>`;

export function Environment() {
  const talkie = useTalkie();
  const { voices, loading } = useVoices();
  const support = talkie.support;
  const supportState = talkie.state;
  const level = LEVEL_COPY[support.level];
  const browser = useMemo(() => getBrowserName(), []);

  const snapshot = useMemo(
    () => ({
      browser,
      userAgent: typeof navigator === 'undefined' ? 'unavailable' : navigator.userAgent,
      ...support,
      voices: voices.length || support.voices,
      voicesLoading: loading,
      state: supportState,
    }),
    [browser, support, voices.length, loading, supportState],
  );

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="env-heading">
        <div className="card-head">
          <div>
            <p className="card-kicker">Sample 05</p>
            <h2 id="env-heading">Today&apos;s environment check</h2>
          </div>
          <StatePill state={supportState} />
        </div>

        <p className="lead">
          Live capability detection for this page. TalkieJS reports exactly
          what the current browser exposes so your UI can adapt instead of
          failing silently.
        </p>

        <div className="support-banner">
          <span className={level.className}>{level.label}</span>
          <p>{level.summary}</p>
        </div>

        <div className="support-grid">
          <div className="support-tile">
            <span>Speech synthesis</span>
            <strong>
              <span
                className={`dot ${support.speechSynthesis ? 'dot-good' : 'dot-bad'}`}
                aria-hidden="true"
              />
              {support.speechSynthesis ? 'Available' : 'Unavailable'}
            </strong>
          </div>
          <div className="support-tile">
            <span>Speech recognition</span>
            <strong>
              <span
                className={`dot ${support.speechRecognition ? 'dot-good' : 'dot-bad'}`}
                aria-hidden="true"
              />
              {support.speechRecognition ? 'Available' : 'Unavailable'}
            </strong>
          </div>
          <div className="support-tile">
            <span>Microphone API</span>
            <strong>
              <span
                className={`dot ${support.microphone ? 'dot-good' : 'dot-bad'}`}
                aria-hidden="true"
              />
              {support.microphone ? 'Available' : 'Unavailable'}
            </strong>
          </div>
          <div className="support-tile">
            <span>Secure context</span>
            <strong>
              <span
                className={`dot ${support.secureContext ? 'dot-good' : 'dot-bad'}`}
                aria-hidden="true"
              />
              {support.secureContext ? 'Yes' : 'No — use HTTPS'}
            </strong>
          </div>
          <div className="support-tile">
            <span>Browser</span>
            <strong>{browser}</strong>
          </div>
          <div className="support-tile">
            <span>Voices loaded</span>
            <strong>
              {loading && voices.length === 0
                ? 'Loading…'
                : `${voices.length || support.voices} voices`}
            </strong>
          </div>
        </div>

        <div>
          <h3 className="subheading">Live notes for this browser</h3>
          {support.notes.length === 0 ? (
            <p className="hint">
              No caveats detected. Speech synthesis and recognition look ready.
            </p>
          ) : (
            <ul className="notes">
              {support.notes.map((note) => (
                <li key={note}>
                  <span aria-hidden="true">ℹ️</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <CodeBlock
          code={JSON.stringify(snapshot, null, 2)}
          filename="talkie.support (live)"
        />
      </section>

      <div className="grid-2">
        <section className="card stack" aria-labelledby="matrix-heading">
          <div>
            <p className="card-kicker">Compatibility</p>
            <h2 id="matrix-heading">How it integrates today</h2>
          </div>
          <p className="lead">
            The Web Speech API ships in every major desktop browser, but
            recognition is still uneven on mobile and missing in Firefox.
            TalkieJS smooths the differences it can and exposes the rest.
          </p>
          <div className="table-wrap">
            <table className="matrix">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">Chrome / Edge</th>
                  <th scope="col">Safari (macOS / iOS)</th>
                  <th scope="col">Firefox</th>
                  <th scope="col">WebViews</th>
                </tr>
              </thead>
              <tbody>
                {MATRIX.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    <td>
                      <span className={`cell-${row.chrome.tone}`}>
                        {row.chrome.text}
                      </span>
                    </td>
                    <td>
                      <span className={`cell-${row.safari.tone}`}>
                        {row.safari.text}
                      </span>
                    </td>
                    <td>
                      <span className={`cell-${row.firefox.tone}`}>
                        {row.firefox.text}
                      </span>
                    </td>
                    <td>
                      <span className={`cell-${row.webviews.tone}`}>
                        {row.webviews.text}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">
            Recognition availability and voice lists change with browser
            versions, OS speech packs, and device settings. Always feature-detect
            at runtime — never rely on user-agent checks alone.
          </p>
        </section>

        <section className="card stack" aria-labelledby="fit-heading">
          <div>
            <p className="card-kicker">Where it fits</p>
            <h2 id="fit-heading" className="card-title">
              Pick your stack
            </h2>
          </div>
          <ul className="fit-list">
            <li>
              <span className="pill pill-good">Great fit</span>
              <div>
                <strong>React SPAs</strong> (Vite, Remix, CRA migrations):
                install, wrap in <code className="inline-code">TalkieProvider</code>,
                use hooks and components.
              </div>
            </li>
            <li>
              <span className="pill pill-good">Great fit</span>
              <div>
                <strong>Next.js App Router:</strong> the built{' '}
                <code className="inline-code">talkiejs/react</code> entry is
                marked <code className="inline-code">&apos;use client&apos;</code>{' '}
                and the core is SSR-safe.
              </div>
            </li>
            <li>
              <span className="pill pill-good">Great fit</span>
              <div>
                <strong>Vanilla JS, Astro, Vue, Svelte:</strong> use the
                dependency-free core with <code className="inline-code">new Talkie()</code>.
              </div>
            </li>
            <li>
              <span className="pill pill-warn">Plan ahead</span>
              <div>
                <strong>Embedded iframes and kiosks:</strong> grant microphone
                permission with <code className="inline-code">allow=&quot;microphone&quot;</code>{' '}
                and <code className="inline-code">Permissions-Policy</code>, and
                test the exact WebView.
              </div>
            </li>
            <li>
              <span className="pill pill-bad">Not a fit</span>
              <div>
                <strong>React Native, Node, and most in-app WebViews</strong> do
                not expose the Web Speech API. Use a native speech module there
                and keep this library for the web.
              </div>
            </li>
          </ul>
        </section>
      </div>

      <section className="card stack" aria-labelledby="checklist-heading">
        <div>
          <p className="card-kicker">Production checklist</p>
          <h2 id="checklist-heading">Ship it without surprises</h2>
        </div>
        <div className="grid-2">
          <ul className="checklist">
            <li>
              <span aria-hidden="true">🔒</span>
              <div>
                <strong>Serve over HTTPS (or localhost).</strong> Microphone
                access requires a secure context; speech synthesis works without
                it but HTTPS is recommended everywhere.
              </div>
            </li>
            <li>
              <span aria-hidden="true">👆</span>
              <div>
                <strong>Start from a user gesture.</strong> iOS Safari and
                autoplay policies block automatic speech and microphone starts.
                Wire flows to click/tap handlers.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🪟</span>
              <div>
                <strong>Iframes need permission.</strong> Add{' '}
                <code className="inline-code">allow=&quot;microphone; autoplay&quot;</code>{' '}
                and a matching <code className="inline-code">Permissions-Policy</code>{' '}
                header on the embedding page.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🛡️</span>
              <div>
                <strong>Be explicit about privacy.</strong> Check{' '}
                <code className="inline-code">voice.localService</code> to know
                whether synthesis is on-device. Recognition in Chrome and Edge
                commonly uses a cloud service.
              </div>
            </li>
          </ul>
          <ul className="checklist">
            <li>
              <span aria-hidden="true">🧯</span>
              <div>
                <strong>Always provide a fallback.</strong> Disable mic buttons
                when unsupported and offer typed commands or links, like the
                Voice → API sample does.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🌍</span>
              <div>
                <strong>Do not hardcode voices.</strong> Voice names vary by OS
                and browser. Pass a language or voice preference and let
                TalkieJS pick a sensible default.
              </div>
            </li>
            <li>
              <span aria-hidden="true">♿</span>
              <div>
                <strong>Accessible by default.</strong> Bundled buttons expose{' '}
                <code className="inline-code">aria-pressed</code>, labels, and
                disabled states for unsupported environments.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🧹</span>
              <div>
                <strong>Clean up.</strong>{' '}
                <code className="inline-code">TalkieProvider</code> destroys its
                instance on unmount, cancelling speech, recognition, and browser
                listeners.
              </div>
            </li>
          </ul>
        </div>
        <CodeBlock code={INTEGRATION_SNIPPET} filename="Integration.tsx" />
      </section>
    </div>
  );
}
