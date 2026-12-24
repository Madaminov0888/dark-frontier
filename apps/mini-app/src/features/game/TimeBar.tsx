const LOW_SECONDS = 10;

const clockText = (seconds: number) =>
  seconds > 60
    ? `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`
    : `${String(seconds)} s`;

/**
 * A fuse that burns down above the buttons. It moves even with still pictures on, because it
 * informs. It stays muted while the time belongs to somebody else.
 */
export function TimeBar({
  seconds,
  totalMs,
  mine,
}: {
  /** `null` when nothing is running out. The bar keeps its place, so the table does not jump. */
  seconds: number | null;
  totalMs: number;
  mine: boolean;
}) {
  if (seconds === null) return <div id="time" className="none" />;
  const total = totalMs / 1_000;
  const low = seconds <= Math.min(LOW_SECONDS, total / 2);
  return (
    <div
      id="time"
      className={`${mine ? '' : 'theirs'} ${low ? 'low' : ''}`}
      role="timer"
      aria-label={`${String(seconds)} seconds left`}
    >
      <span>
        <i
          ref={(node) => {
            node?.style.setProperty('--left', String(Math.min(1, seconds / total)));
          }}
        />
      </span>
      <b>{clockText(seconds)}</b>
    </div>
  );
}
