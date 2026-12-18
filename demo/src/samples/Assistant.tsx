import { useRef, useState } from 'react';
import { toTalkieError, type TalkieError } from 'talkiejs';
import {
  MicButton,
  useTalkie,
  useTalkieState,
} from 'talkiejs/react';
import { CodeBlock } from '../components/CodeBlock';
import { ErrorBanner } from '../components/ErrorBanner';
import { StatePill } from '../components/StatePill';

type Role = 'assistant' | 'user' | 'system';
type FlowId = 'name' | 'fact' | 'coffee';

interface TimelineEntry {
  id: number;
  role: Role;
  text: string;
}

const ROLE_META: Record<Role, { label: string; avatar: string }> = {
  assistant: { label: 'Assistant', avatar: '🤖' },
  user: { label: 'You', avatar: '🧑' },
  system: { label: 'System', avatar: '⚙️' },
};

const SNIPPET = `import { useTalkie } from 'talkiejs/react';

const talkie = useTalkie();

// Speak a question, then listen for one answer.
const name = await talkie.ask('What should I call you?');

// Ask a yes/no question; retries unmatched or silent answers.
const confirmed = await talkie.confirm(
  'Should I order you a coffee?',
  { attempts: 2 }
);

if (confirmed) {
  await talkie.speak('Great! A virtual coffee is on its way.');
}`;

function describeError(error: TalkieError): string {
  switch (error.code) {
    case 'permission-denied':
      return 'Microphone access was blocked. Allow microphone access in your browser and try again.';
    case 'unsupported':
      return 'Conversation mode needs speech recognition, which this browser does not provide. Try Chrome, Edge, or Safari.';
    case 'no-speech':
    case 'timeout':
      return 'I did not catch an answer. Try again and speak after the question finishes.';
    case 'no-match':
      return 'I could only understand a clear yes or no. Give it another try.';
    case 'audio-capture':
      return 'No microphone was found or it could not be started.';
    default:
      return error.message;
  }
}

