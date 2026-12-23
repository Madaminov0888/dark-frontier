import { DUEL_PLAYERS, type Role } from '../content/effects';
import { living, must, shuffle, type Side } from '../game/state';
import { NOTHING, type Mode } from './mode';

const ROLES: Record<number, readonly Role[]> = {
  // The last two of a full game, face to face.
  2: ['sheriff', 'renegade'],
  3: ['deputy', 'renegade', 'outlaw'],
  4: ['sheriff', 'renegade', 'outlaw', 'outlaw'],
  5: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'deputy'],
  6: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy'],
  7: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
  8: ['sheriff', 'renegade', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
};

/** With three players there is no sheriff. Each hunts one other, and all of them know it. */
const TRIO = 3;
export const PREY: Partial<Record<Role, Role>> = {
  deputy: 'renegade',
  renegade: 'outlaw',
  outlaw: 'deputy',
};
const ALONE: Partial<Record<Role, Side>> = {
  deputy: 'law',
  renegade: 'renegade',
  outlaw: 'outlaws',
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
  openRoles: (count) => count === DUEL_PLAYERS || count === TRIO,
  starter: (players) => players.find((p) => p.role === 'deputy'),
  extraDraw: () => 0,
  handCap: () => Infinity,
  freeShots: () => false,
  payout(s, fallen, killer) {
    if (!killer) return NOTHING;
    if (s.players.length === TRIO) return { ...NOTHING, draws: [{ seat: killer.seat, count: 3 }] };
    if (fallen.role === 'outlaw') return { ...NOTHING, draws: [{ seat: killer.seat, count: 3 }] };
    if (fallen.role === 'deputy' && killer.role === 'sheriff')
      return { ...NOTHING, penalty: killer.seat };
    return NOTHING;
  },
  winner(s, fallen, killer) {
    const alive = living(s);
    if (s.players.length === TRIO) {
      const done = killer && PREY[killer.role] === fallen.role;
      const last = done ? killer : alive.length === 1 ? alive[0] : undefined;
      return last ? (ALONE[last.role] ?? null) : null;
    }
    if (!alive.some((p) => p.role === 'sheriff'))
      return alive.length === 1 && alive[0]?.role === 'renegade' ? 'renegade' : 'outlaws';
    return alive.some((p) => p.role === 'outlaw' || p.role === 'renegade') ? null : 'law';
  },
};
