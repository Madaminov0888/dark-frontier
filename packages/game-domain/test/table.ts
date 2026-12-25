import type { Card, CardEffect, CharacterEffect, Role, Suit } from '../src/content/effects';
import { RuleError, type GameAction } from '../src/game/actions';
import { applyAction, type Step } from '../src/game/engine';
import type { GameState, PlayerState } from '../src/game/state';

/** Helpers that set up a table by hand and play on it. */

export const first = () => 0;

export interface Seat {
  role?: Role;
  character?: CharacterEffect;
  hp?: number;
  hand?: Spec[];
  gear?: Spec[];
  alive?: boolean;
}
export type Spec = CardEffect | [CardEffect, Suit, number];

/** Builds a table by hand. The first card of `deck` is drawn first. Seat 0 is the sheriff. */
export function table(seats: Seat[], deck: Spec[] = [], extra: Partial<GameState> = {}): GameState {
  const cards: Card[] = [];
  const add = (spec: Spec): number => {
    const [effect, suit, rank] = typeof spec === 'string' ? [spec, 'C' as const, 5] : spec;
    cards.push({ id: cards.length, effect, suit, rank });
    return cards.length - 1;
  };
  const defaults: Role[] = ['sheriff', 'outlaw', 'renegade', 'outlaw', 'deputy'];
  const players = seats.map((p, seat): PlayerState => {
    const role = p.role ?? defaults[seat] ?? 'outlaw';
    return {
      seat,
      role,
      // An ability that stays silent unless its owner is shot by a real shot card.
      character: p.character ?? 'unlimited_shots',
      hp: p.alive === false ? 0 : (p.hp ?? 4),
      maxHp: 4,
      hand: (p.hand ?? []).map(add),
      gear: (p.gear ?? []).map(add),
      fresh: [],
      borrowed: [],
      owed: 0,
      alive: p.alive ?? true,
      sheriffAttacks: 0,
      shotsFired: 0,
      drewBlood: false,
      haunted: false,
      ghost: false,
      bound: false,
      skips: 'no',
      nuggets: 0,
      goods: [],
      tokens: 0,
      struck: false,
    };
  });
  return {
    contentId: 'test',
    contentVersion: '1.0.0',
    mode: 'classic',
    packs: [],
    players,
    order: players.map((p) => p.seat),
    deck: [...deck, ...Array.from({ length: 12 }, () => 'draw_two' as const)].map(add).reverse(),
    cards,
    discard: [],
    turn: 0,
    first: 0,
    round: 1,
    phase: 'play',
    shotsThisTurn: 0,
    played: 0,
    echo: null,
    used: {},
    events: [],
    event: null,
    shows: [],
    show: null,
    market: [],
    bargain: null,
    train: null,
    loads: {},
    extraShots: 0,
    tower: false,
    eventRound: 0,
    fallen: [],
    returned: false,
    encore: false,
    mustPlay: null,
    pending: null,
    later: [],
    marked: [],
    nextPendingId: 1,
    result: null,
    ...extra,
  };
}

export const find = (
  s: GameState,
  seat: number,
  effect: CardEffect,
  zone: 'hand' | 'gear' = 'hand',
) => {
  const id = s.players[seat]?.[zone].find((c) => s.cards[c]?.effect === effect);
  if (id === undefined) throw new Error(`Seat ${String(seat)} has no ${effect}`);
  return id;
};
export const act = (s: GameState, seat: number, action: GameAction) =>
  applyAction(s, seat, action, first);
export const play = (
  s: GameState,
  seat: number,
  effect: CardEffect,
  target?: number,
  pick?: 'hand' | number,
) =>
  act(s, seat, {
    type: 'play',
    card: find(s, seat, effect),
    ...(target !== undefined && { target }),
    ...(pick !== undefined && { pick }),
  });
export const pid = (s: GameState) => s.pending?.id ?? -1;
export const answer = (s: GameState, seat: number, effect: CardEffect) =>
  act(s, seat, { type: 'answer', pending: pid(s), card: find(s, seat, effect) });
export const pass = (s: GameState, seat: number) => act(s, seat, { type: 'pass', pending: pid(s) });
export const check = (s: GameState, seat: number) =>
  act(s, seat, { type: 'check', pending: pid(s) });
export const hp = (s: GameState) => s.players.map((p) => p.hp);
export const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof RuleError) return error.code;
    throw error;
  }
  return 'allowed';
};
export const types = (step: Step) => step.events.map((e) => e.type);
