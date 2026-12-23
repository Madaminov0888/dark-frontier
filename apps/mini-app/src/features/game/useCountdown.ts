import { useEffect, useState } from 'react';

const TICK_MS = 200;

/** Whole seconds until `endsAt`, or `null` when there is no limit. */
export function useCountdown(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const update = () => {
      setNow(Date.now());
    };
    update();
    const timer = setInterval(update, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [endsAt]);
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now - TICK_MS) / 1000));
}
