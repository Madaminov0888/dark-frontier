import {
  extraCost,
  isDelayed,
  isGear,
  lootKind,
  shotRange,
  stopsShot,
  weaponRange,
  type CardEffect,
  type CharacterEffect,
  type Suit,
} from '../content/effects';
import { modeOf } from '../modes';
import { cardOf, living, playerAt, type GameState, type PlayerState } from './state';

/** Questions about the state. Nothing here changes it. */

/** Whether a player has this ability now, their own or a borrowed one. */
export const has = (_s: GameState, p: PlayerState, ability: CharacterEffect): boolean =>
  p.character === ability || p.borrowed.includes(ability);

/** The suit a card counts as. */
export const suitOf = (s: GameState, id: number): Suit => cardOf(s, id).suit;

/** Whether the card lies in front of the player, even if something keeps it from working. */
export const hasGear = (s: GameState, p: PlayerState, effect: CardEffect): boolean =>
  p.gear.some((id) => cardOf(s, id).effect === effect);

/** One character switches off everybody else's gear during her turn. */
export const isSilenced = (s: GameState, p: PlayerState): boolean =>
  p.seat !== s.turn && has(s, playerAt(s, s.turn), 'silence_gear');

/** Whether the card lies in front of the player and works. */
export const wears = (s: GameState, p: PlayerState, effect: CardEffect): boolean =>
  hasGear(s, p, effect) && !isSilenced(s, p);

/** Whether cards of one suit from other players do nothing to this player. */
export const isImmune = (s: GameState, p: PlayerState, card: number | null): boolean =>
  card !== null && has(s, p, 'ignore_diamonds') && suitOf(s, card) === 'D';

export function handLimit(s: GameState, p: PlayerState): number {
  const limit = Math.min(p.hp, modeOf(s).handCap(p.role));
  return has(s, p, 'hold_ten') ? Math.max(10, limit) : limit;
}

export function reachOf(s: GameState, p: PlayerState): number {
  return Math.max(1, ...p.gear.map((id) => weaponRange(cardOf(s, id).effect) ?? 0));
}

const FURTHER = ['mustang', 'hideout'] as const;
const CLOSER = ['scope', 'binoculars'] as const;
export const distanceEffects = [
  ...FURTHER,
  ...CLOSER,
  'built_in_mustang',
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
  const further: DistanceEffect[] = FURTHER.filter((effect) => wears(s, b, effect));
  const closer: DistanceEffect[] = CLOSER.filter((effect) => wears(s, a, effect));
  if (has(s, b, 'built_in_mustang')) further.push('built_in_mustang');
  if (has(s, a, 'built_in_scope')) closer.push('built_in_scope');
  return { seats: Math.min(steps, ring.length - steps), further, closer };
}

/** Never below 1. */
export function distance(s: GameState, from: number, to: number): number {
  const { seats, further, closer } = distanceParts(s, from, to);
  return Math.max(1, seats + further.length - closer.length);
}

/** Whether a hand card can serve as a shot or a dodge for this player. */
export function countsAs(
  s: GameState,
  p: PlayerState,
  effect: CardEffect,
  as: 'shot' | 'dodge',
): boolean {
  if (as === 'shot' ? effect === 'shot' : stopsShot(effect) && !isGear(effect)) return true;
  if (as === 'dodge' && has(s, p, 'anything_dodges')) return true;
  return has(s, p, 'swap_shot_and_dodge') && (effect === 'shot' || effect === 'dodge');
}

export const mayShootAgain = (s: GameState, p: PlayerState): boolean =>
  s.shotsThisTurn === 0 ||
  modeOf(s).freeShots(p.role) ||
  has(s, p, 'unlimited_shots') ||
  wears(s, p, 'weapon_rapid');

/** Cards a player's own draw is worth, before anything their mode adds. */
export function drawsPerTurn(s: GameState, p: PlayerState): number {
  if (has(s, p, 'draw_three_cards')) return 3;
  return has(s, p, 'draw_by_wounds') ? 1 + p.maxHp - p.hp : 2;
}

/** Cards on top of a normal draw. */
export function extraDraw(s: GameState, p: PlayerState): number {
  const fallen = has(s, p, 'draw_for_fallen') ? s.players.length - living(s).length : 0;
  return modeOf(s).extraDraw(p.role, s.players.length) + Math.min(fallen, 2);
}

export const canHealInPlay = (s: GameState): boolean => living(s).length > 2;

/** Health that one healing card gives back. */
export const healPower = (s: GameState, p: PlayerState): number =>
  has(s, p, 'strong_heal') ? 2 : 1;

export const blockReasons = [
  'shot_limit',
  'no_target',
  'full_health',
  'two_left',
  'response_only',
  'duplicate',
  'fresh',
  'no_cost',
  'used_up',
  'last_health',
] as const;
export type BlockReason = (typeof blockReasons)[number];
export interface Move {
  /** `null` when the card needs no target. */
  targets: number[] | null;
  blocked: BlockReason | null;
  /** How far the card reaches, when distance matters. */
  range: number | null;
  /** Hand cards that must be discarded with it. */
  cost: number;
  /** Set when the player also chooses a card of the target. */
  loot: 'take' | 'remove' | null;
}

