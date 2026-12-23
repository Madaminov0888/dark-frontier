import { DUEL_PLAYERS, type Role } from '../content/effects';
import { living, must, shuffle } from '../game/state';
import { NOTHING, type Mode } from './mode';

const ROLES: Record<number, readonly Role[]> = {
  // The last two of a full game, face to face.
  2: ['sheriff', 'renegade'],
  3: ['sheriff', 'renegade', 'outlaw'],
  4: ['sheriff', 'renegade', 'outlaw', 'outlaw'],
  5: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'deputy'],
  6: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy'],
  7: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
  8: ['sheriff', 'renegade', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
};

/** The game as everybody knows it: one sheriff in the open, all other roles hidden. */
export const classic: Mode = {
  id: 'classic',
  players: Object.keys(ROLES).map(Number),
  leader: 'sheriff',
  ghosts: false,
  lastDaylight: null,
  deal: (count, random) => shuffle(must(ROLES[count], 'role table'), random),
  extraHealth: (role, count) => (role === 'sheriff' && count !== DUEL_PLAYERS ? 1 : 0),
  openRoles: (count) => count === DUEL_PLAYERS,
  extraDraw: () => 0,
  freeShots: () => false,
  payout(_s, fallen, killer) {
    if (!killer) return NOTHING;
    if (fallen.role === 'outlaw') return { ...NOTHING, draws: [{ seat: killer.seat, count: 3 }] };
    if (fallen.role === 'deputy' && killer.role === 'sheriff')
      return { ...NOTHING, penalty: killer.seat };
    return NOTHING;
  },
  winner(s) {
    const alive = living(s);
    if (!alive.some((p) => p.role === 'sheriff'))
      return alive.length === 1 && alive[0]?.role === 'renegade' ? 'renegade' : 'outlaws';
    return alive.some((p) => p.role === 'outlaw' || p.role === 'renegade') ? null : 'law';
  },
};
