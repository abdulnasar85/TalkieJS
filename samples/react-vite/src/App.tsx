import { useEffect, useRef, useState } from 'react';
import { defineCommand, toTalkieError } from 'talkiejs';
import {
  MicButton,
  SpeakButton,
  TalkieProvider,
  VoicePicker,
  useSpeak,
  useTalkie,
  useTalkieState,
} from 'talkiejs/react';

function VoiceTodo() {
  const talkie = useTalkie();
  const state = useTalkieState();
  const { speak, error, clearError } = useSpeak();
  const [todos, setTodos] = useState<string[]>(['Try TalkieJS']);
  const [transcript, setTranscript] = useState('');
  const [answer, setAnswer] = useState('');
  const [micError, setMicError] = useState('');
  const todosRef = useRef(todos);
  todosRef.current = todos;

  useEffect(() => {
    const unregister = [
      talkie.registerCommand(
        defineCommand({
          name: 'add',
          patterns: [
            /add (?<item>.+?) to (?:my |the )?(?:todo|to-?do)? ?list/i,
            /remember to (?<item>.+)/i,
          ],
          handler: (_input, match) => {
            const item = (match?.groups?.item ?? '').replace(/[.!?]+$/, '').trim();
            if (!item) return 'I could not work out what to add.';
            setTodos((current) => [...current, item]);
            return `Added ${item}. Your list now has ${todosRef.current.length + 1} items.`;
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'read',
          patterns: ['read my list', 'read my todos', 'what is on my list'],
          handler: () => {
            const items = todosRef.current;
            return items.length
              ? `Your list has ${items.length} items: ${items.join(', ')}.`
              : 'Your list is empty.';
          },
        }),
      ),
      talkie.registerCommand(
        defineCommand({
          name: 'clear',
          patterns: ['clear my list', 'clear my todos'],
          handler: () => {
            setTodos([]);
            todosRef.current = [];
            return 'Your list is cleared.';
          },
        }),
      ),
    ];

    return () => {
      for (const off of unregister) off();
    };
  }, [talkie]);

  const handleVoiceResult = async (text: string) => {
    const input = text.trim();
    if (!input) return;
    setTranscript(input);
    setMicError('');
    setAnswer('');

    try {
      const result = await talkie.handle(input, { speak: true });
      setAnswer(
        typeof result?.result === 'string'
          ? result?.result
          : 'I did not understand that. Try "add buy milk to my list" or "read my list".',
      );
    } catch (cause) {
      const next = toTalkieError(cause);
      if (!next.isAbort) setMicError(next.message);
    }
  };

  return (
    <main className="page">
      <header>
        <span className="badge">React 19 · Vite · talkiejs/react</span>
        <h1>Voice todo list</h1>
        <p className="muted">
          A minimal consumer app using the built package. Status:{' '}
          <strong>{state}</strong>
        </p>
      </header>

      <section className="card">
        <h2>Say it</h2>
        <p className="muted">
          Click the mic and say “add buy coffee to my list”, “read my list”, or
          “clear my list”.
        </p>
        <div className="row">
          <MicButton
            className="btn btn-mic"
            stopWhileListening
            listenOptions={{ interimResults: true, timeout: 8000 }}
            onResult={(result) => void handleVoiceResult(result.transcript)}
            onInterim={(result) => setTranscript(result.transcript)}
            onError={(next) => {
              if (!next.isAbort) setMicError(next.message);
            }}
          />
        </div>
        {transcript ? (
          <p className="note" aria-live="polite">
            Heard: “{transcript}”
          </p>
        ) : null}
        {answer ? (
          <p className="note" aria-live="polite">
            {answer}
          </p>
        ) : null}
        {micError ? (
          <p className="alert" role="alert">
            {micError}
          </p>
        ) : null}
      </section>

      <section className="card">
        <h2>Your list ({todos.length})</h2>
        {todos.length === 0 ? (
          <p className="muted">Nothing here yet.</p>
        ) : (
          <ul className="todos">
            {todos.map((todo, index) => (
              <li key={`${todo}-${index}`}>{todo}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Drop-in components</h2>
        <label className="field" htmlFor="voice">
          Voice
        </label>
        <VoicePicker id="voice" />
        <div className="row">
          <SpeakButton
            className="btn"
            text="Hi! I am TalkieJS, running in a Vite React app."
            speakOptions={{ rate: 1 }}
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              void speak('Goodbye!', { interrupt: true }).catch(() => undefined);
            }}
          >
            Say goodbye
          </button>
        </div>
        {error ? (
          <p className="alert" role="alert">
            {error.message}{' '}
            <button type="button" className="link" onClick={clearError}>
              Dismiss
            </button>
          </p>
        ) : null}
      </section>
    </main>
  );
}

export default function App() {
  return (
    <TalkieProvider lang="en-US">
      <VoiceTodo />
    </TalkieProvider>
  );
}