/** What the player whose turn it is may do with one hand card, or with gear laid down earlier. */
export function moveFor(s: GameState, p: PlayerState, cardId: number): Move {
  const { effect } = cardOf(s, cardId);
  const worn = p.gear.includes(cardId);
  const cost = worn ? 0 : extraCost(effect);
  const others = living(s).filter((o) => o.seat !== p.seat);
  const make = (targets: number[] | null, blocked: BlockReason | null, range?: number): Move => ({
    targets,
    blocked: blocked ?? (cost > 0 && p.hand.length <= cost ? 'no_cost' : null),
    range: range !== undefined && Number.isFinite(range) ? range : null,
    cost,
    loot: lootKind(effect),
  });
  const aim = (ok: (o: PlayerState) => boolean, range = Infinity): Move => {
    const targets = others
      .filter((o) => !isImmune(s, o, cardId) && distance(s, p.seat, o.seat) <= range && ok(o))
      .map((o) => o.seat);
    return make(targets, targets.length ? null : 'no_target', range);
  };
  const free = (blocked: BlockReason | null = null): Move => make(null, blocked);
  const holds = (o: PlayerState) => o.hand.length + o.gear.length > 0;
  const hurt = (o: PlayerState) => o.hp < o.maxHp;

  if (worn && (!isDelayed(effect) || p.fresh.includes(cardId))) return free('fresh');
  // Laying gear down. Delayed gear does its work on a later turn.
  if (isGear(effect) && !worn && effect !== 'jail')
    return free(hasGear(s, p, effect) ? 'duplicate' : null);
  if (!worn && countsAs(s, p, effect, 'shot')) {
    const move = aim(() => true, reachOf(s, p));
    return mayShootAgain(s, p) ? move : { ...move, blocked: 'shot_limit' };
  }
  const range = shotRange(effect);
  if (range !== undefined) return aim(() => true, range === 'reach' ? reachOf(s, p) : range);
  if (stopsShot(effect)) return free('response_only');
  switch (effect) {
    case 'heal':
      return free(!hurt(p) ? 'full_health' : canHealInPlay(s) ? null : 'two_left');
    case 'whisky':
    case 'canteen':
      return free(hurt(p) ? null : 'full_health');
    case 'tequila': {
      const targets = living(s)
        .filter(hurt)
        .map((o) => o.seat);
      return make(targets, targets.length ? null : 'full_health');
    }
    case 'steal_near':
      return aim(holds, 1);
    case 'rag_time':
    case 'conestoga':
    case 'force_discard':
    case 'can_can':
      return aim(holds);
    case 'brawl':
      return free(others.some(holds) ? null : 'no_target');
    case 'duel':
      return aim(() => true);
    case 'jail':
      return aim((o) => o.role !== modeOf(s).leader && !hasGear(s, o, 'jail'));
    default:
      return free();
  }
}

/** An ability the player can start in their own turn. */
export interface Power {
  ability: CharacterEffect;
  /** Hand cards it costs. */
  cards: number;
  /** Hand cards that may pay for it. */
  from: number[];
  targets: number[] | null;
  blocked: BlockReason | null;
}

const PER_TURN: Partial<Record<CharacterEffect, number>> = { two_for_shot: 1, gear_for_cards: 2 };

export function powersFor(s: GameState, p: PlayerState): Power[] {
  const powers: Power[] = [];
  const add = (power: Omit<Power, 'blocked'>, blocked: BlockReason | null) => {
    const { ability, cards, from, targets } = power;
    if (!has(s, p, ability)) return;
    const usedUp = (s.used[ability] ?? 0) >= (PER_TURN[ability] ?? Infinity);
    powers.push({
      ...power,
      blocked: usedUp
        ? 'used_up'
        : (blocked ??
          (from.length < cards ? 'no_cost' : targets?.length === 0 ? 'no_target' : null)),
    });
  };
  add(
    { ability: 'bleed_to_draw', cards: 0, from: [], targets: null },
    p.hp <= 1 ? 'last_health' : null,
  );
  const near = living(s).filter(
    (o) => o.seat !== p.seat && distance(s, p.seat, o.seat) <= reachOf(s, p),
  );
  add({ ability: 'two_for_shot', cards: 2, from: p.hand, targets: near.map((o) => o.seat) }, null);
  const gear = p.hand.filter((id) => {
    const { effect } = cardOf(s, id);
    return isGear(effect) && !isDelayed(effect);
  });
  add({ ability: 'gear_for_cards', cards: 1, from: gear, targets: null }, null);
  return powers;
}

/** Cards this player may use to answer what the game is waiting for, from the hand or laid down. */
export function answersFor(s: GameState, p: PlayerState): number[] {
  const w = s.pending;
  if (w?.target !== p.seat || (w.kind !== 'attack' && w.kind !== 'duel' && w.kind !== 'dying'))
    return [];
  // A healing card can take back the hit that would put a player out.
  const lastHit = p.hp <= 1 && canHealInPlay(s);
  const as =
    w.kind === 'dying'
      ? null
      : w.kind === 'duel' || w.attack === 'mass_shot_discard'
        ? 'shot'
        : 'dodge';
  const hand = p.hand.filter((id) => {
    const { effect } = cardOf(s, id);
    return (as !== null && countsAs(s, p, effect, as)) || (lastHit && effect === 'heal');
  });
  const worn = p.gear.filter(
    (id) => as === 'dodge' && stopsShot(cardOf(s, id).effect) && !p.fresh.includes(id),
  );
  return isSilenced(s, p) ? hand : [...hand, ...worn];
}

/** Whether answering with this card takes back the hit instead of stopping it. */
export function healsHit(s: GameState, p: PlayerState, id: number): boolean {
  if (cardOf(s, id).effect !== 'heal') return false;
  // One character can stop a shot with any card. A healing card then does the better thing.
  const stops =
    s.pending?.kind === 'attack' &&
    s.pending.attack !== 'mass_shot_discard' &&
    has(s, p, 'anything_dodges');
  return !stops;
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
    has(s, p, 'discard_two_to_heal') &&
    p.hand.length >= 2 &&
    p.hp < p.maxHp &&
    s.result === null &&
    s.pending?.kind !== 'keep'
  );
}
