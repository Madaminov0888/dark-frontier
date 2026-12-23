import {
  boostOf,
  chargeCost,
  extraCost,
  isBlue,
  isCharged,
  MAX_LOAD,
  TOKENS,
  type Boost,
  isDelayed,
  isGear,
  isPlaced,
  lootKind,
  shotRange,
  stopsShot,
  weaponRange,
  type CardEffect,
  type CharacterEffect,
  type Suit,
} from '../content/effects';
import { goods, NUGGETS, ON_OFFER, type GoodsEffect } from '../content/goods';
import { eventPowers, type EventEffect } from '../content/events';
import { modeOf } from '../modes';
import type { GameAction, PowerId } from './actions';
import { cardOf, living, playerAt, seatsAfter, type GameState, type PlayerState } from './state';

/** Questions about the state. Nothing here changes it. */

/** Whether this event card counts now. */
export const isOn = (s: GameState, event: EventEffect): boolean =>
  s.event === event || s.show === event;

/** The abilities a player has now, their own and borrowed ones. */
export const abilitiesOf = (s: GameState, p: PlayerState): CharacterEffect[] =>
  isOn(s, 'hangover') ? [] : [p.character, ...p.borrowed];

export const has = (s: GameState, p: PlayerState, ability: CharacterEffect): boolean =>
  abilitiesOf(s, p).includes(ability);

/** The suit a card counts as. */
export const suitOf = (s: GameState, id: number): Suit =>
  isOn(s, 'blessing') ? 'H' : isOn(s, 'curse') ? 'S' : cardOf(s, id).suit;
export const isRed = (suit: Suit): boolean => suit === 'H' || suit === 'D';

/** Whether the card lies in front of the player, even if something keeps it from working. */
export const hasGear = (s: GameState, p: PlayerState, effect: CardEffect): boolean =>
  p.gear.some((id) => cardOf(s, id).effect === effect);

/** One event switches off all gear, and one character everybody else's during her turn. */
export const isSilenced = (s: GameState, p: PlayerState): boolean =>
  isOn(s, 'lasso') || (p.seat !== s.turn && has(s, playerAt(s, s.turn), 'silence_gear'));

/** Whether the card lies in front of the player and works. */
export const wears = (s: GameState, p: PlayerState, effect: CardEffect): boolean =>
  hasGear(s, p, effect) && !isSilenced(s, p);

export const owns = (p: PlayerState, effect: GoodsEffect): boolean => p.goods.includes(effect);

/** Whether cards of one suit from other players do nothing to this player. */
export const isImmune = (s: GameState, p: PlayerState, card: number | null): boolean =>
  card !== null && (has(s, p, 'ignore_diamonds') || owns(p, 'calumet')) && suitOf(s, card) === 'D';

export function handLimit(s: GameState, p: PlayerState): number {
  const limit = Math.min(p.hp, modeOf(s).handCap(p.role));
  return Math.max(limit, has(s, p, 'hold_ten') ? 10 : 0, owns(p, 'gun_belt') ? 8 : 0);
}

export function reachOf(s: GameState, p: PlayerState): number {
  if (isOn(s, 'lasso')) return 1;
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
  if (s.tower && from === s.turn) return { seats: 1, further: [], closer: [] };
  const ring = s.order.filter((seat) => playerAt(s, seat).alive);
  const steps = Math.abs(ring.indexOf(from) - ring.indexOf(to));
  const a = playerAt(s, from);
  const b = playerAt(s, to);
  const further: DistanceEffect[] = FURTHER.filter((effect) => wears(s, b, effect));
  const closer: DistanceEffect[] = CLOSER.filter((effect) => wears(s, a, effect));
  if (has(s, b, 'built_in_mustang')) further.push('built_in_mustang');
  if (has(s, a, 'built_in_scope')) closer.push('built_in_scope');
  const seats = isOn(s, 'ambush') ? 1 : Math.min(steps, ring.length - steps);
  return { seats, further, closer };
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
  if (as === 'shot' && isOn(s, 'showdown')) return true;
  if (as === 'dodge' && isOn(s, 'showdown') && effect === 'shot') return true;
  if (as === 'dodge' && effect === 'dodge' && has(s, p, 'big_body')) return false;
  if (as === 'shot' ? effect === 'shot' : stopsShot(effect) && !isGear(effect)) return true;
  if (as === 'dodge' && has(s, p, 'anything_dodges')) return true;
  return has(s, p, 'swap_shot_and_dodge') && (effect === 'shot' || effect === 'dodge');
}

