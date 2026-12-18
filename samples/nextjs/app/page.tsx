import VoiceConsole from './components/VoiceConsole';
import { getSupport } from 'talkiejs';

export default function HomePage() {
  // `getSupport()` is SSR-safe: during server rendering it reports an
  // environment without browser speech APIs. The real check runs in the
  // client component below.
  const serverSupport = getSupport();
  const renderedOnServer = !serverSupport.speechSynthesis;

  return (
    <main className="page">
      <header className="hero">
        <span className="badge">Next.js App Router · Server + Client Components</span>
        <h1>TalkieJS in a Next.js app</h1>
        <p>
          This page is a Server Component. <code>TalkieProvider</code> lives in
          the root layout, and the interactive voice console is a Client
          Component that imports hooks and components from{' '}
          <code>talkiejs/react</code>. Voice commands call this app&apos;s own
          API route at <code>/api/weather</code>.
        </p>
        <p className="muted small">
          This HTML was {renderedOnServer ? 'server-rendered' : 'rendered in the browser'}.
          SSR safety: <code>getSupport().speechSynthesis</code> is{' '}
          <code>{String(serverSupport.speechSynthesis)}</code> during the server
          pass and updates on the client after hydration.
        </p>
      </header>

      <VoiceConsole />

      <section className="card notes">
        <h2>How the pieces fit</h2>
        <ul>
          <li>
            <code>app/layout.tsx</code> (Server Component) renders{' '}
            <code>&lt;TalkieProvider&gt;</code> from{' '}
            <code>talkiejs/react</code>. The package entry is marked{' '}
            <code>&apos;use client&apos;</code>, so Next.js creates the client
            boundary automatically.
          </li>
          <li>
            <code>app/components/VoiceConsole.tsx</code> is a Client Component
            that uses <code>useTalkie</code>, <code>MicButton</code>,{' '}
            <code>SpeakButton</code>, <code>VoicePicker</code>, and{' '}
            <code>defineCommand</code>.
          </li>
          <li>
            <code>app/api/weather/route.ts</code> is a Route Handler returning
            mock weather JSON. Replace the body with a real upstream API call.
          </li>
          <li>
            Microphone APIs require a secure context. <code>localhost</code> is
            secure in development; deploy behind HTTPS in production.
          </li>
        </ul>
      </section>
    </main>
  );
}
