import { TURN_SECONDS, type TurnSeconds } from '@dark-frontier/shared-contracts';

export const timerLabel = (seconds: TurnSeconds) => (seconds ? `${String(seconds)} s` : 'Off');

export function TurnTimer({
  value,
  onChange,
}: {
  value: TurnSeconds;
  onChange: (seconds: TurnSeconds) => void;
}) {
  return (
    <span className="seg" role="group" aria-label="Turn timer">
      {TURN_SECONDS.map((seconds) => (
        <button
          key={seconds}
          type="button"
          aria-pressed={value === seconds}
          onClick={() => {
            onChange(seconds);
          }}
        >
          {timerLabel(seconds)}
        </button>
      ))}
    </span>
  );
}
