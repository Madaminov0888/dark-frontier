import type { Role } from '../content/effects';
import type { GameState, PlayerState, Random, Side } from '../game/state';

export const modeIds = [
  'classic',
  'blood_feud',
  'last_standing',
  'most_wanted',
  'restless_dead',
] as const;
export type ModeId = (typeof modeIds)[number];

/** What a player leaving the match pays out, or costs. */
export interface Payout {
  /** Cards drawn from the deck. */
  draws: { seat: number; count: number }[];
  /** This player loses every card. */
  penalty: number | null;
}
export const NOTHING: Payout = { draws: [], penalty: null };

/**
 * What a way to play decides: who is on which side, what they start with and when it ends. It holds
 * no state and changes none, so it works with any cards and characters. The engine asks it at a few
 * fixed moments.
 */
export interface Mode {
  readonly id: ModeId;
  /** Table sizes it can be played with. A content pack may allow fewer. */
  readonly players: readonly number[];
  /** Goes first and can't be put in jail. Without one, the first player is drawn by lot. */
  readonly leader: Role | null;
  /** Players who are out come back between turns as ghosts. */
  readonly ghosts: boolean;
  /** After this round the night costs health, or `null` when the sun stays up. */
  readonly lastDaylight: number | null;
  /** Roles in the order people sit. */
  deal(count: number, random: Random): Role[];
  extraHealth(role: Role, count: number): number;
  /** Whether everybody knows every role from the start. */
  openRoles(count: number): boolean;
  /** Cards on top of the two that everybody draws in a turn. */
  extraDraw(role: Role, count: number): number;
  /** The most cards a player starts with and keeps, however healthy they are. */
  handCap(role: Role): number;
  freeShots(role: Role): boolean;
  payout(s: GameState, fallen: PlayerState, killer: PlayerState | null): Payout;
  /** Goes first when nobody holds the leader's role. */
  starter?(players: readonly PlayerState[]): PlayerState | undefined;
  /** Asked each time somebody is out. */
  winner(s: GameState, fallen: PlayerState, killer: PlayerState | null): Side | null;
}

export const SIDES: Record<Side, readonly Role[]> = {
  law: ['sheriff', 'deputy'],
  outlaws: ['outlaw'],
  renegade: ['renegade'],
  red: ['red'],
  blue: ['blue'],
  loner: ['loner'],
  legend: ['legend'],
  posse: ['posse'],
  last: [],
};
