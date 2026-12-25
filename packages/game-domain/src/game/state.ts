import type { Card, CharacterEffect, Role } from '../content/effects';
import type { GoodsEffect } from '../content/goods';
import type { Engine, Station } from '../content/train';
import type { EventEffect } from '../content/events';
import type { ModeId } from '../modes/mode';
import type { PowerId } from './actions';
import type { PackId } from '../content/packs';

export type Phase = 'draw' | 'play' | 'discard';
export type AttackKind =
  | 'shot'
  | 'mass_shot'
  | 'mass_shot_discard'
  /** A shot at a gear card instead of its owner. */
  | 'ricochet'
  /** Shots from nowhere, one for each hand card. */
  | 'barrage'
  /** A card that takes or removes a card. */
  | 'trick'
  /** Bullets from the train. Nobody fired them, so each player is their own source. */
  | 'train';

/** What an attack is like, besides whom it hits. */
export interface Force {
  /** Health it costs, if not 1. */
  damage?: number;
  /** Nothing stops it. */
  sure?: boolean;
  /** A real shot card, or a card played as one. */
  bang?: boolean;
  /** Gear and characters do not help against it, only cards from the hand. */
  bare?: boolean;
  /** Its player pays to get the card back if it is stopped. */
  back?: boolean;
  /** The card a trick is after. */
  pick?: number | 'hand';
}

/** Why players throw cards away one after the other. */
export type TossReason =
  | 'bandidos'
  | 'poker'
  | 'tornado'
  | 'shotgun'
  | 'sip_along'
  /** The card goes to `source`. */
  | 'tribute'
  /** The card is worth a nugget. */
  | 'card_for_nugget'
  /** Pay tokens for a card. Nothing is thrown away. */
  | 'tokens_for_card'
  /** The card goes to `source`. */
  | 'mail_car'
  | 'circus_wagon'
  /** Give up the gear card in `cards`, or be shot at. */
  | 'train_robbery'
  /** Whether the locomotive does its work twice or not at all. */
  | 'full_steam';
export interface Toss {
  why: TossReason;
  source: number;
  queue: number[];
  card: number | null;
  /** What was thrown in so far, if somebody may take from it. */
  cards: number[];
}

/** What still has to happen once nobody has to answer anything. */
export type Task =
  | {
      do: 'shoot';
      source: number;
      target: number;
      card: number | null;
      bang?: boolean;
      damage?: number;
      /** Somebody else sent it on, so it says nothing about the shooter's side. */
      passed?: boolean;
    }
  | ({ do: 'toss' } & Toss)
  | { do: 'draw'; seat: number }
  /** One character may swap hand cards. */
  | { do: 'swap'; seat: number }
  /** One character may shoot at `victim`, who just played a dodge. */
  | { do: 'strike'; seat: number; victim: number }
  /** What the locomotive does at the end of the line. */
  | { do: 'engine'; engine: Engine }
  /** The start of a turn goes on. */
  | { do: 'open'; seat: number; from: TurnStep }
  /** Ends the turn of this seat, if it is still theirs. */
  | { do: 'end'; seat: number };

export interface PlayerState {
  seat: number;
  role: Role;
  character: CharacterEffect;
  hp: number;
  maxHp: number;
  hand: number[];
  gear: number[];
  /** Gear laid down this turn that cannot be used before the next turn starts. */
  fresh: number[];
  /** Abilities taken over from other characters. */
  borrowed: CharacterEffect[];
  /** Cards still to draw for reacting on somebody else's turn, once the reaction is over. */
  owed: number;
  alive: boolean;
  /** Times this player openly acted against the sheriff. Everyone could count this at the table. */
  sheriffAttacks: number;
  shotsFired: number;
  /** Cost another player health since the start of their own last turn. */
  drewBlood: boolean;
  /** A ghost has already come to them since their last turn. */
  haunted: boolean;
  /** Out of the game, but back for this one turn. Cannot lose or gain health. */
  ghost: boolean;
  /** A ghost for as long as a card in front of them says so. */
  bound: boolean;
  /** Has to sit out their next turn, or has done so since their last one. */
  skips: 'no' | 'next' | 'done';
  nuggets: number;
  /** What they bought and keep. */
  goods: GoodsEffect[];
  /** Load tokens on the character. */
  tokens: number;
  /** Shot at somebody who dodged since the start of their own last turn. */
  struck: boolean;
}

