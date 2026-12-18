import { useEffect, useMemo, useState } from 'react';
import {
  SpeakButton,
  VoicePicker,
  useSpeak,
  useTalkieEvent,
} from 'talkiejs/react';
import { CodeBlock } from '../components/CodeBlock';
import { ErrorBanner } from '../components/ErrorBanner';
import { StatePill } from '../components/StatePill';

const INITIAL_TEXT =
  "Hi there! I'm TalkieJS, a voice layer for the modern web. I turn text into natural speech, and I can listen for commands too. Try another voice, or change my rate and pitch.";

const SNIPPET = `import { SpeakButton, VoicePicker, useSpeak } from 'talkiejs/react';

export function ReadAloud() {
  const { speaking, paused, pause, resume, cancel, error } = useSpeak();

  return (
    <div>
      <VoicePicker />
      <SpeakButton
        text="Hello from TalkieJS"
        speakOptions={{ rate: 1.1, pitch: 1 }}
      />
      <button onClick={pause} disabled={!speaking}>Pause</button>
      <button onClick={resume} disabled={!paused}>Resume</button>
      <button onClick={cancel} disabled={!speaking && !paused}>Stop</button>
      {error ? <p role="alert">{error.message}</p> : null}
    </div>
  );
}`;

export function SpeechBasics() {
  const {
    speaking,
    paused,
    state,
    supported,
    voices,
    error,
    clearError,
    pause,
    resume,
    cancel,
  } = useSpeak();

  const [text, setText] = useState(INITIAL_TEXT);
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [volume, setVolume] = useState(1);
  const [boundary, setBoundary] = useState<{
    charIndex: number;
    charLength: number;
    chunk: string;
  } | null>(null);

  useTalkieEvent('speechboundary', (detail) => {
    setBoundary({
      charIndex: detail.charIndex,
      charLength: detail.charLength,
      chunk: detail.chunk,
    });
  });

  useEffect(() => {
    if (state === 'idle') setBoundary(null);
  }, [state]);

  const progress = useMemo(() => {
    if (!boundary || boundary.chunk.length === 0) return 0;
    const spoken = boundary.charIndex + Math.max(1, boundary.charLength);
    return Math.max(0, Math.min(100, Math.round((spoken / boundary.chunk.length) * 100)));
  }, [boundary]);

  const active = state !== 'idle' && state !== 'listening';

  return (
    <div className="grid-2">
      <section className="card stack" aria-labelledby="speech-heading">
        <div className="card-head">
          <div>
            <p className="card-kicker">Sample 01</p>
            <h2 id="speech-heading">Text-to-speech playground</h2>
          </div>
          <StatePill state={state} />
        </div>

        <p className="lead">
          Speak any text with the latest Web Speech synthesis API. TalkieJS
          queues utterances, splits long text into safe chunks, and works around
          Chrome&apos;s long-speech stall automatically.
        </p>

        {!supported ? (
          <div className="alert alert-warn" role="status">
            <span aria-hidden="true">🔇</span>
            <div>
              <strong>Speech synthesis is not available here. </strong>
              Try a recent Chrome, Edge, Safari, or Firefox on desktop.
            </div>
          </div>
        ) : null}

        {error ? (
          <ErrorBanner onDismiss={clearError}>{error.message}</ErrorBanner>
        ) : null}

        <label className="field" htmlFor="speech-text">
          Text to speak
          <textarea
            id="speech-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={5}
            maxLength={4000}
            spellCheck
          />
        </label>
        <div className="field-meta">
          <span>{text.trim().length} characters</span>
          <span>
            {voices.length > 0
              ? `${voices.length} voices available`
              : supported
                ? 'Loading voices…'
                : 'No voices'}
          </span>
        </div>

        <div className="field">
          <label className="field" htmlFor="speech-voice">
            Voice
            <VoicePicker id="speech-voice" />
          </label>
        </div>

        <div className="sliders">
          <label className="slider-row" htmlFor="rate">
            <span>Rate</span>
            <input
              id="rate"
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={rate}
              onChange={(event) => setRate(Number(event.target.value))}
            />
            <output htmlFor="rate">{rate.toFixed(2)}×</output>
          </label>
          <label className="slider-row" htmlFor="pitch">
            <span>Pitch</span>
            <input
              id="pitch"
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={pitch}
              onChange={(event) => setPitch(Number(event.target.value))}
            />
            <output htmlFor="pitch">{pitch.toFixed(2)}</output>
          </label>
          <label className="slider-row" htmlFor="volume">
            <span>Volume</span>
            <input
              id="volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(event) => setVolume(Number(event.target.value))}
            />
            <output htmlFor="volume">{Math.round(volume * 100)}%</output>
          </label>
        </div>

        <div className="actions">
          <SpeakButton
            className="btn btn-primary"
            text={text}
            speakOptions={{ rate, pitch, volume }}
          />
          <button
            type="button"
            className="btn"
            onClick={pause}
            disabled={!speaking}
          >
            Pause
          </button>
          <button
            type="button"
            className="btn"
            onClick={resume}
            disabled={!paused}
          >
            Resume
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={cancel}
            disabled={!active}
          >
            Stop
          </button>
        </div>

        <div className={`progress${speaking && progress === 0 ? ' indeterminate' : ''}`}>
          <span style={{ width: `${speaking ? Math.max(progress, 0) : 0}%` }} />
        </div>
        <p className="hint">
          {speaking
            ? boundary
              ? `Boundary: ${boundary.charIndex}/${boundary.chunk.length} chars in the current chunk`
              : 'Speaking… word-boundary events appear here when the browser voice provides them.'
            : paused
              ? 'Paused. Resume or stop the utterance.'
              : 'Boundary progress is provided by the browser and varies by voice.'}
        </p>
      </section>

      <div className="stack">
        <section className="card" aria-labelledby="speech-code-heading">
          <h2 id="speech-code-heading" className="card-title">
            React in a few lines
          </h2>
          <p className="lead">
            Wrap your app in <code className="inline-code">TalkieProvider</code>{' '}
            once, then use the hook anywhere. All state is reactive, and errors
            are normalized into <code className="inline-code">TalkieError</code>.
          </p>
          <CodeBlock code={SNIPPET} filename="ReadAloud.tsx" />
        </section>

        <section className="card" aria-labelledby="speech-notes-heading">
          <h2 id="speech-notes-heading" className="card-title">
            Built for real browsers
          </h2>
          <ul className="checklist">
            <li>
              <span aria-hidden="true">🧩</span>
              <div>
                <strong>Chunked utterances.</strong> Long text is split on
                sentence boundaries so voices stay reliable and cancellation is
                fast.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🩹</span>
              <div>
                <strong>Chrome stall workaround.</strong> A keep-alive resumes
                Chromium&apos;s engine while long speech is playing.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🎛️</span>
              <div>
                <strong>Full utterance control.</strong> Queue or interrupt,
                pause, resume, cancel, and react to boundaries and errors.
              </div>
            </li>
            <li>
              <span aria-hidden="true">🧠</span>
              <div>
                <strong>Voice resolution.</strong> Accepts a voice object,
                name, URI, or language preference and falls back gracefully.
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
