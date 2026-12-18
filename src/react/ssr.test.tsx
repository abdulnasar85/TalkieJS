import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MicButton,
  SpeakButton,
  TalkieProvider,
  VoicePicker,
  useSpeak,
  useSpeechRecognition,
  useTalkieState,
  useTalkieOptions,
  useVoices,
} from './index';

function Probe() {
  const speak = useSpeak();
  const recognition = useSpeechRecognition();
  const state = useTalkieState();
  const options = useTalkieOptions();
  const voices = useVoices();

  return (
    <div>
      <output id="state">{state}</output>
      <output id="synth">{String(speak.supported)}</output>
      <output id="recognition">{String(recognition.supported)}</output>
      <output id="loading">{String(voices.loading)}</output>
      <output id="voices">{voices.voices.length}</output>
      <output id="rate">{String(options.rate ?? 'unset')}</output>
      <VoicePicker />
      <SpeakButton text="Hello">Say hello</SpeakButton>
      <MicButton />
    </div>
  );
}

describe('React server rendering', () => {
  it('renders the provider, hooks, and components without browser globals', () => {
    const html = renderToString(
      <TalkieProvider lang="en-US" rate={1.2}>
        <Probe />
      </TalkieProvider>,
    );

    // Hooks return server-safe snapshots: identical on the server and during
    // the hydration render, so SSR frameworks do not report mismatches.
    expect(html).toContain('<output id="state">idle</output>');
    expect(html).toContain('<output id="synth">false</output>');
    expect(html).toContain('<output id="recognition">false</output>');
    expect(html).toContain('<output id="loading">true</output>');
    expect(html).toContain('<output id="voices">0</output>');
    expect(html).toContain('<output id="rate">unset</output>');

    // Components render determinate loading/disabled states on the server.
    expect(html).toContain('Loading voices…');
    expect(html).toContain('disabled');
    expect(html).toContain('Say hello');
    expect(html).toContain('Speech recognition is not supported in this browser');
    expect(html).toContain('Speech synthesis is not supported in this browser');
  });

  it('is deterministic across repeated server renders', () => {
    const first = renderToString(
      <TalkieProvider>
        <SpeakButton text="Hi" />
      </TalkieProvider>,
    );
    const second = renderToString(
      <TalkieProvider>
        <SpeakButton text="Hi" />
      </TalkieProvider>,
    );
    expect(first).toBe(second);
  });
});