export const mayShootAgain = (s: GameState, p: PlayerState): boolean =>
  s.shotsThisTurn < (isOn(s, 'shootout') ? 2 : 1) + s.extraShots ||
  modeOf(s).freeShots(p.role) ||
  has(s, p, 'unlimited_shots') ||
  wears(s, p, 'weapon_rapid');

/** Whether cards that take cards can be answered, so that everybody is asked, whatever they hold. */
export const hasEscapes = (s: GameState): boolean => s.packs.includes('valley-of-shadows');

const pays = (s: GameState, id: number): boolean =>
  isCharged(cardOf(s, id).effect) && cardOf(s, id).effect !== 'bomb';

/** Every token a player can pay with, from their character and from their own loaded gear. */
export const tokensOf = (s: GameState, p: PlayerState): number =>
  p.tokens + p.gear.reduce((sum, id) => sum + (pays(s, id) ? (s.loads[id] ?? 0) : 0), 0);
/** Loaded gear that can pay, the fullest first. */
export const payers = (s: GameState, p: PlayerState): number[] =>
  p.gear.filter((id) => pays(s, id)).sort((a, b) => (s.loads[b] ?? 0) - (s.loads[a] ?? 0));
/** Tokens that nobody has. */
export const tokensLeft = (s: GameState): number =>
  TOKENS -
  s.players.reduce((sum, p) => sum + p.tokens, 0) -
  Object.values(s.loads).reduce((sum, n) => sum + n, 0);

/** What tokens can add to a card now, or `null` when there is nothing or not enough of them. */
export function boostFor(s: GameState, p: PlayerState, id: number): Boost | null {
  const { effect } = cardOf(s, id);
  const weapon =
    effect === 'shot' &&
    ((wears(s, p, 'double_barrel') && suitOf(s, id) === 'D') ||
      wears(s, p, 'big_fifty') ||
      wears(s, p, 'buntline') ||
      wears(s, p, 'thunderer'));
  const boost = weapon ? { cost: 1, max: 1, seats: false } : boostOf(effect);
  if (!boost) return null;
  const max = Math.min(boost.max, Math.floor(tokensOf(s, p) / boost.cost));
  return max > 0 ? { ...boost, max } : null;
}

/** Whether what the game waits for was started by a brown card that is not a shot. */
function isBrownTrick(s: GameState): boolean {
  const w = s.pending;
  if (w?.kind !== 'attack' && w?.kind !== 'duel' && w?.kind !== 'toss') return false;
  if (w.card === null || w.source === w.target) return false;
  const { effect } = cardOf(s, w.card);
  return !isGear(effect) && effect !== 'shot' && (w.kind !== 'attack' || !w.bang);
}

/** Cards a player's own draw is worth, before anything their mode adds. */
export function drawsPerTurn(s: GameState, p: PlayerState): number {
  const normal = p.ghost && !p.bound ? 3 : normalDraw(s, p);
  const given = s.turn === p.seat ? s.marked.length : 0;
  return Math.max(0, (isOn(s, 'thirst') ? Math.max(1, normal - 1) : normal) - given);
}
function normalDraw(s: GameState, p: PlayerState): number {
  if (has(s, p, 'draw_three_cards')) return 3;
  return has(s, p, 'draw_by_wounds') ? 1 + p.maxHp - p.hp : 2;
}

/** Cards on top of a normal draw. */
export function extraDraw(s: GameState, p: PlayerState): number {
  const fallen = has(s, p, 'draw_for_fallen') ? s.players.length - living(s).length : 0;
  return (
    modeOf(s).extraDraw(p.role, s.players.length) +
    Math.min(fallen, 2) +
    (has(s, p, 'draw_bare') && !p.gear.some((id) => isBlue(cardOf(s, id).effect)) ? 2 : 0) +
    Number(isOn(s, 'train_arrival')) +
    Number(owns(p, 'pickaxe'))
  );
}

