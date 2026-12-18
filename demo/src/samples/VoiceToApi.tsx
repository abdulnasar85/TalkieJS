import { useEffect, useRef, useState, type FormEvent } from 'react';
import { defineCommand, toTalkieError } from 'talkiejs';
import { useSpeechRecognition, useTalkie } from 'talkiejs/react';
import { CodeBlock } from '../components/CodeBlock';
import { ErrorBanner } from '../components/ErrorBanner';

const WEATHER_CONDITIONS = [
  'clear skies',
  'partly cloudy skies',
  'light rain',
  'strong wind',
  'a light breeze',
];

const JOKES = [
  'Why did the developer go broke? Because they used up all their cache.',
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  "I told my computer I needed a break, and it said: no problem, I'll go to sleep.",
  "There are only ten kinds of people: those who understand binary and those who don't.",
  'Why did the JavaScript developer wear glasses? Because they could not C sharp.',
];

const COMMAND_REFERENCE = [
  {
    name: 'weather',
    api: 'GET /api/weather?city=…',
    examples: ['What is the weather in Paris?', 'Forecast for Tokyo'],
  },
  {
    name: 'time',
    api: 'GET /api/time',
    examples: ['What time is it?', 'Tell me the time'],
  },
  {
    name: 'joke',
    api: 'GET /api/jokes/random',
    examples: ['Tell me a joke', 'Make me laugh'],
  },
  {
    name: 'add-todo',
    api: 'POST /api/todos',
    examples: ['Add buy coffee to my todo list', 'Remember to water the plants'],
  },
  {
    name: 'read-todos',
    api: 'GET /api/todos',
    examples: ['Read my todo list', 'What is on my list?'],
  },
  {
    name: 'help',
    api: 'local',
    examples: ['Help', 'What can you do?'],
  },
] as const;

const API_LABELS: Record<string, string> = {
  weather: 'GET /api/weather?city=…',
  time: 'GET /api/time',
  joke: 'GET /api/jokes/random',
  'add-todo': 'POST /api/todos',
  'read-todos': 'GET /api/todos',
  help: 'local',
};

const SNIPPET = `import { defineCommand, useTalkie } from 'talkiejs/react';

export function WeatherCommands() {
  const talkie = useTalkie();

  useEffect(() => {
    return talkie.registerCommand(
      defineCommand({
        name: 'weather',
        patterns: [/weather|forecast/i],
        handler: async (input) => {
          const city = extractCity(input);
          const data = await fetch(
            \`/api/weather?city=\${encodeURIComponent(city)}\`
          ).then((response) => response.json());

          // Return a string and TalkieJS speaks it automatically.
          return \`It is \${data.temperature}°C and \${data.condition} in \${city}.\`;
        },
      })
    );
  }, [talkie]);

  return null;
}

// Elsewhere, after speech recognition returns a transcript:
const result = await talkie.handle(transcript);
console.log(result?.command.name, result?.result);`;

