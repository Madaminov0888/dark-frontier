import type { Card, CharacterEffect, Role } from '../content/effects';
import type { ModeId } from '../modes/mode';
import type { PackId } from '../content/packs';

export type Phase = 'draw' | 'play' | 'discard';
export type AttackKind = 'shot' | 'mass_shot' | 'mass_shot_discard';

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
}

/** What a turn goes through before its player draws, in this order. */
export const TURN_STEPS = ['borrow', 'night', 'dynamite', 'jail'] as const;
export type TurnStep = (typeof TURN_STEPS)[number];

/** Something the game waits for before the turn goes on. `id` changes with every new wait. */
export type Pending =
  | {
      kind: 'attack';
      id: number;
      attack: AttackKind;
      source: number;
      target: number;
      needed: number;
      queue: number[];
      /** The card that attacks, or `null` for an ability. */
      card: number | null;
    }
  | { kind: 'duel'; id: number; source: number; target: number; other: number }
  | { kind: 'draft'; id: number; target: number; cards: number[]; queue: number[] }
  /** The target chooses whose ability to borrow. */
  | { kind: 'choose'; id: number; target: number; seats: number[] }
  /** The target chooses what `victim` discards. */
  | { kind: 'strip'; id: number; target: number; victim: number; queue: number[]; card: number }
  | { kind: 'keep'; id: number; target: number; cards: number[] }
  | { kind: 'dying'; id: number; target: number; lost: number; next: TurnStep | null }
  /** A player who is out may help or hurt one living player before `next` takes their turn. */
  | { kind: 'haunt'; id: number; target: number; queue: number[]; next: number }
  /** The target turns over the top card of the deck to see what their gear does. */
  | { kind: 'check'; id: number; target: number; test: 'dynamite' | 'jail' }
  | {
      kind: 'check';
      id: number;
      target: number;
      test: 'barrel';
      attack: AttackKind;
      source: number;
      needed: number;
      queue: number[];
      card: number | null;
      /** Barrel checks still open against this attack, with this one. */
      tries: number;
    };

export const sides = [
  'law',
  'outlaws',
  'renegade',
  'red',
  'blue',
  'loner',
  'legend',
  'posse',
] as const;
export type Side = (typeof sides)[number];
export interface GameResult {
  side: Side;
  winners: number[];
}

export interface GameState {
  contentId: string;
  contentVersion: string;
  mode: ModeId;
  packs: PackId[];
  /** Every card in the match. A card's ID is its index. */
  cards: Card[];
  players: PlayerState[];
  deck: number[];
  discard: number[];
  turn: number;
  /** Who took the first turn. A new round starts each time the turn passes this seat. */
  first: number;
  round: number;
  phase: Phase;
  shotsThisTurn: number;
  /** How often each ability with a limit was used this turn. */
  used: Partial<Record<CharacterEffect, number>>;
  pending: Pending | null;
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
  const n = s.players.length;
  return Array.from({ length: n - 1 }, (_, i) => (seat + i + 1) % n).filter(
    (other) => playerAt(s, other).alive,
  );
}