export const canHealInPlay = (s: GameState): boolean =>
  living(s).filter((p) => !p.ghost).length > 2 && !isOn(s, 'reverend');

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
  'event',
  'no_nuggets',
  'no_tokens',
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
  /** Hand cards that can pay for it. */
  from: number[];
  /** Set when the player also chooses a card of the target. */
  loot: 'take' | 'remove' | null;
  /** What tokens can add. */
  boost: Boost | null;
  /** Tokens that using it costs. */
  tokens: number;
}

/** What the player whose turn it is may do with one hand card, or with gear laid down earlier. */
export function moveFor(s: GameState, p: PlayerState, cardId: number): Move {
  const { effect } = cardOf(s, cardId);
  const worn = p.gear.includes(cardId);
  const cost = worn ? 0 : extraCost(effect);
  const others = living(s).filter((o) => o.seat !== p.seat);
  const from =
    cost === 0
      ? []
      : p.hand.filter(
          (id) =>
            id !== cardId && (effect !== 'aim' || countsAs(s, p, cardOf(s, id).effect, 'shot')),
        );
  const make = (targets: number[] | null, blocked: BlockReason | null, range?: number): Move => ({
    targets,
    blocked: blocked ?? (from.length < cost ? 'no_cost' : null),
    range: range !== undefined && Number.isFinite(range) ? range : null,
    cost,
    from,
    loot: lootKind(effect),
    boost: worn ? null : boostFor(s, p, cardId),
    tokens: worn ? chargeCost(effect) : 0,
  });
  /** One character is above high brown cards that are meant for them alone. */
  const isAbove = (o: PlayerState) =>
    !isGear(effect) && cardOf(s, cardId).rank >= 11 && has(s, o, 'ignore_high');
  const aim = (ok: (o: PlayerState) => boolean, range = Infinity): Move => {
    const targets = others
      .filter(
        (o) =>
          !isImmune(s, o, cardId) && !isAbove(o) && distance(s, p.seat, o.seat) <= range && ok(o),
      )
      .map((o) => o.seat);
    return make(targets, targets.length ? null : 'no_target', range);
  };
  const free = (blocked: BlockReason | null = null): Move => make(null, blocked);
  const holds = (o: PlayerState) => o.hand.length + o.gear.length > 0;
  const hurt = (o: PlayerState) => o.hp < o.maxHp && !o.ghost;

  if (worn && ((!isDelayed(effect) && !isCharged(effect)) || p.fresh.includes(cardId)))
    return free('fresh');
  if (worn && isSilenced(s, p)) return free('event');
  if (worn && tokensOf(s, p) < chargeCost(effect)) return free('no_tokens');
  if (isGear(effect) && !worn && isOn(s, 'judge')) return free('event');
  // Any card can be a shot during one event, but that is started with a button.
  const shoots =
    effect === 'shot' ||
    effect === 'aim' ||
    effect === 'fanning' ||
    (effect === 'dodge' && has(s, p, 'swap_shot_and_dodge'));
  if (isOn(s, 'gag') && !worn && s.played >= 2) return free('event');
  if (isOn(s, 'sermon') && !worn && shoots) return free('event');
  if (effect === 'heal' && isOn(s, 'reverend')) return free('event');
  // Laying gear down. Delayed gear does its work on a later turn.
  if (isGear(effect) && !worn && !isPlaced(effect))
    return free(hasGear(s, p, effect) ? 'duplicate' : null);
  if (!worn && shoots) {
    const move = aim((o) => !o.ghost, reachOf(s, p));
    return mayShootAgain(s, p) ? move : { ...move, blocked: 'shot_limit' };
  }
  const range = shotRange(effect);
  if (range !== undefined) return aim((o) => !o.ghost, range === 'reach' ? reachOf(s, p) : range);
  if (worn)
    switch (effect) {
      case 'ace_up_sleeve':
      case 'bandolier':
      case 'bell_tower':
        return free();
      case 'beer_keg':
        return free(hurt(p) ? null : 'full_health');
      case 'lock_pick':
        return aim((o) => o.hand.length > 0);
      case 'whip':
        return aim((o) => o.gear.length > 0);
      default:
    }
  if (stopsShot(effect) || effect === 'escape' || effect === 'saved') return free('response_only');
  switch (effect) {
    case 'heal':
      return free(!hurt(p) ? 'full_health' : canHealInPlay(s) ? null : 'two_left');
    case 'little_nip':
    case 'whisky':
    case 'last_call':
    case 'canteen':
      return free(hurt(p) ? null : 'full_health');
    case 'tequila': {
      const targets = living(s)
        .filter(hurt)
        .map((o) => o.seat);
      return make(targets, targets.length ? null : 'full_health');
    }
    case 'scout':
      return aim((o) => o.gear.length > 0);
    case 'rust':
      return free(others.some((o) => tokensOf(s, o) > 0) ? null : 'no_target');
    case 'steal_near':
      return aim(holds, 1);
    case 'rag_time':
    case 'conestoga':
    case 'force_discard':
    case 'can_can':
      return aim(holds);
    case 'brawl':
      return free(others.some(holds) ? null : 'no_target');
    case 'arrow':
    case 'duel':
      return aim((o) => !o.ghost);
    case 'bomb':
      return make(
        living(s)
          .filter((o) => !hasGear(s, o, 'bomb') && !o.ghost)
          .map((o) => o.seat),
        null,
      );
    case 'poker':
      return free(others.some((o) => o.hand.length > 0) ? null : 'no_target');
    case 'bounty':
    case 'rattlesnake':
      return aim((o) => !o.ghost && !hasGear(s, o, effect));
    case 'ghost': {
      const gone = s.players.filter((o) => !o.alive).map((o) => o.seat);
      return make(gone, gone.length ? null : 'no_target');
    }
    case 'jail':
      return aim((o) => o.role !== modeOf(s).leader && !hasGear(s, o, 'jail'));
    default:
      return free();
  }
}

