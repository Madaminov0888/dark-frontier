import { living, shuffle } from '../game/state';
import { classic } from './classic';
import { NOTHING, type Mode } from './mode';

/**
 * Extra health by table size. Computer players then win about as often on either side.
 * Measured over hundreds of matches, together with the extra cards below.
 */
const HEALTH: Record<number, number> = { 3: 1, 4: 3, 5: 4, 6: 5, 7: 10, 8: 10 };
const EXTRA_CARDS: Record<number, number> = { 3: 1, 4: 1, 5: 2, 6: 3, 7: 3, 8: 4 };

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
  extraDraw: (role, count) => (role === 'legend' ? (EXTRA_CARDS[count] ?? 0) : 0),
  // More would not fit in a hand on a phone.
  handCap: (role) => (role === 'legend' ? 8 : Infinity),
  freeShots: (role) => role === 'legend',
  payout: (_s, _fallen, killer) =>
    killer?.role === 'legend' ? { ...NOTHING, draws: [{ seat: killer.seat, count: 2 }] } : NOTHING,
  winner(s) {
    const alive = living(s);
    if (!alive.some((p) => p.role === 'legend')) return 'posse';
    return alive.length === 1 ? 'legend' : null;
  },
};
