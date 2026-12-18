import type { TalkieState } from 'talkiejs';

const LABELS: Record<TalkieState, string> = {
  idle: 'Idle',
  speaking: 'Speaking',
  paused: 'Paused',
  listening: 'Listening',
};

const TONE: Record<TalkieState, string> = {
  idle: 'pill',
  speaking: 'pill pill-accent',
  paused: 'pill pill-warn',
  listening: 'pill pill-good',
};

export function StatePill({ state }: { state: TalkieState }) {
  return (
    <span className={TONE[state]} aria-live="polite">
      <span
        className={`dot${state === 'speaking' || state === 'listening' ? ' dot-live' : ''}`}
        aria-hidden="true"
      />
      {LABELS[state]}
    </span>
  );
}
