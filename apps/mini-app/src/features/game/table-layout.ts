import type { GameView } from '@dark-frontier/game-domain';
import type { Spot } from '../../game-renderer/table-scene';

/** Where the others sit, by how many there are, clockwise from the viewer's left. */
const SPOTS: Record<number, Spot[]> = {
  1: [[0.5, 0.25]],
  2: [
    [0.2, 0.36],
    [0.8, 0.36],
  ],
  3: [
    [0.13, 0.62],
    [0.5, 0.235],
    [0.87, 0.62],
  ],
  4: [
    [0.13, 0.72],
    [0.2, 0.23],
    [0.8, 0.23],
    [0.87, 0.72],
  ],
  5: [
    [0.13, 0.76],
    [0.13, 0.31],
    [0.5, 0.235],
    [0.87, 0.31],
    [0.87, 0.76],
  ],
  6: [
    [0.12, 0.8],
    [0.12, 0.42],
    [0.36, 0.2],
    [0.68, 0.2],
    [0.88, 0.42],
    [0.88, 0.8],
  ],
  7: [
    [0.11, 0.83],
    [0.11, 0.5],
    [0.27, 0.21],
    [0.5, 0.2],
    [0.73, 0.21],
    [0.89, 0.5],
    [0.89, 0.83],
  ],
};
/** The same around the wide table, where the viewer's cards take the bottom quarter. */
const WIDE_SPOTS: Record<number, Spot[]> = {
  1: [[0.5, 0.19]],
  2: [
    [0.22, 0.27],
    [0.78, 0.27],
  ],
  3: [
    [0.13, 0.45],
    [0.5, 0.15],
    [0.87, 0.45],
  ],
  4: [
    [0.13, 0.54],
    [0.29, 0.18],
    [0.71, 0.18],
    [0.87, 0.54],
  ],
  5: [
    [0.13, 0.56],
    [0.23, 0.2],
    [0.5, 0.15],
    [0.77, 0.2],
    [0.87, 0.56],
  ],
  6: [
    [0.13, 0.6],
    [0.14, 0.27],
    [0.375, 0.15],
    [0.625, 0.15],
    [0.86, 0.27],
    [0.87, 0.6],
  ],
  7: [
    [0.13, 0.62],
    [0.1, 0.32],
    [0.29, 0.15],
    [0.5, 0.15],
    [0.71, 0.15],
    [0.9, 0.32],
    [0.87, 0.62],
  ],
};
const OFF_TABLE: Spot = [0.5, 1.05];
const ACROSS: Spot = [0.5, 0.235];

/** The seat at the bottom edge: the viewer's own, or the first one for a watcher. */
export const baseSeat = (view: Pick<GameView, 'you'>): number => view.you ?? 0;

/** The place of a seat on the viewer's own table. The viewer sits just below its edge. */
export function spotOf(
  seat: number,
  you: number,
  /** Seats in the order people sit. */
  order: readonly number[],
  wide: boolean,
): Spot {
  if (seat === you) return OFF_TABLE;
  const players = order.length;
  const steps = order.indexOf(seat) - order.indexOf(you);
  const spots = wide ? WIDE_SPOTS : SPOTS;
  return spots[players - 1]?.[((steps + players) % players) - 1] ?? ACROSS;
}

/** Seats in turn order, starting after the viewer. */
export function othersFrom(you: number, order: readonly number[]): number[] {
  const at = order.indexOf(you);
  return [...order.slice(at + 1), ...order.slice(0, at)];
}

/** Gear hangs on the side of the seat that has room. */
export function gearSide([x, y]: Spot, players: number, wide: boolean): string {
  if (wide) return `${x > 0.5 ? 'l' : ''} ${y > 0.5 ? 'low' : ''}`;
  const full = players === 7;
  const left = x > 0.5 !== (full && y < 0.25);
  return `${left ? 'l' : ''} ${full && y === 0.42 ? 'lo' : ''} ${y > 0.7 ? 'low' : ''}`;
}
