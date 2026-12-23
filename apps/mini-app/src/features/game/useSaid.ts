import { useCallback, useEffect, useRef, useState } from 'react';

/** Shows lines one after another, and leaves the last one up. */
export function useSaid(first: string) {
  const [said, setSaid] = useState({ text: first, key: 0 });
  const queue = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const add = useCallback((lines: string[]) => {
    queue.current.push(...lines);
    const next = () => {
      const text = queue.current.shift();
      timer.current = undefined;
      if (text === undefined) return;
      setSaid((before) => ({ text, key: before.key + 1 }));
      timer.current = setTimeout(next, queue.current.length > 2 ? 400 : 850);
    };
    if (timer.current === undefined) next();
  }, []);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return { said, add };
}
