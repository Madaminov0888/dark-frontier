import { living, shuffle } from '../game/state';
import { classic } from './classic';
import { NOTHING, type Mode } from './mode';

/**
 * Extra health by table size. Computer players then win about as often on either side.
 * Measured over hundreds of matches, together with the extra cards below.
 */
const HEALTH: Record<number, number> = { 3: 1, 4: 3, 5: 4, 6: 7, 7: 8, 8: 10 };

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
  extraHealth: (role, count) => (role === 'legend' ? (HEALTH[count] ?? 0) : 0),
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
