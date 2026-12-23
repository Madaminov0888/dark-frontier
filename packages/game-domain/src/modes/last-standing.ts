import { living } from '../game/state';
import { classic } from './classic';
import { NOTHING, type Mode } from './mode';

/** Everybody against everybody. After dark, a player who hurts nobody loses health. */
export const lastStanding: Mode = {
  ...classic,
  id: 'last_standing',
  players: [2, 3, 4, 5, 6, 7, 8],
  leader: null,
  lastDaylight: 5,
  deal: (count) => Array.from({ length: count }, () => 'loner' as const),
  extraHealth: () => 0,
  openRoles: () => true,
  payout: (_s, _fallen, killer) =>
    killer ? { ...NOTHING, draws: [{ seat: killer.seat, count: 3 }] } : NOTHING,
  winner: (s) => (living(s).length === 1 ? 'loner' : null),
};