/** What a turn goes through before its player draws, in this order. */
export const TURN_STEPS = [
  'reveal',
  'train',
  'event',
  'borrow',
  'night',
  'dynamite',
  'bomb',
  'jail',
  'rattlesnake',
  'misfire',
  'dining_car',
  'map',
  'tribute',
] as const;
export type TurnStep = (typeof TURN_STEPS)[number];

/** Something the game waits for before the turn goes on. `id` changes with every new wait. */
export type Pending =
  | (Force & {
      kind: 'attack';
      id: number;
      attack: AttackKind;
      source: number;
      target: number;
      needed: number;
      queue: number[];
      /** The card that attacks, or `null` for an ability. */
      card: number | null;
      /** The gear card that is shot at, if it is not the player. */
      gear?: number;
    })
  /** Everybody in turn throws away a dodge. The first who does not loses 2 health. */
  | { kind: 'roulette'; id: number; target: number }
  /** The target may swap hand cards for new ones. */
  | { kind: 'swap'; id: number; target: number }
  | {
      kind: 'duel';
      id: number;
      source: number;
      target: number;
      other: number;
      card: number | null;
      /** Nobody has answered the challenge yet. */
      opening: boolean;
    }
  /** The target may shoot at `victim`, who just played a dodge. */
  | { kind: 'strike'; id: number; target: number; victim: number }
  /** The target throws away hand cards, or takes what comes instead. */
  | ({ kind: 'toss'; id: number; target: number; count: number } & Toss)
  | { kind: 'draft'; id: number; target: number; cards: number[]; queue: number[] }
  /** The target chooses whose ability to borrow, or whom the second shot of a card hits. */
  | { kind: 'choose'; id: number; target: number; seats: number[]; why: 'borrow' | 'fanning' }
  /** The target chooses whom the card hits that `victim` has to play. */
  | {
      kind: 'choose';
      id: number;
      target: number;
      seats: number[];
      why: 'dorothy_rage';
      victim: number;
      card: number;
    }
  /** The target chooses who is shot at instead of them. */
  | {
      kind: 'choose';
      id: number;
      target: number;
      seats: number[];
      why: 'pass_shot' | 'ricochet_shot';
      shot: Extract<Task, { do: 'shoot' }>;
    }
  /** The target chooses what `victim` discards. */
  | {
      kind: 'strip';
      id: number;
      target: number;
      victim: number;
      queue: number[];
      card: number | null;
    }
  /** The target puts one card back. With `why` they may discard one instead, and both are the next. */
  | { kind: 'keep'; id: number; target: number; cards: number[]; why?: 'map' }
  | {
      kind: 'dying';
      id: number;
      target: number;
      lost: number;
      next: TurnStep | null;
      source: number | null;
    }
  /** A player who is out may help or hurt one living player before `next` takes their turn. */
  | { kind: 'haunt'; id: number; target: number; queue: number[]; next: number }
  /** The target turns over the top card of the deck to see what their gear does. */
  | {
      kind: 'check';
      id: number;
      target: number;
      test:
        | 'dynamite'
        | 'jail'
        | 'rattlesnake'
        | 'vendetta'
        | 'red_again'
        | 'bomb'
        | 'dining_car'
        | 'misfire';
    }
  | (Force & {
      kind: 'check';
      id: number;
      target: number;
      test: 'barrel';
      attack: AttackKind;
      source: number;
      needed: number;
      queue: number[];
      card: number | null;
      gear?: number;
      /** Barrel checks still open against this attack, with this one. */
      tries: number;
    });

