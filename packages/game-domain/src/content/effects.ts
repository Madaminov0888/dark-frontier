import { z } from 'zod';
import type { ModeId } from '../modes/mode';
import type { EventDeck } from './events';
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
  // Dodge City
  'ignore_diamonds',
  'silence_gear',
  'draw_by_wounds',
  'bleed_to_draw',
  'two_for_shot',
  'anything_dodges',
  'heal_when_out',
  'draw_when_out',
  'gear_for_cards',
  'draw_off_turn',
  'draw_from_gear',
  'draw_three_cards',
  'hold_ten',
  'strong_heal',
  'copy_character',
  // The Valley of Shadows
  'clubs_shoot',
  'sure_shot',
  'shot_hits_all',
  'shoot_for_cards',
  'shoot_takers',
  'sip_along',
  'dodge_tricks',
  'draw_bare',
  // Wild West Show
  'big_body',
  'swap_hand',
  'take_excess',
  'two_faces',
  'take_fate',
  'repeat_card',
  'cheat_death',
  'tribute',
  // Gold Rush
  'red_again',
  'card_for_nugget',
  'buy_shot',
  'buy_top',
  'draw_on_beer',
  'cheaper_goods',
  'buy_card',
  'nugget_on_damage',
  // Armed & Dangerous
  'tokens_for_card',
  'card_for_tokens',
  'draw_when_dodged',
  'take_token',
  'shoot_back',
  'pay_shot',
  'ignore_high',
  'four_tokens',
  // The Great Train Robbery
  'many_cars',
  'pass_shot',
  'draw_at_end',
  'draw_at_terminus',
  'free_ride',
  'swap_at_terminus',
  'spare_one',
  'double_advance',
  // Two characters of our own.
  'draw_when_stopped',
  'draw_for_fallen',
  // Whatever bruh..
  'punish_dodge',
  'cornered',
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
  // Dodge City
  'dodge_draw',
  'punch',
  'brawl',
  'rag_time',
  'springfield',
  'tequila',
  'whisky',
  'binoculars',
  'hideout',
  'bible',
  'buffalo_rifle',
  'can_can',
  'canteen',
  'conestoga',
  'derringer',
  'howitzer',
  'iron_plate',
  'knife',
  'pepperbox',
  'pony_express',
  'sombrero',
  'ten_gallon_hat',
  // The Valley of Shadows
  'aim',
  'backfire',
  'bandidos',
  'bounty',
  'escape',
  'fanning',
  'ghost',
  'last_call',
  'lemat',
  'poker',
  'rattlesnake',
  'saved',
  'shotgun',
  'tomahawk',
  'tornado',
  // Armed & Dangerous
  'little_nip',
  'arrow',
  'caravan',
  'duck',
  'flintlock',
  'quick_shot',
  'reloading',
  'rust',
  'scout',
  'ace_up_sleeve',
  'bandolier',
  'beer_keg',
  'bell_tower',
  'bomb',
  'crate',
  'lock_pick',
  'tumbleweed',
  'whip',
  'big_fifty',
  'buntline',
  'double_barrel',
  'thunderer',
  // The Great Train Robbery, first the cards and then the railcars
  'map',
  'refund',
  'strongbox',
  'dragoon',
  'cactus',
  'evaded',
  'full_steam',
  'knife_revolver',
  'money_bag',
  'most_wanted',
  'next_stop',
  'switch',
  'train_robbery',
  'water_tower',
  'baggage_car',
  'caboose',
  'cattle_truck',
  'circus_wagon',
  'coal_hopper',
  'dining_car',
  'express_car',
  'ghost_car',
  'lounge_car',
  'lumber_flatcar',
  'mail_car',
  'observation_car',
  'passenger_car',
  'prisoner_car',
  'private_car',
  'sleeper_car',
  // Whatever bruh.., our own
  'ricochet_shot',
  'bounty_poster',
  'misfire',
  'quickdraw_holster',
  'water_canteen',
  'sawed_off',
  'bulletproof_vest',
  'false_alarm',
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
  /** Railcars never go into the deck. They wait behind a locomotive. */
  readonly railcars?: readonly CardEffect[];
  /** Event cards, one deck for each expansion that has them. */
  readonly events?: readonly EventDeck[];
}