/** An ability the player can start in their own turn. */
export interface Power {
  ability: PowerId;
  /** Hand cards it costs. */
  cards: number;
  /** Hand cards that may pay for it. */
  from: number[];
  targets: number[] | null;
  /** Nuggets it costs. */
  price: number;
  /** Load tokens it costs. */
  tokens: number;
  /** Set when the player also chooses a card of the target. */
  loot: 'take' | 'remove' | null;
  blocked: BlockReason | null;
}

const PER_TURN: Partial<Record<PowerId, number>> = {
  clubs_shoot: 1,
  shot_hits_all: 1,
  shoot_for_cards: 2,
  two_for_shot: 1,
  gear_for_cards: 2,
  blood_brothers: 1,
  dorothy_rage: 1,
  lady_rose: 1,
  two_faces: 1,
  swap_hand: 1,
  buy_card: 2,
  gold_pan: 2,
  card_for_tokens: 1,
  take_token: 1,
  pay_shot: 1,
  four_tokens: 2,
};
export const PREACH_PRICE = 2;
/** What some abilities cost, in nuggets. */
const PRICE: Partial<Record<PowerId, number>> = {
  buy_shot: 2,
  buy_top: 2,
  buy_card: 1,
  gold_pan: 1,
};
export const PATCH_PRICE = 2;

