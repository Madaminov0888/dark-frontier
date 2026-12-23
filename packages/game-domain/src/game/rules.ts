import { weaponRange, type CardEffect, type CharacterEffect } from '../content/effects';
import { modeOf } from '../modes';
import { cardOf, living, playerAt, type GameState, type PlayerState } from './state';

/** Questions about the state. Nothing here changes it. */

export const hasGear = (s: GameState, p: PlayerState, effect: CardEffect): boolean =>
  p.gear.some((id) => cardOf(s, id).effect === effect);

export function reachOf(s: GameState, p: PlayerState): number {
  return Math.max(1, ...p.gear.map((id) => weaponRange(cardOf(s, id).effect) ?? 0));
}

export const distanceEffects = [
  'mustang',
  'built_in_mustang',
  'scope',
  'built_in_scope',
] as const satisfies readonly (CardEffect | CharacterEffect)[];
export type DistanceEffect = (typeof distanceEffects)[number];

export interface DistanceParts {
  /** Seats the shorter way round, counting only living players. */
  seats: number;
  /** What makes the way 1 longer each, and 1 shorter each. */
  further: DistanceEffect[];
  closer: DistanceEffect[];
}

export function distanceParts(s: GameState, from: number, to: number): DistanceParts {
  const ring = living(s).map((p) => p.seat);
  const steps = Math.abs(ring.indexOf(from) - ring.indexOf(to));
  const a = playerAt(s, from);
  const b = playerAt(s, to);
  const further: DistanceEffect[] = [];
  const closer: DistanceEffect[] = [];
  if (hasGear(s, b, 'mustang')) further.push('mustang');
  if (b.character === 'built_in_mustang') further.push('built_in_mustang');
  if (hasGear(s, a, 'scope')) closer.push('scope');
  if (a.character === 'built_in_scope') closer.push('built_in_scope');
  return { seats: Math.min(steps, ring.length - steps), further, closer };
}

/** Never below 1. */
export function distance(s: GameState, from: number, to: number): number {
  const { seats, further, closer } = distanceParts(s, from, to);
  return Math.max(1, seats + further.length - closer.length);
}

/** Whether `effect` can serve as a shot or a dodge for this player. */
export function countsAs(p: PlayerState, effect: CardEffect, as: 'shot' | 'dodge'): boolean {
  if (effect === as) return true;
  return p.character === 'swap_shot_and_dodge' && (effect === 'shot' || effect === 'dodge');
}

export const mayShootAgain = (s: GameState, p: PlayerState): boolean =>
  s.shotsThisTurn === 0 ||
  modeOf(s).freeShots(p.role) ||
  p.character === 'unlimited_shots' ||
  hasGear(s, p, 'weapon_rapid');

/** Cards on top of a normal draw. */
export function extraDraw(s: GameState, p: PlayerState): number {
  const fallen = p.character === 'draw_for_fallen' ? s.players.length - living(s).length : 0;
  return modeOf(s).extraDraw(p.role, s.players.length) + Math.min(fallen, 2);
}

export const canHealInPlay = (s: GameState): boolean => living(s).length > 2;

export type BlockReason =
  'shot_limit' | 'no_target' | 'full_health' | 'two_left' | 'response_only' | 'duplicate';
export interface Move {
  /** `null` when the card needs no target. */
  targets: number[] | null;
  blocked: BlockReason | null;
}

/** What the player whose turn it is may do with one hand card. */
export function moveFor(s: GameState, p: PlayerState, cardId: number): Move {
  const { effect } = cardOf(s, cardId);
  const others = living(s).filter((o) => o.seat !== p.seat);
  const aim = (ok: (o: PlayerState) => boolean): Move => {
    const targets = others.filter(ok).map((o) => o.seat);
    return { targets, blocked: targets.length ? null : 'no_target' };
  };
  const free = (blocked: BlockReason | null = null): Move => ({ targets: null, blocked });
  const holds = (o: PlayerState) => o.hand.length + o.gear.length > 0;

  if (countsAs(p, effect, 'shot')) {
    const range = reachOf(s, p);
    const move = aim((o) => distance(s, p.seat, o.seat) <= range);
    return mayShootAgain(s, p) ? move : { ...move, blocked: 'shot_limit' };
  }
  switch (effect) {
    case 'dodge':
      return free('response_only');
    case 'heal':
      return free(p.hp >= p.maxHp ? 'full_health' : canHealInPlay(s) ? null : 'two_left');
    case 'steal_near':
      return aim((o) => holds(o) && distance(s, p.seat, o.seat) <= 1);
    case 'force_discard':
      return aim(holds);
    case 'duel':
      return aim(() => true);
    case 'jail':
      return aim((o) => o.role !== modeOf(s).leader && !hasGear(s, o, 'jail'));
    default:
      return free(hasGear(s, p, effect) ? 'duplicate' : null);
  }
}

/** Hand cards this player may put down to answer what the game is waiting for. */
export function answersFor(s: GameState, p: PlayerState): number[] {
  const w = s.pending;
  if (
    w?.target !== p.seat ||
    w.kind === 'draft' ||
    w.kind === 'keep' ||
    w.kind === 'check' ||
    w.kind === 'haunt'
  )
    return [];
  // A healing card can take back the hit that would put a player out.
  const lastHit = p.hp <= 1 && canHealInPlay(s);
  const as =
    w.kind === 'dying'
      ? null
      : w.kind === 'duel' || w.attack === 'mass_shot_discard'
        ? 'shot'
        : 'dodge';
  return p.hand.filter((id) => {
    const { effect } = cardOf(s, id);
    return (as !== null && countsAs(p, effect, as)) || (lastHit && effect === 'heal');
  });
}

/** Living players a ghost may still come to. A card can only be taken from a hand that has one. */
export function hauntable(s: GameState): { gift: number[]; loss: number[] } {
  const open = living(s).filter((p) => !p.haunted);
  return {
    gift: open.map((p) => p.seat),
    loss: open.filter((p) => p.hand.length > 0).map((p) => p.seat),
  };
}

export function canMend(s: GameState, p: PlayerState): boolean {
  return (
    p.alive &&
    p.character === 'discard_two_to_heal' &&
    p.hand.length >= 2 &&
    p.hp < p.maxHp &&
    s.result === null &&
    s.pending?.kind !== 'keep'
  );
}