const WEAPON_RANGE: Partial<Record<CardEffect, number>> = {
  weapon_rapid: 1,
  weapon_2: 2,
  weapon_3: 3,
  weapon_4: 4,
  weapon_5: 5,
  lemat: 1,
  shotgun: 1,
  double_barrel: 1,
  buntline: 2,
  thunderer: 3,
  big_fifty: 5,
  dragoon: 3,
  sawed_off: 1,
};
export const weaponRange = (effect: CardEffect): number | undefined => WEAPON_RANGE[effect];

/** Gear that is laid down first and used up on a later turn. */
const DELAYED: ReadonlySet<CardEffect> = new Set([
  'bible',
  'buffalo_rifle',
  'can_can',
  'canteen',
  'conestoga',
  'derringer',
  'howitzer',
  'iron_plate',
  'knife',
  'pepperbox',
  'pony_express',
  'sombrero',
  'ten_gallon_hat',
]);
export const isDelayed = (effect: CardEffect): boolean => DELAYED.has(effect);

/** Gear that comes with load tokens and is gone without them. The number is what using it costs. */
const CHARGED: Partial<Record<CardEffect, number>> = {
  ace_up_sleeve: 2,
  bandolier: 1,
  beer_keg: 3,
  bell_tower: 1,
  bomb: 0,
  crate: 2,
  lock_pick: 3,
  tumbleweed: 1,
  whip: 3,
  big_fifty: 1,
  buntline: 1,
  double_barrel: 1,
  thunderer: 1,
};
export const isCharged = (effect: CardEffect): boolean => CHARGED[effect] !== undefined;
export const chargeCost = (effect: CardEffect): number => CHARGED[effect] ?? 0;
/** Loaded gear and railcars that a player uses by choice in their own turn. The rest works when it is needed. */
const STARTED: ReadonlySet<CardEffect> = new Set([
  // Railcars that are used up.
  'baggage_car',
  'cattle_truck',
  'circus_wagon',
  'coal_hopper',
  'express_car',
  'lounge_car',
  'mail_car',
  'passenger_car',

  'ace_up_sleeve',
  'bandolier',
  'beer_keg',
  'bell_tower',
  'lock_pick',
  'whip',
]);
/** Gear in front of a player that they can use in their own turn. */
export const isUsable = (effect: CardEffect): boolean => isDelayed(effect) || STARTED.has(effect);
export const LOAD = 3;
/** The most tokens on a card or a character, and all there are. */
export const MAX_LOAD = 4;
export const TOKENS = 32;

/**
 * What tokens add to a brown card: `cost` for each time, up to `max` times. With `seats` each time
 * adds a target.
 */
export interface Boost {
  cost: number;
  max: number;
  seats: boolean;
}
const BOOSTS: Partial<Record<CardEffect, Boost>> = {
  little_nip: { cost: 3, max: 3, seats: false },
  caravan: { cost: 2, max: 1, seats: false },
  duck: { cost: 2, max: 1, seats: false },
  flintlock: { cost: 2, max: 1, seats: false },
  scout: { cost: 2, max: 1, seats: false },
  arrow: { cost: 1, max: 7, seats: true },
  quick_shot: { cost: 1, max: 7, seats: true },
};
export const boostOf = (effect: CardEffect): Boost | null => BOOSTS[effect] ?? null;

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
  'binoculars',
  'hideout',
  'bounty',
  'ghost',
  'lemat',
  'rattlesnake',
  'shotgun',
  'map',
  'refund',
  'strongbox',
  'dragoon',
  'baggage_car',
  'caboose',
  'cattle_truck',
  'circus_wagon',
  'coal_hopper',
  'dining_car',
  'express_car',
  'ghost_car',
  'lounge_car',
  'lumber_flatcar',
  'mail_car',
  'observation_car',
  'passenger_car',
  'prisoner_car',
  'private_car',
  'sleeper_car',
  'bounty_poster',
  'misfire',
  'quickdraw_holster',
  'water_canteen',
  'sawed_off',
  'bulletproof_vest',
  'false_alarm',
  ...DELAYED,
  ...(Object.keys(CHARGED) as CardEffect[]),
]);
/** A match for exactly this many people is a duel, whatever mode or expansions it uses. */
export const DUEL_PLAYERS = 2;

/**
 * Cards and characters that would do nothing with 2 players, or work for only one of them. Two
 * characters win about 3 in 4 duels, so they stay at the full table too: the one that draws 2 more
 * cards with 5 health, and the one that takes another turn after a red card.
 */