interface LogEntry {
  id: number;
  input: string;
  command: string;
  api: string;
  response: string;
  source: 'voice' | 'text';
  error?: boolean;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function hashString(value: string): number {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash;
}

function extractCity(input: string): string {
  const match = input.match(
    /(?:weather|forecast)(?:\s+(?:in|for|at|of))?\s+([\p{L}\s'-]+?)(?=\s+(?:today|tomorrow|now|please)\b|\?|$)/iu,
  );
  const raw = match?.[1]?.trim();
  if (!raw) return 'your area';
  const cleaned = raw
    .replace(/\b(please|today|tomorrow|now|like)\b/gi, '')
    .trim();
  return cleaned || 'your area';
}

function recognitionErrorMessage(code: string, fallback: string): string {
  switch (code) {
    case 'permission-denied':
      return 'Microphone access is blocked. Allow it in your browser settings, or use the text input below.';
    case 'no-speech':
      return 'I did not hear anything. Try again, or type a command below.';
    case 'timeout':
      return 'No speech was detected before the timeout. Try again or type below.';
    case 'unsupported':
      return 'Speech recognition is not supported in this browser. Use the text input below instead.';
    default:
      return fallback;
  }
}

export function VoiceToApi() {
  const talkie = useTalkie();
  const recognition = useSpeechRecognition();
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [todos, setTodos] = useState<string[]>([
    'Buy milk',
    'Call the dentist',
  ]);
  const todosRef = useRef(todos);
  todosRef.current = todos;
  const idRef = useRef(0);
  const busyRef = useRef(false);
  busyRef.current = busy;

  useEffect(() => {
    const unregister = [
      talkie.registerCommand(
        defineCommand({
          name: 'add-todo',
          description: 'Adds an item to the todo list.',
          patterns: [
            /add (?<item>.+?) to (?:my |the )?(?:todo|to-?do|shopping )?list/i,
            /remember to (?<item>.+)/i,
          ],
          handler: async (_input, match) => {
            const item = (match?.groups?.item ?? '').replace(/[.!?]+$/, '').trim();
            if (!item) return 'I could not work out what to add.';
            await wait(200);
            const next = [...todosRef.current, item];
            todosRef.current = next;
            setTodos(next);
            return `Added ${item} to your list. You now have ${next.length} items.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'read-todos',
          description: 'Reads the todo list.',
          patterns: [
            'todo list',
            'read my list',
            'read my todos',
            'my todos',
            "what's on my list",
            'what is on my list',
          ],
          handler: async () => {
            await wait(200);
            const items = todosRef.current;
            if (items.length === 0) return 'Your todo list is empty.';
            return `Your list has ${items.length} items: ${items.join(', ')}.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'weather',
          description: 'Mock weather lookup.',
          patterns: [/weather|forecast/i],
          handler: async (input) => {
            const city = extractCity(input);
            await wait(450);
            const hash = hashString(city.toLowerCase());
            const condition =
              WEATHER_CONDITIONS[hash % WEATHER_CONDITIONS.length] ??
              'clear skies';
            const temperature = 12 + (hash % 17);
            const humidity = 35 + (hash % 50);
            return `In ${city}, it's ${temperature} degrees Celsius with ${condition} and ${humidity} percent humidity.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'time',
          description: 'Returns the current local time.',
          patterns: ['time', 'what time is it'],
          handler: async () => {
            await wait(150);
            const now = new Date();
            const time = now.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            const date = now.toLocaleDateString([], {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            });
            return `It's ${time} on ${date}.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'joke',
          description: 'Returns a random developer joke.',
          patterns: ['joke', 'make me laugh', 'something funny'],
          handler: async () => {
            await wait(300);
            const joke = JOKES[Math.floor(Math.random() * JOKES.length)];
            return joke ?? 'I am all out of jokes today.';
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'help',
          description: 'Lists available commands.',
          patterns: ['help', 'what can you do', 'what can i say'],
          handler: () =>
            'You can ask about the weather, ask for the time, hear a joke, add something to your list, or read your list. Try saying: what is the weather in Tokyo?',
        }),
      ),
    ];

    return () => {
      for (const unregisterCommand of unregister) unregisterCommand();
    };
  }, [talkie]);

  const runCommand = async (raw: string, source: 'voice' | 'text') => {
    const trimmed = raw.trim();
    if (!trimmed || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setVoiceError(null);
    setTranscript(trimmed);
    setTextInput('');
    try {
      const result = await talkie.handle(trimmed, { speak: true });
      const entry: LogEntry = {
        id: (idRef.current += 1),
        input: trimmed,
        command: result?.command.name ?? 'No match',
        api: result ? (API_LABELS[result.command.name] ?? 'local') : '—',
        response:
          typeof result?.result === 'string'
            ? result.result
            : result
              ? 'Command completed.'
              : 'Sorry, I could not understand what you said.',
        source,
      };
      setLog((previous) => [entry, ...previous].slice(0, 8));
    } catch (cause) {
      const error = toTalkieError(cause);
      if (error.isAbort) return;
      setLog((previous) =>
        [
          {
            id: (idRef.current += 1),
            input: trimmed,
            command: 'Error',
            api: '—',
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

  const handleMicClick = () => {
    if (recognition.listening) {
      recognition.stop();
      return;
    }
    setVoiceError(null);
    recognition.clearError();
    recognition.start({
      timeout: 8000,
      interimResults: true,
      onFinal: (result) => {
        void runCommand(result.transcript, 'voice');
      },
      onError: (error) => {
        if (error.isAbort) return;
        setVoiceError(recognitionErrorMessage(error.code, error.message));
      },
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runCommand(textInput, 'text');
  };

  return (
    <div className="grid-2">
      <section className="card stack" aria-labelledby="api-heading">
        <div className="card-head">
          <div>
            <p className="card-kicker">Sample 03</p>
            <h2 id="api-heading">Speak to your API</h2>
          </div>
          <span className="pill pill-accent">Command routing</span>
        </div>

        <p className="lead">
          Turn recognized speech into matched commands, call an API (mocked
          here), and speak the response back. The same registry also works with
          typed input, so you always have a fallback.
        </p>

        <div className="pipeline" aria-label="Voice to API pipeline">
          <span className="pipeline-step">🎙️ Voice</span>
          <span aria-hidden="true">→</span>
          <span className="pipeline-step">📝 Transcript</span>
          <span aria-hidden="true">→</span>
          <span className="pipeline-step">🧭 Command</span>
          <span aria-hidden="true">→</span>
          <span className="pipeline-step">🌐 API</span>
          <span aria-hidden="true">→</span>
          <span className="pipeline-step">🔊 Speech</span>
        </div>

        {!recognition.supported ? (
          <div className="alert alert-warn" role="status">
            <span aria-hidden="true">🎙️</span>
            <div>
              <strong>Speech recognition is not available here.</strong> You can
              still run every command with the text input below.
            </div>
          </div>
        ) : null}

        <div className="actions">
          <button
            type="button"
            className={`btn btn-mic${recognition.listening ? ' is-listening' : ''}`}
            aria-pressed={recognition.listening}
            onClick={handleMicClick}
            disabled={!recognition.supported || busy}
            title={
              recognition.supported
                ? undefined
                : 'Speech recognition is not supported in this browser'
            }
          >
            {recognition.listening ? 'Stop listening' : 'Ask with your voice'}
          </button>
          {busy ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => talkie.stop()}
            >
              Stop &amp; stay silent
            </button>
          ) : null}
        </div>

        <div className="interim" aria-live="polite">
          {recognition.listening ? (
            <>
              <strong>Listening… </strong>
              {recognition.interimTranscript || 'Say something like “What is the weather in Tokyo?”'}
            </>
          ) : (
            <span className="muted">
              Try: “What&apos;s the weather in Tokyo?”, “Add buy coffee to my
              todo list”, or “Tell me a joke”.
            </span>
          )}
        </div>

        <form className="inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            value={textInput}
            onChange={(event) => setTextInput(event.target.value)}
            placeholder="No mic? Type a command and press Enter…"
            aria-label="Type a command"
            disabled={busy}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!textInput.trim() || busy}
          >
            Run
          </button>
        </form>

        {transcript ? (
          <div className="spoken-box">
            <span className="spoken-label">Last input · {busy ? 'processing…' : 'done'}</span>
            <p>{transcript}</p>
          </div>
        ) : null}

        {voiceError ? (
          <ErrorBanner onDismiss={() => setVoiceError(null)}>
            {voiceError}
          </ErrorBanner>
        ) : null}

        {recognition.error && !voiceError && !recognition.error.isAbort ? (
          <ErrorBanner onDismiss={recognition.clearError}>
            {recognition.error.message}
          </ErrorBanner>
        ) : null}

        <div>
          <div className="list-head">
            <h3 className="subheading">Command log</h3>
            {log.length > 0 ? (
              <button
                type="button"
                className="link-button"
                onClick={() => setLog([])}
              >
                Clear
              </button>
            ) : null}
          </div>
          {log.length === 0 ? (
            <div className="empty">
              Nothing yet. Say or type a command to see the matched handler and
              response.
            </div>
          ) : (
            <ol className="log">
              {log.map((entry) => (
                <li
                  key={entry.id}
                  className={`log-entry${entry.error ? ' is-error' : ''}`}
                >
                  <div className="log-entry-head">
                    <span>
                      <span className="pill pill-accent">{entry.command}</span>{' '}
                      <span className="pill">
                        {entry.source === 'voice' ? '🎙️ voice' : '⌨️ text'}
                      </span>
                    </span>
                    <code>{entry.api}</code>
                  </div>
                  <p className="log-input">“{entry.input}”</p>
                  <p className="log-response">{entry.response}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <div className="stack">
        <section className="card" aria-labelledby="commands-heading">
          <div className="card-head">
            <div>
              <p className="card-kicker">Registry</p>
              <h2 id="commands-heading" className="card-title">
                Registered commands
              </h2>
            </div>
            <span className="pill">{COMMAND_REFERENCE.length} handlers</span>
          </div>
          <p className="lead">
            First match wins. String patterns match whole words or phrases
            case-insensitively; regular expressions receive the raw transcript.
          </p>
          <ul className="command-list">
            {COMMAND_REFERENCE.map((command) => (
              <li key={command.name} className="command-card">
                <div className="command-card-head">
                  <code>{command.name}</code>
                  <span>{command.api}</span>
                </div>
                <p>{command.examples.map((example) => `“${example}”`).join(' · ')}</p>
              </li>
            ))}
          </ul>
          <p className="hint">
            Todo list state is local to this sample:{' '}
            {todos.length === 0
              ? 'empty'
              : todos.map((todo, index) => (
                  <span key={`${todo}-${index}`}>
                    {index > 0 ? ', ' : ''}
                    {todo}
                  </span>
                ))}
            .
          </p>
        </section>

        <section className="card" aria-labelledby="api-code-heading">
          <h2 id="api-code-heading" className="card-title">
            Voice → API → voice
          </h2>
          <CodeBlock code={SNIPPET} filename="WeatherCommands.tsx" />
        </section>
      </div>
    </div>
  );
}
