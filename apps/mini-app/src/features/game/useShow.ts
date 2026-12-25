import type { Card, ViewEvent } from '@dark-frontier/game-domain';
import type { Beat } from '@dark-frontier/game-room';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Verdict } from './words';

/** More beats than this waiting means the table has fallen behind, so it hurries. */
const BEHIND = 6;
const HURRIED = 0.3;

export interface Scene {
  beat: Beat<ViewEvent>;
  text: string | null;
  verdict: Verdict | null;
  cards: (Card | null)[];
  /** Whether the viewer did this. They know what they did, so it passes quickly. */
  own: boolean;
}

export interface Shown {
  key: number;
  text: string;
  verdict: Verdict | null;
  /** Cards shown large now. */
  cards: (Card | null)[];
  /** Whether they turn over, as in a check. */
  check: boolean;
  ms: number;
}

/**
 * Shows what happened one beat after another, and leaves the last line up. `run` starts the
 * pictures and sounds of a beat. `busy` is true until the last one has been seen.
 */
export function useShow(first: string, run: (scene: Scene) => void) {
  const [shown, setShown] = useState<Shown>({
    key: 0,
    text: first,
    verdict: null,
    cards: [],
    check: false,
    ms: 0,
  });
  const [busy, setBusy] = useState(false);
  const queue = useRef<Scene[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** How many of the waiting beats have been overtaken by the viewer's own move. */
  const old = useRef(0);
  const start = useRef(run);
  useEffect(() => {
    start.current = run;
  });

  const next = useCallback(function step() {
    const scene = queue.current.shift();
    timer.current = undefined;
    if (!scene) {
      setBusy(false);
      setShown((before) => ({ ...before, cards: [] }));
      return;
    }
    const hurry = old.current > 0 || queue.current.length > BEHIND;
    old.current = Math.max(0, old.current - 1);
    const check = scene.beat.events.some((e) => e.type === 'fate');
    const ms = scene.beat.ms * (hurry || (scene.own && scene.cards.length === 0) ? HURRIED : 1);
    start.current(scene);
    setShown((before) => ({
      key: before.key + 1,
      text: scene.text ?? before.text,
      verdict: scene.text === null ? before.verdict : scene.verdict,
      cards: scene.cards,
      check,
      ms,
    }));
    timer.current = setTimeout(step, ms);
  }, []);

  /** `hurry` when the viewer moved on, so what they have not looked at yet passes quickly. */
  const show = useCallback(
    (scenes: Scene[], hurry: boolean) => {
      if (hurry) old.current = queue.current.length;
      queue.current.push(...scenes);
      if (hurry) clearTimeout(timer.current);
      if (hurry || timer.current === undefined) {
        setBusy(true);
        next();
      }
    },
    [next],
  );

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return { shown, busy, show };
}