const NOT_IN_DUELS: ReadonlySet<CardEffect | CharacterEffect> = new Set([
  'heal',
  'jail',
  'inherit_cards',
  'heal_when_out',
  'draw_when_out',
  'strong_heal',
  'fanning',
  'ghost',
  'sip_along',
  'big_body',
  'draw_bare',
  'red_again',
  'ghost_car',
  'pass_shot',
  'spare_one',
  'punish_dodge',
]);
export const fitsDuel = (effect: CardEffect | CharacterEffect): boolean =>
  !NOT_IN_DUELS.has(effect);

export const isGear = (effect: CardEffect): boolean => GEAR.has(effect);

/** The abilities of the base game's 16 characters. One character has two of them at a time. */
export const baseAbilities: readonly CharacterEffect[] = characterEffectSchema.options.slice(0, 16);

/** Gear that simply lies there and works: not the kind for a later turn, and not the loaded kind. */
export const isBlue = (effect: CardEffect): boolean =>
  isGear(effect) && !isDelayed(effect) && !isCharged(effect);

/** How far cards other than the plain shot can shoot. `reach` stands for the weapon's own range. */
const SHOOTS: Partial<Record<CardEffect, number | 'reach'>> = {
  punch: 1,
  tomahawk: 2,
  knife: 1,
  derringer: 1,
  pepperbox: 'reach',
  flintlock: 'reach',
  quick_shot: 'reach',
  knife_revolver: 'reach',
  springfield: Infinity,
  buffalo_rifle: Infinity,
};
export const shotRange = (effect: CardEffect): number | 'reach' | undefined => SHOOTS[effect];

const STOPS: ReadonlySet<CardEffect> = new Set([
  'dodge',
  'dodge_draw',
  'backfire',
  'bible',
  'iron_plate',
  'sombrero',
  'ten_gallon_hat',
  'duck',
  'crate',
  'evaded',
  'baggage_car',
  'bulletproof_vest',
]);
/** Cards that stop a shot. */
export const stopsShot = (effect: CardEffect): boolean => STOPS.has(effect);

const EXTRA_COST: ReadonlySet<CardEffect> = new Set([
  'brawl',
  'rag_time',
  'springfield',
  'tequila',
  'whisky',
  'aim',
  'switch',
]);
/** Cards that are only played by discarding another hand card with them. */
export const extraCost = (effect: CardEffect): number => (EXTRA_COST.has(effect) ? 1 : 0);

/** Gear that is put in front of somebody else. */
export const isPlaced = (effect: CardEffect): boolean =>
  effect === 'jail' ||
  effect === 'bounty' ||
  effect === 'rattlesnake' ||
  effect === 'ghost' ||
  effect === 'bomb' ||
  effect === 'bounty_poster' ||
  effect === 'misfire';

/** Gear that others put there, or that only does harm. It cannot be used to pay for something. */
export const isBurden = (effect: CardEffect): boolean =>
  isPlaced(effect) ||
  effect === 'dynamite' ||
  effect === 'ghost_car' ||
  effect === 'lumber_flatcar';

/** Cards that reach several players, where one character can leave somebody out. */
const REACHES_MANY: ReadonlySet<CardEffect> = new Set([
  'mass_shot',
  'mass_shot_discard',
  'mass_heal',
  'shared_draft',
  'brawl',
  'bandidos',
  'poker',
  'tornado',
  'rust',
  'most_wanted',
]);
export const reachesMany = (effect: CardEffect): boolean => REACHES_MANY.has(effect);

/** Cards that also draw one for their user. */
export const drawsOne = (effect: CardEffect): boolean =>
  effect === 'dodge_draw' || effect === 'bible' || effect === 'derringer';

/** Cards that only discard what lies in play. */
export const takesGear = (effect: CardEffect): boolean =>
  effect === 'scout' || effect === 'whip' || effect === 'coal_hopper' || effect === 'switch';

/** Cards that take or remove a card, so the player has to say which. */
export function lootKind(effect: CardEffect): 'take' | 'remove' | null {
  if (
    effect === 'steal_near' ||
    effect === 'rag_time' ||
    effect === 'conestoga' ||
    effect === 'passenger_car' ||
    effect === 'switch'
  )
    return 'take';
  return effect === 'force_discard' || effect === 'can_can' || takesGear(effect) ? 'remove' : null;
}
