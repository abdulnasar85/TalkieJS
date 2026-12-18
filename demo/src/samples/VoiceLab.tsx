import { useMemo, useState } from 'react';
import { getVoiceLabel, resolveVoice } from 'talkiejs';
import { useSpeak, useVoices, VoicePicker } from 'talkiejs/react';
import { CodeBlock } from '../components/CodeBlock';
import { ErrorBanner } from '../components/ErrorBanner';

const SNIPPET = `import { useSpeak, useVoices, VoicePicker } from 'talkiejs/react';

export function VoiceSettings() {
  const { voices, loading, refresh } = useVoices();
  const { speak, voice, setVoice, speaking } = useSpeak();

  return (
    <>
      <VoicePicker />
      <button onClick={() => void refresh()}>
        {loading ? 'Loading…' : 'Refresh voices'}
      </button>

      {voices.map((candidate) => (
        <button
          key={candidate.voiceURI}
          onClick={() => setVoice(candidate)}
        >
          {candidate.name} · {candidate.lang}
        </button>
      ))}

      {/* Speak with a voice for one utterance only */}
      <button
        onClick={() =>
          void speak('Hello!', { voice: voices[0] })
        }
        disabled={speaking || !voices.length}
      >
        Preview
      </button>
    </>
  );
}`;

type FilterMode = 'all' | 'local' | 'network';

