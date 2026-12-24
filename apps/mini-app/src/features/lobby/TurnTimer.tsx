import { TURN_SECONDS, type TurnSeconds } from '@dark-frontier/shared-contracts';

export const timerLabel = (seconds: TurnSeconds) =>
  !seconds ? 'Off' : seconds > 90 ? `${String(seconds / 60)} min` : `${String(seconds)} s`;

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