export function powersFor(s: GameState, p: PlayerState): Power[] {
  const powers: Power[] = [];
  const add = (
    power: Omit<Power, 'blocked' | 'loot' | 'price' | 'tokens'> & Partial<Pick<Power, 'loot'>>,
    blocked: BlockReason | null,
  ) => {
    const { ability, cards, from, targets } = power;
    const event = eventPowers.find((e) => e === ability);
    const price = PRICE[ability] ?? 0;
    const tokens = ability === 'pay_shot' ? 2 : 0;
    const allowed = event
      ? isOn(s, event)
      : ability === 'gold_pan'
        ? owns(p, 'gold_pan')
        : ability === 'lemat'
          ? wears(s, p, 'lemat')
          : abilitiesOf(s, p).some((a) => a === ability);
    if (!allowed) return;
    const usedUp = (s.used[ability] ?? 0) >= (PER_TURN[ability] ?? Infinity);
    powers.push({
      loot: null,
      price,
      tokens,
      ...power,
      blocked: usedUp
        ? 'used_up'
        : (blocked ??
          (tokensOf(s, p) < tokens
            ? 'no_tokens'
            : p.nuggets < price
              ? 'no_nuggets'
              : from.length < cards
                ? 'no_cost'
                : targets?.length === 0
                  ? 'no_target'
                  : null)),
    });
  };
  const others = living(s).filter((o) => o.seat !== p.seat);
  const near = others
    .filter((o) => !o.ghost && distance(s, p.seat, o.seat) <= reachOf(s, p))
    .map((o) => o.seat);
  const muted = isOn(s, 'sermon') ? 'event' : null;
  if (s.phase === 'draw') {
    add({ ability: 'two_faces', cards: 0, from: [], targets: null }, null);
    const right = seatsAfter(s, p.seat).at(-1);
    add(
      {
        ability: 'lady_rose',
        cards: 0,
        from: [],
        targets: right !== undefined && playerAt(s, right).skips === 'no' ? [right] : [],
      },
      null,
    );
    add(
      {
        ability: 'shoot_for_cards',
        cards: 0,
        from: [],
        targets: near.filter((seat) => !s.marked.includes(seat)),
      },
      isOn(s, 'peyote') || drawsPerTurn(s, p) === 0 ? 'event' : null,
    );
    // Two events offer something before the player draws.
    add(
      {
        ability: 'blood_brothers',
        cards: 0,
        from: [],
        targets: others.filter((o) => o.hp < o.maxHp && !o.ghost).map((o) => o.seat),
      },
      p.hp <= 1 ? 'last_health' : null,
    );
    add(
      { ability: 'hard_liquor', cards: 0, from: [], targets: null },
      p.hp >= p.maxHp || p.ghost ? 'full_health' : null,
    );
    return powers;
  }
  const shots = p.hand.filter((id) => cardOf(s, id).effect === 'shot');
  add(
    {
      ability: 'ricochet',
      cards: 1,
      from: shots,
      targets: others.filter((o) => o.gear.length > 0).map((o) => o.seat),
      loot: 'remove',
    },
    null,
  );
  add(
    {
      ability: 'sniper',
      cards: 2,
      from: shots,
      targets: near,
    },
    mayShootAgain(s, p) ? null : 'shot_limit',
  );
  add(
    { ability: 'bleed_to_draw', cards: 0, from: [], targets: null },
    p.hp <= 1 ? 'last_health' : null,
  );
  add({ ability: 'two_for_shot', cards: 2, from: p.hand, targets: near }, null);
  const limit = mayShootAgain(s, p) ? null : 'shot_limit';
  const free = { cards: 0, from: [] };
  add({ ability: 'buy_shot', ...free, targets: near }, muted);
  add(
    { ability: 'buy_top', ...free, targets: null },
    s.bargain !== null || s.market.length <= ON_OFFER ? 'used_up' : null,
  );
  add({ ability: 'pay_shot', ...free, targets: near }, muted);
  add({ ability: 'card_for_tokens', cards: 1, from: p.hand, targets: null }, null);
  add(
    {
      ability: 'take_token',
      ...free,
      targets: others.filter((o) => tokensOf(s, o) > 0).map((o) => o.seat),
    },
    null,
  );
  add(
    { ability: 'four_tokens', ...free, targets: null },
    p.tokens === 0
      ? 'no_tokens'
      : payers(s, p).some((id) => (s.loads[id] ?? 0) < MAX_LOAD)
        ? null
        : 'no_target',
  );
  add({ ability: 'buy_card', ...free, targets: null }, null);
  add({ ability: 'gold_pan', ...free, targets: null }, null);
  add({ ability: 'showdown', cards: 1, from: p.hand, targets: near }, muted ?? limit);
  add(
    {
      ability: 'dorothy_rage',
      cards: 0,
      from: [],
      targets: others.filter((o) => o.hand.length > 0).map((o) => o.seat),
    },
    null,
  );
  add(
    {
      ability: 'swap_hand',
      cards: 1,
      from: p.hand,
      targets: others.filter((o) => o.hand.length > 0).map((o) => o.seat),
    },
    null,
  );
  if (s.echo !== null && has(s, p, 'repeat_card')) {
    const { targets, blocked, loot } = moveFor(s, p, s.echo);
    add({ ability: 'repeat_card', cards: 1, from: shots, targets, loot }, blocked);
  }
  add({ ability: 'lemat', cards: 1, from: p.hand, targets: near }, muted ?? limit);
  add(
    {
      ability: 'clubs_shoot',
      cards: 1,
      from: p.hand.filter((id) => suitOf(s, id) === 'C'),
      targets: near,
    },
    muted,
  );
  add(
    { ability: 'shot_hits_all', cards: 1, from: shots, targets: null },
    muted ?? (others.length > 0 ? null : 'no_target'),
  );
  const gear = p.hand.filter((id) => {
    const { effect } = cardOf(s, id);
    return isBlue(effect);
  });
  add({ ability: 'gear_for_cards', cards: 1, from: gear, targets: null }, null);
  return powers;
}

