import { living, shuffle } from '../game/state';
import { classic } from './classic';
import { NOTHING, type Mode } from './mode';

/** One famous outlaw against the whole table. */
export const mostWanted: Mode = {
  ...classic,
  id: 'most_wanted',
  players: [3, 4, 5, 6, 7, 8],
  leader: 'legend',
  deal: (count, random) =>
    shuffle(
      Array.from({ length: count }, (_, i) => (i ? 'posse' : 'legend')),
      random,
    ),
  extraHealth: (role, count) => (role === 'legend' ? count : 0),
  openRoles: () => true,
  extraDraw: (role, count) => (role === 'legend' ? Math.floor((count - 1) / 2) : 0),
  freeShots: (role) => role === 'legend',
  payout: (_s, _fallen, killer) =>
    killer?.role === 'legend' ? { ...NOTHING, draws: [{ seat: killer.seat, count: 2 }] } : NOTHING,
  winner(s) {
    const alive = living(s);
    if (!alive.some((p) => p.role === 'legend')) return 'posse';
    return alive.length === 1 ? 'legend' : null;
  },
};