export function VoiceLab() {
  const { voices, loading, supported, refresh } = useVoices();
  const { speak, cancel, speaking, voice, setVoice, options, error, clearError } =
    useSpeak();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<FilterMode>('all');
  const [testingUri, setTestingUri] = useState<string | null>(null);

  const activeVoice = resolveVoice(voice, voices, options.lang);

  const stats = useMemo(() => {
    const local = voices.filter((candidate) => candidate.localService).length;
    return {
      total: voices.length,
      local,
      network: voices.length - local,
      languages: new Set(voices.map((candidate) => candidate.lang)).size,
    };
  }, [voices]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return voices
      .filter((candidate) => {
        if (mode === 'local' && !candidate.localService) return false;
        if (mode === 'network' && candidate.localService) return false;
        if (!needle) return true;
        return (
          candidate.name.toLowerCase().includes(needle) ||
          candidate.lang.toLowerCase().includes(needle) ||
          candidate.voiceURI.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => {
        // Default and on-device voices first, then alphabetical.
        const aScore = (a.default ? 2 : 0) + (a.localService ? 1 : 0);
        const bScore = (b.default ? 2 : 0) + (b.localService ? 1 : 0);
        return bScore - aScore || a.name.localeCompare(b.name);
      });
  }, [voices, query, mode]);

  const handleTest = async (candidate: SpeechSynthesisVoice) => {
    if (testingUri === candidate.voiceURI && speaking) {
      cancel();
      setTestingUri(null);
      return;
    }
    clearError();
    setTestingUri(candidate.voiceURI);
    try {
      await speak(
        `Hello! My name is ${candidate.name}. I speak ${candidate.lang}.`,
        { voice: candidate, interrupt: true },
      );
    } catch {
      // The error is surfaced through useSpeak().error.
    } finally {
      setTestingUri((current) =>
        current === candidate.voiceURI ? null : current,
      );
    }
  };

  return (
    <div className="stack">
      <div className="grid-2">
        <section className="card stack" aria-labelledby="voices-heading">
          <div className="card-head">
            <div>
              <p className="card-kicker">Sample 02</p>
              <h2 id="voices-heading">Voice lab</h2>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void refresh()}
              disabled={!supported || loading}
            >
              {loading ? 'Loading…' : 'Refresh list'}
            </button>
          </div>

          <p className="lead">
            Voices are loaded asynchronously and differ by browser and operating
            system. TalkieJS listens for <code className="inline-code">voiceschanged</code>{' '}
            and polls as a fallback for Safari.
          </p>

          {!supported ? (
            <div className="alert alert-warn" role="status">
              <span aria-hidden="true">🔇</span>
              <div>
                <strong>Speech synthesis is unavailable.</strong> Voice controls
                are disabled in this environment.
              </div>
            </div>
          ) : null}

          {error ? (
            <ErrorBanner onDismiss={clearError}>{error.message}</ErrorBanner>
          ) : null}

          <div className="stats">
            <div className="stat">
              <strong>{stats.total}</strong>
              <span>Voices</span>
            </div>
            <div className="stat">
              <strong>{stats.local}</strong>
              <span>On-device</span>
            </div>
            <div className="stat">
              <strong>{stats.network}</strong>
              <span>Network</span>
            </div>
            <div className="stat">
              <strong>{stats.languages}</strong>
              <span>Languages</span>
            </div>
          </div>

          <div className="voice-toolbar">
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, language, or URI…"
              aria-label="Search voices"
            />
            <div className="segmented" role="group" aria-label="Filter by availability">
              {(['all', 'local', 'network'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {value === 'all'
                    ? 'All'
                    : value === 'local'
                      ? 'On-device'
                      : 'Network'}
                </button>
              ))}
            </div>
          </div>

          <p className="hint">
            Current selection:{' '}
            <strong>
              {activeVoice ? getVoiceLabel(activeVoice) : 'Auto'}
            </strong>
            {speaking ? ' · playing a preview' : ''}
          </p>

          {loading && voices.length === 0 ? (
            <div className="empty" role="status">
              Waiting for the browser to report its voices…
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty">
              {voices.length === 0
                ? 'No voices are available in this browser.'
                : 'No voices match your filter.'}
            </div>
          ) : (
            <ul className="voice-list">
              {filtered.map((candidate) => {
                const active = activeVoice?.voiceURI === candidate.voiceURI;
                const testing = speaking && testingUri === candidate.voiceURI;
                return (
                  <li
                    key={candidate.voiceURI}
                    className={`voice-row${active ? ' is-active' : ''}`}
                  >
                    <div>
                      <div className="voice-name">
                        {candidate.name}
                        {candidate.default ? (
                          <span className="pill pill-accent">Default</span>
                        ) : null}
                        {active ? (
                          <span className="pill pill-good">Active</span>
                        ) : null}
                        <span
                          className={`pill ${
                            candidate.localService ? 'pill-good' : 'pill-warn'
                          }`}
                        >
                          {candidate.localService ? 'On-device' : 'Network'}
                        </span>
                      </div>
                      <div className="voice-meta">
                        {candidate.lang} · {candidate.voiceURI}
                      </div>
                    </div>
                    <div className="voice-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setVoice(candidate)}
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void handleTest(candidate)}
                        disabled={!supported}
                      >
                        {testing ? 'Stop' : 'Test'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="stack">
          <section className="card" aria-labelledby="voice-picker-heading">
            <p className="card-kicker">Drop-in component</p>
            <h2 id="voice-picker-heading" className="card-title">
              VoicePicker
            </h2>
            <p className="lead">
              A styled-by-you select that groups voices by language, labels
              on-device vs. network voices, and handles loading and unsupported
              states.
            </p>
            <label className="field" htmlFor="voice-lab-picker">
              Preferred voice
              <VoicePicker id="voice-lab-picker" />
            </label>
            <div className="callout">
              <strong>Privacy tip:</strong> voices marked{' '}
              <span className="pill pill-good">On-device</span> synthesize locally
              (<code className="inline-code">voice.localService === true</code>).
              Network voices send text to the browser vendor&apos;s service.
            </div>
          </section>

          <section className="card" aria-labelledby="voice-code-heading">
            <h2 id="voice-code-heading" className="card-title">
              Use voices in your UI
            </h2>
            <CodeBlock code={SNIPPET} filename="VoiceSettings.tsx" />
          </section>
        </div>
      </div>
    </div>
  );
}
