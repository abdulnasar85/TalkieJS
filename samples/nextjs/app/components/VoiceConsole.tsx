'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { defineCommand, toTalkieError } from 'talkiejs';
import {
  MicButton,
  SpeakButton,
  VoicePicker,
  useTalkie,
} from 'talkiejs/react';

const JOKES = [
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  'Why did the developer go broke? Because they used up all their cache.',
  "There are only ten kinds of people: those who understand binary and those who don't.",
];

const FALLBACK_ANSWER =
  'Sorry, I could not understand that. Try asking about the weather, the time, a joke, or say help.';

interface LogEntry {
  id: number;
  input: string;
  command: string;
  response: string;
  source: 'voice' | 'text';
  error?: boolean;
}

function extractCity(input: string): string {
  const match = input.match(
    /(?:weather|forecast)(?:\s+(?:in|for|at|of))?\s+([\p{L}\s'-]+?)(?=\s+(?:today|tomorrow|now|please)\b|\?|$)/iu,
  );
  const raw = match?.[1]?.trim();
  if (!raw) return '';
  return raw.replace(/\b(please|today|tomorrow|now)\b/gi, '').trim();
}

function recognitionErrorMessage(code: string, fallback: string): string {
  switch (code) {
    case 'permission-denied':
      return 'Microphone access is blocked. Allow it in your browser settings, or type a command below.';
    case 'no-speech':
      return 'I did not hear anything. Try again, or type a command below.';
    case 'timeout':
      return 'No speech was detected before the timeout. Try again or type below.';
    case 'unsupported':
    case 'audio-capture':
      return fallback;
    default:
      return fallback;
  }
}

interface WeatherResponse {
  city: string;
  temperature: number;
  condition: string;
  humidity: number;
  unit: string;
}

export default function VoiceConsole() {
  const talkie = useTalkie();
  const [text, setText] = useState(
    'Hello from Next.js! TalkieJS is speaking through the browser.',
  );
  const [commandInput, setCommandInput] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idRef = useRef(0);
  const busyRef = useRef(false);

  // Register voice commands once per Talkie instance.
  useEffect(() => {
    const unregister = [
      talkie.registerCommand(
        defineCommand({
          name: 'weather',
          description: 'Fetches weather from the /api/weather route handler.',
          patterns: [/weather|forecast/i],
          handler: async (input) => {
            const city = extractCity(input) || 'London';
            const response = await fetch(
              `/api/weather?city=${encodeURIComponent(city)}`,
            );
            if (!response.ok) {
              throw new Error(`Weather API responded with ${response.status}`);
            }
            const data = (await response.json()) as WeatherResponse;
            return `In ${data.city}, it's ${data.temperature} degrees with ${data.condition} and ${data.humidity} percent humidity.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'time',
          description: 'Speaks the current time.',
          patterns: ['time', 'what time is it'],
          handler: () => {
            const now = new Date();
            return `It's ${now.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })} on ${now.toLocaleDateString([], {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'joke',
          description: 'Tells a developer joke.',
          patterns: ['joke', 'make me laugh'],
          handler: () =>
            JOKES[Math.floor(Math.random() * JOKES.length)] ??
            'I am out of jokes today.',
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'help',
          description: 'Lists available commands.',
          patterns: ['help', 'what can you do', 'what can i say'],
          handler: () =>
            'You can ask: what is the weather in Tokyo, what time is it, tell me a joke, or say help.',
        }),
      ),
    ];

    return () => {
      for (const unregisterCommand of unregister) unregisterCommand();
    };
  }, [talkie]);

  const runCommand = async (raw: string, source: 'voice' | 'text') => {
    const input = raw.trim();
    if (!input || busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setVoiceError(null);
    setTranscript(input);
    setCommandInput('');

    try {
      const result = await talkie.handle(input, { speak: true });
      const response =
        typeof result?.result === 'string'
          ? result.result
          : result
            ? 'Command completed.'
            : FALLBACK_ANSWER;

      setLog((previous) =>
        [
          {
            id: (idRef.current += 1),
            input,
            command: result?.command.name ?? 'No match',
            response,
            source,
          },
          ...previous,
        ].slice(0, 8),
      );
    } catch (cause) {
      const error = toTalkieError(cause);
      if (error.isAbort) return;
      setLog((previous) =>
        [
          {
            id: (idRef.current += 1),
            input,
            command: 'Error',
            response: error.message,
            source,
            error: true,
          },
          ...previous,
        ].slice(0, 8),
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runCommand(commandInput, 'text');
  };

  const handleStop = () => {
    talkie.stop();
  };

  return (
    <div className="grid">
      <section className="card" aria-labelledby="speak-heading">
        <h2 id="speak-heading">1 · Speak</h2>
        <p className="muted">
          <code>SpeakButton</code> and <code>VoicePicker</code> are drop-in
          components styled by your own CSS.
        </p>

        <label className="field" htmlFor="next-text">
          Text to speak
        </label>
        <textarea
          id="next-text"
          rows={4}
          value={text}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
        />

        <label className="field" htmlFor="next-voice">
          Voice
        </label>
        <VoicePicker id="next-voice" />

        <div className="row">
          <SpeakButton
            className="btn btn-primary"
            text={text}
            speakOptions={{ rate: 1.05, pitch: 1 }}
          />
          <button type="button" className="btn btn-ghost" onClick={handleStop}>
            Stop
          </button>
        </div>
      </section>

      <section className="card" aria-labelledby="command-heading">
        <h2 id="command-heading">2 · Voice → API route</h2>
        <p className="muted">
          Click the mic and say “What&apos;s the weather in Tokyo?”, “What time
          is it?”, “Tell me a joke”, or “Help”. Recognition runs through{' '}
          <code>MicButton</code>; the matched command fetches{' '}
          <code>/api/weather</code> and speaks the reply.
        </p>

        <div className="row">
          <MicButton
            className="btn btn-mic"
            stopWhileListening
            listenOptions={{ interimResults: true, timeout: 8000 }}
            onInterim={() => setVoiceError(null)}
            onResult={(result) => {
              setVoiceError(null);
              void runCommand(result.transcript, 'voice');
            }}
            onError={(error) => {
              if (error.isAbort) return;
              setVoiceError(
                recognitionErrorMessage(error.code, error.message),
              );
            }}
          />
          {busy ? (
            <button type="button" className="btn btn-ghost" onClick={handleStop}>
              Stop speaking
            </button>
          ) : null}
        </div>

        <form className="row" onSubmit={handleSubmit}>
          <input
            type="text"
            value={commandInput}
            onChange={(event) => setCommandInput(event.target.value)}
            placeholder="No mic? Type a command and press Enter…"
            aria-label="Type a command"
            autoComplete="off"
            disabled={busy}
          />
          <button
            type="submit"
            className="btn"
            disabled={!commandInput.trim() || busy}
          >
            Run
          </button>
        </form>

        {transcript ? (
          <p className="interim" aria-live="polite">
            {busy ? 'Processing' : 'Heard'}: “{transcript}”
          </p>
        ) : (
          <p className="interim" aria-live="polite">
            The transcript and matched command appear here.
          </p>
        )}

        {voiceError ? (
          <p className="alert" role="alert">
            {voiceError}
          </p>
        ) : null}

        <h3>Command log</h3>
        <div>
          {log.length === 0 ? (
            <p className="empty">
              Nothing yet. Say or type a command to run it.
            </p>
          ) : (
            <ol className="log" aria-live="polite">
              {log.map((entry) => (
                <li
                  key={entry.id}
                  className={`log-entry${entry.error ? ' is-error' : ''}`}
                >
                  <div>
                    <span className="pill pill-accent">{entry.command}</span>{' '}
                    <span className="pill">
                      {entry.source === 'voice' ? '🎙️ voice' : '⌨️ text'}
                    </span>
                  </div>
                  <p className="log-input">“{entry.input}”</p>
                  <p className="log-response">{entry.response}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