export function Assistant() {
  const talkie = useTalkie();
  const state = useTalkieState();
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [log, setLog] = useState<TimelineEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const idRef = useRef(0);

  const [micInterim, setMicInterim] = useState('');
  const [micResult, setMicResult] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const addEntry = (role: Role, text: string) => {
    setLog((previous) => [
      ...previous,
      { id: (idRef.current += 1), role, text },
    ]);
  };

  const runFlow = async (flow: FlowId) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setBannerError(null);
    setMicError(null);

    try {
      if (flow === 'name') {
        const question = 'Hi! I am Talkie. What should I call you?';
        addEntry('assistant', question);
        const name = await talkie.ask(question, { timeout: 9000 });
        addEntry('user', name);
        const reply = `Nice to meet you, ${name}!`;
        await talkie.speak(reply, { interrupt: true });
        addEntry('assistant', reply);
      } else if (flow === 'fact') {
        const question = 'Would you like to hear a fun fact?';
        addEntry('assistant', question);
        const confirmed = await talkie.confirm(question, {
          attempts: 2,
          timeout: 9000,
        });
        if (confirmed) {
          const fact =
            'A group of flamingos is called a flamboyance.';
          await talkie.speak(fact, { interrupt: true });
          addEntry('assistant', fact);
        } else {
          const reply = 'No problem. Maybe next time!';
          await talkie.speak(reply, { interrupt: true });
          addEntry('assistant', reply);
        }
      } else {
        const question = 'Should I order you a coffee?';
        addEntry('assistant', question);
        const confirmed = await talkie.confirm(question, {
          attempts: 2,
          timeout: 9000,
        });
        const reply = confirmed
          ? 'Great! A virtual coffee is on its way.'
          : 'No coffee today. Maybe tomorrow.';
        if (confirmed) {
          addEntry('system', 'Mock request: POST /api/orders { item: "coffee" }');
        }
        await talkie.speak(reply, { interrupt: true });
        addEntry('assistant', reply);
      }
    } catch (cause) {
      const error = toTalkieError(cause);
      if (!error.isAbort) {
        const message = describeError(error);
        addEntry('system', message);
        setBannerError(message);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleStop = () => {
    talkie.stop();
  };

  return (
    <div className="grid-2">
      <section className="card stack" aria-labelledby="assistant-heading">
        <div className="card-head">
          <div>
            <p className="card-kicker">Sample 04</p>
            <h2 id="assistant-heading">Voice assistant flows</h2>
          </div>
          <StatePill state={state} />
        </div>

        <p className="lead">
          Compose multi-turn conversations with <code className="inline-code">ask()</code>{' '}
          and <code className="inline-code">confirm()</code>. Each flow speaks a
          question, listens for one answer, and handles retries and errors.
        </p>

        <div className="alert alert-info" role="note">
          <span aria-hidden="true">👆</span>
          <div>
            Start a flow with a click — browsers require a user gesture, and iOS
            Safari requires microphone access to begin inside that gesture. For
            iOS-critical apps, call <code className="inline-code">speak()</code>{' '}
            and <code className="inline-code">startListening()</code> directly
            from the click handler instead of <code className="inline-code">ask()</code>.
          </div>
        </div>

        {bannerError ? (
          <ErrorBanner onDismiss={() => setBannerError(null)}>
            {bannerError}
          </ErrorBanner>
        ) : null}

        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void runFlow('name')}
            disabled={busy}
          >
            {busy ? 'Conversation in progress…' : '👋 Ask my name'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void runFlow('fact')}
            disabled={busy}
          >
            Yes / No: fun fact
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void runFlow('coffee')}
            disabled={busy}
          >
            ☕ Order coffee
          </button>
          {busy ? (
            <button type="button" className="btn btn-ghost" onClick={handleStop}>
              Stop
            </button>
          ) : null}
        </div>

        <div className="list-head">
          <h3 className="subheading">Conversation</h3>
          {log.length > 0 ? (
            <button
              type="button"
              className="link-button"
              onClick={() => setLog([])}
              disabled={busy}
            >
              Clear
            </button>
          ) : null}
        </div>

        {log.length === 0 ? (
          <div className="empty">
            Click a flow above. The assistant will ask a question, then listen
            for your answer.
          </div>
        ) : (
          <ol className="timeline" aria-live="polite">
            {log.map((entry) => {
              const meta = ROLE_META[entry.role];
              return (
                <li key={entry.id} className={`timeline-item ${entry.role}`}>
                  <span className="avatar" aria-hidden="true">
                    {meta.avatar}
                  </span>
                  <div className="timeline-body">
                    <strong>{meta.label}</strong>
                    <p>{entry.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="stack">
        <section className="card stack" aria-labelledby="mic-button-heading">
          <div>
            <p className="card-kicker">Drop-in component</p>
            <h2 id="mic-button-heading" className="card-title">
              MicButton + streaming transcript
            </h2>
          </div>
          <p className="lead">
            The bundled <code className="inline-code">MicButton</code> manages a
            recognition session for you and emits interim and final results.
          </p>
          <div className="actions">
            <MicButton
              className="btn btn-mic"
              stopWhileListening
              listenOptions={{ interimResults: true, timeout: 8000 }}
              onInterim={(result) => {
                setMicError(null);
                setMicInterim(result.transcript);
              }}
              onResult={(result) => {
                setMicInterim('');
                setMicError(null);
                setMicResult(result.transcript);
              }}
              onError={(error) => {
                if (error.isAbort) return;
                setMicInterim('');
                setMicError(describeError(error));
              }}
            />
          </div>
          <div className="interim" aria-live="polite">
            {micInterim ? (
              <>
                <strong>Hearing… </strong>
                {micInterim}
              </>
            ) : micResult ? (
              <>
                <strong>Final transcript: </strong>
                {micResult}
              </>
            ) : (
              <span className="muted">
                Click Listen and say something. Interim words stream in as the
                browser recognizes them.
              </span>
            )}
          </div>
          {micError ? (
            <ErrorBanner onDismiss={() => setMicError(null)}>
              {micError}
            </ErrorBanner>
          ) : null}
        </section>

        <section className="card" aria-labelledby="assistant-code-heading">
          <h2 id="assistant-code-heading" className="card-title">
            Conversation in two calls
          </h2>
          <p className="lead">
            <code className="inline-code">ask()</code> resolves with the
            transcript. <code className="inline-code">confirm()</code> resolves{' '}
            <code className="inline-code">true</code> or{' '}
            <code className="inline-code">false</code>, retries unclear answers,
            and throws a <code className="inline-code">TalkieError</code> if it
            still cannot decide.
          </p>
          <CodeBlock code={SNIPPET} filename="Assistant.tsx" />
        </section>
      </div>
    </div>
  );
}