/** Cards this player may use to answer what the game is waiting for, from the hand or laid down. */
export function answersFor(s: GameState, p: PlayerState): number[] {
  const w = s.pending;
  if (w?.target !== p.seat) return [];
  const slips = isBrownTrick(s)
    ? p.hand.filter((id) => {
        const { effect } = cardOf(s, id);
        return effect === 'escape' || (effect === 'dodge' && has(s, p, 'dodge_tricks'));
      })
    : [];
  if (w.kind === 'toss' || (w.kind === 'attack' && w.attack === 'trick')) return slips;
  if (w.kind !== 'attack' && w.kind !== 'duel' && w.kind !== 'dying' && w.kind !== 'roulette')
    return [];
  // A healing card can take back the hit that would put a player out.
  const lastHit =
    p.hp <= 1 &&
    (w.kind !== 'attack' || (w.damage ?? 1) === 1) &&
    canHealInPlay(s) &&
    w.kind !== 'roulette' &&
    (w.kind !== 'attack' || w.gear === undefined);
  const as =
    w.kind === 'dying'
      ? null
      : w.kind === 'duel' || (w.kind === 'attack' && w.attack === 'mass_shot_discard')
        ? 'shot'
        : 'dodge';
  // One event takes away shots during the player's own turn, even in a duel.
  const bare = w.kind === 'attack' && w.bare === true;
  const muted =
    (as === 'shot' && isOn(s, 'sermon') && p.seat === s.turn) ||
    (w.kind === 'attack' && w.sure === true);
  const hand = p.hand.filter((id) => {
    const { effect } = cardOf(s, id);
    return (
      slips.includes(id) ||
      (as !== null &&
        !muted &&
        (bare && as === 'dodge'
          ? stopsShot(effect) && !isGear(effect)
          : countsAs(s, p, effect, as))) ||
      (lastHit && effect === 'heal')
    );
  });
  const worn = p.gear.filter(
    (id) =>
      as === 'dodge' &&
      !muted &&
      !bare &&
      stopsShot(cardOf(s, id).effect) &&
      !p.fresh.includes(id) &&
      tokensOf(s, p) >= chargeCost(cardOf(s, id).effect),
  );
  return isSilenced(s, p) ? hand : [...hand, ...worn];
}

/** Hand cards that keep whoever is in danger from losing 1 health. Anybody may use them. */
export function savesFor(s: GameState, p: PlayerState): number[] {
  const w = s.pending;
  const danger =
    (w?.kind === 'attack' && w.attack !== 'trick' && w.gear === undefined) ||
    w?.kind === 'duel' ||
    w?.kind === 'dying';
  if (!danger || !p.alive) return [];
  return p.hand.filter((id) => cardOf(s, id).effect === 'saved');
}

/** Whether answering with this card takes back the hit instead of stopping it. */
export function healsHit(s: GameState, p: PlayerState, id: number): boolean {
  if (cardOf(s, id).effect !== 'heal') return false;
  // One character can stop a shot with any card. A healing card then does the better thing.
  const stops =
    (s.pending?.kind === 'roulette' ||
      (s.pending?.kind === 'attack' && s.pending.attack !== 'mass_shot_discard')) &&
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
    !p.ghost &&
    has(s, p, 'discard_two_to_heal') &&
    p.hand.length >= 2 &&
    p.hp < p.maxHp &&
    s.result === null &&
    s.pending?.kind !== 'keep' &&
    s.pending?.kind !== 'toss'
  );
}

