import type { Card, CharacterEffect, Role } from '../content/effects';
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
  alive: boolean;
  /** Times this player openly acted against the sheriff. Everyone could count this at the table. */
  sheriffAttacks: number;
  shotsFired: number;
}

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
    }
  | { kind: 'duel'; id: number; source: number; target: number; other: number }
  | { kind: 'draft'; id: number; target: number; cards: number[]; queue: number[] }
  | { kind: 'keep'; id: number; target: number; cards: number[] }
  | { kind: 'dying'; id: number; target: number; lost: number }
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
      /** Barrel checks still open against this attack, with this one. */
      tries: number;
    };

export type Side = 'law' | 'outlaws' | 'renegade';
export interface GameResult {
  side: Side;
  winners: number[];
}

export interface GameState {
  contentId: string;
  contentVersion: string;
  packs: PackId[];
  /** Every card in the match. A card's ID is its index. */
  cards: Card[];
  players: PlayerState[];
  deck: number[];
  discard: number[];
  turn: number;
  round: number;
  phase: Phase;
  shotsThisTurn: number;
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
