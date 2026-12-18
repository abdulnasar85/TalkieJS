import { useRef, useState, type KeyboardEvent } from 'react';
import { TalkieProvider } from 'talkiejs/react';
import { Assistant } from './samples/Assistant';
import { Environment } from './samples/Environment';
import { SpeechBasics } from './samples/SpeechBasics';
import { UsageDocs } from './samples/UsageDocs';
import { VoiceLab } from './samples/VoiceLab';
import { VoiceToApi } from './samples/VoiceToApi';

export type TabId =
  | 'speech'
  | 'voices'
  | 'api'
  | 'assistant'
  | 'environment'
  | 'usage';

const TABS: Array<{ id: TabId; icon: string; label: string; hint: string }> = [
  { id: 'speech', icon: '🔊', label: 'Speech basics', hint: 'Text-to-speech playground' },
  { id: 'voices', icon: '🎚️', label: 'Voice lab', hint: 'Inspect and test voices' },
  { id: 'api', icon: '🧭', label: 'Voice → API', hint: 'Commands, fetch, speak' },
  { id: 'assistant', icon: '🤖', label: 'Assistant', hint: 'Ask and confirm flows' },
  { id: 'environment', icon: '🧪', label: 'Environment', hint: 'Support & integration' },
  { id: 'usage', icon: '📚', label: 'Usage docs', hint: 'Install, quick starts, API' },
];

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
      </svg>
    </span>
  );
}

function Shell() {
  const [tab, setTab] = useState<TabId>('speech');
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    speech: null,
    voices: null,
    api: null,
    assistant: null,
    environment: null,
    usage: null,
  });

  const openTab = (next: TabId) => {
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const handleTabKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TABS.findIndex((entry) => entry.id === tab);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex];
    if (!next) return;
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-top">
          <div className="brand">
            <BrandMark />
            <span>TalkieJS</span>
          </div>
          <div className="hero-meta">
            <span className="pill pill-accent">v2.0.0</span>
            <span className="pill">React 19</span>
            <span className="pill">TypeScript</span>
            <span className="pill">MIT</span>
          </div>
        </div>

        <h1>
          Give your web apps <em>a voice.</em>
        </h1>
        <p className="hero-sub">
          Speech synthesis, speech recognition, and voice-to-API commands —
          rebuilt for React and the modern Web Speech API. One small library,
          with a dependency-free core and hooks, components, and samples for
          today&apos;s stacks.
        </p>
        <div className="hero-chips">
          <span className="chip">🔊 Web Speech synthesis</span>
          <span className="chip">🎙️ Speech recognition</span>
          <span className="chip">🧭 Voice → API routing</span>
          <span className="chip">⚛️ React hooks + components</span>
          <span className="chip">📦 Zero-dependency core</span>
          <span className="chip">🛡️ SSR safe</span>
        </div>
      </header>

      <nav
        className="tabs"
        role="tablist"
        aria-label="TalkieJS samples and usage docs"
        onKeyDown={handleTabKeys}
      >
        {TABS.map((entry) => (
          <button
            key={entry.id}
            ref={(node) => {
              tabRefs.current[entry.id] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${entry.id}`}
            aria-selected={tab === entry.id}
            aria-controls="sample-panel"
            tabIndex={tab === entry.id ? 0 : -1}
            className="tab"
            onClick={() => setTab(entry.id)}
          >
            <span className="tab-icon" aria-hidden="true">
              {entry.icon}
            </span>
            <span className="tab-copy">
              <span className="tab-label">{entry.label}</span>
              <span className="tab-hint">{entry.hint}</span>
            </span>
          </button>
        ))}
      </nav>

      <main
        id="sample-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="panel"
        tabIndex={-1}
      >
        {tab === 'speech' ? <SpeechBasics /> : null}
        {tab === 'voices' ? <VoiceLab /> : null}
        {tab === 'api' ? <VoiceToApi /> : null}
        {tab === 'assistant' ? <Assistant /> : null}
        {tab === 'environment' ? <Environment /> : null}
        {tab === 'usage' ? <UsageDocs onNavigate={openTab} /> : null}
      </main>

      <footer className="footer">
        <span>
          TalkieJS uses your browser&apos;s Web Speech API directly. Voice
          processing is handled by the browser and its speech services.
        </span>
        <span>
          <code>talkiejs/react</code> · samples in <code>samples/</code>
        </span>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <TalkieProvider lang="en-US">
      <Shell />
    </TalkieProvider>
  );
}
