import type { Role } from '../content/effects';
import { living } from '../game/state';
import { classic } from './classic';
import { NOTHING, type Mode } from './mode';

/** Cards each surviving friend draws when one of their gang falls. */
const REVENGE = 2;

/** Two gangs in the open, sitting in turn. A loss makes the rest of that gang stronger. */
export const bloodFeud: Mode = {
  ...classic,
  id: 'blood_feud',
  players: [4, 5, 6, 7, 8],
  leader: null,
  deal(count, random) {
    const [one, two]: Role[] = random() < 0.5 ? ['red', 'blue'] : ['blue', 'red'];
    return Array.from({ length: count }, (_, i) => (i % 2 ? two : one) ?? 'red');
  },
  extraHealth: () => 0,
  openRoles: () => true,
  payout: (s, fallen) => ({
    ...NOTHING,
    draws: living(s)
      .filter((p) => p.role === fallen.role)
      .map((p) => ({ seat: p.seat, count: REVENGE })),
  }),
  winner(s) {
    const alive = living(s);
    if (!alive.some((p) => p.role === 'red')) return 'blue';
    return alive.some((p) => p.role === 'blue') ? null : 'red';
  },
};
