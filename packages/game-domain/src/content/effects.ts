import { z } from 'zod';
import type { ModeId } from '../modes/mode';
import type { PackId } from './packs';

/** What each role, character and card does. Names and text belong to a content pack. */
export const roleSchema = z.enum([
  'sheriff',
  'deputy',
  'outlaw',
  'renegade',
  // Our own modes.
  'red',
  'blue',
  'loner',
  'legend',
  'posse',
]);
export type Role = z.infer<typeof roleSchema>;

export const characterEffectSchema = z.enum([
  'draw_on_damage',
  'reveal_second_draw',
  'swap_shot_and_dodge',
  'steal_from_attacker',
  'draw_from_player',
  'built_in_barrel',
  'choose_two_of_three',
  'double_fate',
  'built_in_mustang',
  'draw_from_discard',
  'built_in_scope',
  'discard_two_to_heal',
  'double_dodge_needed',
  'draw_when_empty',
  'inherit_cards',
  'unlimited_shots',
]);
export type CharacterEffect = z.infer<typeof characterEffectSchema>;

export const cardEffectSchema = z.enum([
  'shot',
  'dodge',
  'heal',
  'steal_near',
  'force_discard',
  'duel',
  'draw_two',
  'draw_three',
  'shared_draft',
  'mass_shot_discard',
  'mass_shot',
  'mass_heal',
  'barrel',
  'mustang',
  'scope',
  'jail',
  'dynamite',
  'weapon_rapid',
  'weapon_2',
  'weapon_3',
  'weapon_4',
  'weapon_5',
]);
export type CardEffect = z.infer<typeof cardEffectSchema>;

export const suitSchema = z.enum(['S', 'H', 'D', 'C']);
export type Suit = z.infer<typeof suitSchema>;
/** 2 to 14, where 11 to 14 are jack, queen, king and ace. */
export const rankSchema = z.int().min(2).max(14);

export const cardSchema = z.strictObject({
  id: z.int().nonnegative(),
  effect: cardEffectSchema,
  suit: suitSchema,
  rank: rankSchema,
});
export type Card = z.infer<typeof cardSchema>;

/** The part of a content pack the rules need. */
export interface GameRules {
  readonly contentId: string;
  readonly contentVersion: string;
  readonly mode: ModeId;
  /** The expansions mixed in, in a fixed order. */
  readonly packs: readonly PackId[];
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly characters: readonly { effect: CharacterEffect; health: number }[];
  readonly deck: readonly Omit<Card, 'id'>[];
}

const WEAPON_RANGE: Partial<Record<CardEffect, number>> = {
  weapon_rapid: 1,
  weapon_2: 2,
  weapon_3: 3,
  weapon_4: 4,
  weapon_5: 5,
};
export const weaponRange = (effect: CardEffect): number | undefined => WEAPON_RANGE[effect];

const GEAR: ReadonlySet<CardEffect> = new Set([
  'barrel',
  'mustang',
  'scope',
  'jail',
  'dynamite',
  'weapon_rapid',
  'weapon_2',
  'weapon_3',
  'weapon_4',
  'weapon_5',
]);
/** A match for exactly this many people is a duel, whatever mode or expansions it uses. */
export const DUEL_PLAYERS = 2;

/** Cards and characters that would do nothing with 2 players, or work for only one of them. */
const NOT_IN_DUELS: ReadonlySet<CardEffect | CharacterEffect> = new Set([
  'heal',
  'jail',
  'inherit_cards',
]);
export const fitsDuel = (effect: CardEffect | CharacterEffect): boolean =>
  !NOT_IN_DUELS.has(effect);

export const isGear = (effect: CardEffect): boolean => GEAR.has(effect);
