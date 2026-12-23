import { useSyncExternalStore } from 'react';

/**
 * Which of the two layouts fits the window: the phone's, or the wide one for computers. The `wide`
 * class and the `--u` unit on the page come only from here, so styles and code always agree.
 */
export interface ScreenShape {
  wide: boolean;
  /** Pixels per unit of the wide layout, which is drawn for 1440 by 860. */
  unit: number;
}

const DRAWN = { width: 1440, height: 860 };

export function shapeOf(width: number, height: number): ScreenShape {
  const unit = Math.min(width / DRAWN.width, height / DRAWN.height);
  return {
    wide: width >= 760 && width >= height * 1.1,
    unit: Math.round(Math.min(2, Math.max(0.5, unit)) * 1_000) / 1_000,
  };
}

let shape = shapeOf(innerWidth, innerHeight);
const listeners = new Set<() => void>();

function apply() {
  const root = document.documentElement;
  root.classList.toggle('wide', shape.wide);
  root.style.setProperty('--u', `${String(shape.unit)}px`);
}

export function watchScreen(): void {
  apply();
  addEventListener('resize', () => {
    const next = shapeOf(innerWidth, innerHeight);
    if (next.wide === shape.wide && next.unit === shape.unit) return;
    shape = next;
    apply();
    for (const listener of listeners) listener();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useScreen = (): ScreenShape => useSyncExternalStore(subscribe, () => shape);