export const sides = [
  'law',
  'outlaws',
  'renegade',
  'red',
  'blue',
  'loner',
  'legend',
  'posse',
  // Whoever is left, whatever their role.
  'last',
] as const;
export type Side = (typeof sides)[number];
export interface GameResult {
  side: Side;
  winners: number[];
}

export interface TrainState {
  /** The line, from the first station to the last. */
  stations: Station[];
  /** The locomotive stands at this station. Each railcar is one station further behind. */
  at: number;
  engine: Engine;
  /** Railcars behind the locomotive, the nearest first, and those still to come. */
  cars: number[];
  yard: number[];
  /** The last round in which the train moved by itself. */
  round: number;
  /** The player moved it this turn. */
  moved: boolean;
  /** They have to take a railcar now. */
  owes: boolean;
  /** Railcars taken this turn. */
  taken: number;
  /** The next one costs nothing and does not count. */
  free: boolean;
}

export interface GameState {
  contentId: string;
  contentVersion: string;
  mode: ModeId;
  packs: PackId[];
  /** Every card in the match. A card's ID is its index. */
  cards: Card[];
  players: PlayerState[];
  /** Seats in the order people sit, to the left. An event can change it. */
  order: number[];
  deck: number[];
  discard: number[];
  turn: number;
  /** Who took the first turn. A new round starts each time the turn passes this seat. */
  first: number;
  round: number;
  phase: Phase;
  shotsThisTurn: number;
  /** Cards played this turn. */
  played: number;
  /** The last brown card played this turn, until somebody repeats it. */
  echo: number | null;
  /** How often each ability with a limit was used this turn. */
  used: Partial<Record<PowerId, number>>;
  /** Event cards still to come, the next one first, and the one that counts now. */
  events: EventEffect[];
  event: EventEffect | null;
  /** The same for the events that a card turns over. */
  shows: EventEffect[];
  show: EventEffect | null;
  /** Load tokens on gear, by card. */
  loads: Record<number, number>;
  /** BANG! cards allowed on top of the usual one this turn. */
  extraShots: number;
  /** The next card sees everybody at distance 1. */
  tower: boolean;
  /** The train, in the expansion that has one. */
  train: TrainState | null;
  /** Goods for sale, the ones on offer first. Empty without that expansion. */
  market: GoodsEffect[];
  /** Goods that one character found and may use for free this turn. */
  bargain: GoodsEffect | null;
  /** The round in which the last event card was turned over. */
  eventRound: number;
  /** Seats of the players who went out, in that order. */
  fallen: number[];
  /** The first player who went out has already come back. */
  returned: boolean;
  /** This turn is an extra one. */
  encore: boolean;
  /** A drawn card that has to be played this turn if it can be. */
  mustPlay: number | null;
  pending: Pending | null;
  /** What comes after it. */
  later: Task[];
  /** Seats that were shot at instead of drawing cards this turn. */
  marked: number[];
  nextPendingId: number;
  result: GameResult | null;
}

/** Returns a number from 0 up to 1. The server passes a cryptographic one, tests a seeded one. */
export type Random = () => number;

export function must<T>(value: T | undefined | null, what = 'value'): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}`);
  return value;
}
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [must(out[j]), must(out[i])];
  }
  return out;
}
export const cardOf = (s: GameState, id: number): Card => must(s.cards[id], 'card');
export const playerAt = (s: GameState, seat: number): PlayerState => must(s.players[seat], 'seat');
export const living = (s: GameState): PlayerState[] => s.players.filter((p) => p.alive);
/** Living seats after `seat`, in turn order. */
export function seatsAfter(s: GameState, seat: number): number[] {
  const at = s.order.indexOf(seat);
  return [...s.order.slice(at + 1), ...s.order.slice(0, at)].filter(
    (other) => playerAt(s, other).alive,
  );
}