export const canPatch = (s: GameState, p: PlayerState): boolean =>
  p.alive &&
  !p.ghost &&
  owns(p, 'rucksack') &&
  p.nuggets >= PATCH_PRICE &&
  p.hp < p.maxHp &&
  s.result === null;

/** Nuggets that nobody has. */
export const nuggetsLeft = (s: GameState): number =>
  NUGGETS - s.players.reduce((sum, p) => sum + p.nuggets, 0);

/** One way to use goods. Some can stand for several cards. */
export interface Way {
  as: CardEffect | null;
  targets: number[] | null;
  loot: 'take' | 'remove' | null;
}
export interface Offer {
  slot: number;
  goods: GoodsEffect;
  price: number;
  ways: Way[];
  blocked: BlockReason | null;
}

/** What the player whose turn it is can buy, and what for. */
export function offersFor(s: GameState, p: PlayerState): Offer[] {
  const others = living(s).filter((o) => o !== p);
  const seats = (list: PlayerState[]) => list.map((o) => o.seat);
  const holds = (o: PlayerState) => o.hand.length + o.gear.length > 0;
  const near = (range: number) => (o: PlayerState) => distance(s, p.seat, o.seat) <= range;
  const real = others.filter((o) => !o.ghost);
  const way = (targets: PlayerState[] | null, as: Way['as'] = null, loot: Way['loot'] = null) => ({
    as,
    targets: targets && seats(targets),
    loot,
  });
  const hurt = (o: PlayerState) => o.hp < o.maxHp && !o.ghost;
  const waysOf = (effect: GoodsEffect): Way[] => {
    switch (effect) {
      case 'shot_glass':
        return [way(living(s).filter(hurt))];
      case 'bottle':
        return [
          ...(hurt(p) ? [way(null, 'heal')] : []),
          ...(isOn(s, 'sermon') ? [] : [way(real.filter(near(reachOf(s, p))), 'shot')]),
          way(others.filter(near(1)).filter(holds), 'steal_near', 'take'),
        ];
      case 'pardner':
        return [
          way(null, 'shared_draft'),
          way(real, 'duel'),
          way(others.filter(holds), 'force_discard', 'remove'),
        ];
      case 'wanted':
        return [way(living(s).filter((o) => !owns(o, 'wanted') && !o.ghost))];
      default:
        return [way(null)];
    }
  };
  const list = s.market.slice(0, ON_OFFER).map((effect, slot) => ({ effect, slot, free: false }));
  if (s.bargain) list.push({ effect: s.bargain, slot: ON_OFFER, free: true });
  return list.map(({ effect, slot, free }) => {
    const { cost, stays } = goods[effect];
    const less = has(s, p, 'cheaper_goods') && !s.used.cheaper_goods ? 1 : 0;
    const price = free ? 0 : cost - less;
    const ways = waysOf(effect).filter((w) => w.targets?.length !== 0);
    return {
      slot,
      goods: effect,
      price,
      ways,
      blocked:
        p.nuggets < price
          ? 'no_nuggets'
          : p.ghost
            ? 'event'
            : stays && effect !== 'wanted' && owns(p, effect)
              ? 'duplicate'
              : effect === 'rhum' && !hurt(p)
                ? 'full_health'
                : ways.length === 0
                  ? 'no_target'
                  : null,
    };
  });
}

/** Some legal way to play a hand card or use gear, or `null`. For computer players and lost turns. */
export function anyPlay(s: GameState, p: PlayerState, id: number): GameAction | null {
  const move = moveFor(s, p, id);
  if (move.blocked) return null;
  const seat = move.targets?.[0];
  const target = seat === undefined ? null : playerAt(s, seat);
  const cost = move.cost > 0 ? move.from[0] : undefined;
  return {
    type: 'play',
    card: id,
    ...(target && { target: target.seat }),
    ...(target && move.loot && { pick: target.gear[0] ?? ('hand' as const) }),
    ...(cost !== undefined && { cost }),
  };
}

/** The drawn card that still has to be played before the turn may end. */
export const orderedCard = (s: GameState, p: PlayerState): number | null =>
  s.mustPlay !== null && p.hand.includes(s.mustPlay) && !moveFor(s, p, s.mustPlay).blocked
    ? s.mustPlay
    : null;
