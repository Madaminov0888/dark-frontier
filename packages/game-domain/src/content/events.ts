import { z } from 'zod';

/** Event cards change the rules for everybody while they lie face up. */
export const eventEffectSchema = z.enum([
  // High Noon
  'blessing',
  'curse',
  'ghost_town',
  'gold_fever',
  'hangover',
  'shootout',
  'daltons',
  'doctor',
  'reverend',
  'sermon',
  'thirst',
  'train_arrival',
  'high_noon',
  // A Fistful of Cards
  'abandoned_mine',
  'ambush',
  'blood_brothers',
  'dead_man',
  'hard_liquor',
  'lasso',
  'law_of_the_west',
  'peyote',
  'ranch',
  'ricochet',
  'russian_roulette',
  'sniper',
  'judge',
  'vendetta',
  'fistful_of_cards',
  // Wild West Show
  'bone_orchard',
  'darling_valentine',
  'dorothy_rage',
  'gag',
  'helena_zontero',
  'lady_rose',
  'miss_susanna',
  'sacagaway',
  'showdown',
  'wild_west_show',
]);
export type EventEffect = z.infer<typeof eventEffectSchema>;

/** The event cards of one expansion. The last one always comes at the very end. */
export interface EventDeck {
  cards: readonly EventEffect[];
  last: EventEffect;
  /** What turns over the next one: a new round, or a card that draws 2 or 3. */
  when?: 'round' | 'coach';
}

/**
 * Events that would do nothing in a duel, or only help the enemy. Russian Roulette is asked in turn
 * order, so with 2 players it takes 2 health from whoever happens to go first.
 */
const NOT_IN_DUELS: ReadonlySet<EventEffect> = new Set([
  'ghost_town',
  'gold_fever',
  'reverend',
  'dead_man',
  'ambush',
  'blood_brothers',
  'russian_roulette',
  'bone_orchard',
  'helena_zontero',
  'lady_rose',
  'wild_west_show',
]);
export const eventFitsDuel = (event: EventEffect): boolean => !NOT_IN_DUELS.has(event);

/** What the players of a round of events decide between, besides a character's ability. */
export const eventPowers = [
  'blood_brothers',
  'hard_liquor',
  'ricochet',
  'sniper',
  'dorothy_rage',
  'lady_rose',
  'showdown',
] as const satisfies readonly EventEffect[];
