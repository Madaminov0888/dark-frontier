import { engineSchema, stationSchema, type Engine, type Station } from '../content/train';
import { goodsEffectSchema, type GoodsEffect } from '../content/goods';
import { eventEffectSchema, type EventEffect } from '../content/events';
import { powerIdSchema, type PowerId } from './actions';
import { z } from 'zod';
import {
  cardSchema,
  characterEffectSchema,
  roleSchema,
  type Card,
  type CharacterEffect,
  type Role,
} from '../content/effects';
import { sides, type AttackKind, type Side } from './state';

/** Everything that turns over the top card of the deck. */
export const fateTests = [
  'barrel',
  'jail',
  'dynamite',
  'vendetta',
  'rattlesnake',
  'sure_shot',
  'cheat_death',
  'helena_zontero',
  'red_again',
  'rhum',
  'bomb',
  'shoot_back',
  'dining_car',
  'misfire',
] as const;
export type FateTest = (typeof fateTests)[number];

/** What happened, in order. `private` marks cards that only `seat` (and `from`) may see. */
export type GameEvent =
  | { type: 'started' }
  | { type: 'turn'; seat: number }
  | { type: 'drew'; seat: number; cards: Card[]; from: 'deck' | 'discard' | 'draft' | 'reward' }
  | { type: 'revealed'; seat: number; card: Card; extra: boolean }
  | { type: 'took'; seat: number; from: number; card: Card; hidden: boolean }
  | { type: 'removed'; seat: number; from: number; card: Card }
  | { type: 'played'; seat: number; card: Card; target?: number }
  | { type: 'equipped'; seat: number; card: Card; target: number }
  | {
      type: 'fate';
      seat: number;
      test: FateTest;
      cards: Card[];
      good: boolean;
    }
  | { type: 'dynamitePassed'; from: number; to: number; card: Card }
  | { type: 'skipped'; seat: number }
  | { type: 'attacked'; source: number; target: number; attack: AttackKind | 'duel' }
  | { type: 'answered'; seat: number; card: Card; safe: boolean }
  | { type: 'hit'; seat: number; source: number | null; amount: number }
  | { type: 'healed'; seat: number; amount: number }
  | { type: 'mended'; seat: number; cards: Card[] }
  | { type: 'draft'; cards: Card[] }
  | { type: 'discarded'; seat: number; cards: Card[] }
  | { type: 'out'; seat: number; role: Role; killer: number | null }
  | { type: 'inherited'; seat: number; from: number; count: number }
  | { type: 'penalty'; seat: number }
  /** The night costs a player health. The hit follows. */
  | { type: 'night'; seat: number }
  /** `card` is what the target lost, or `null` for a gift. */
  | { type: 'haunted'; seat: number; target: number; card: Card | null }
  | { type: 'borrowed'; seat: number; from: number; ability: CharacterEffect }
  /** A player used their ability, and discarded these cards for it. */
  | { type: 'ability'; seat: number; ability: PowerId; cards: Card[] }
  /** A new event card counts from now on. */
  | { type: 'event'; event: EventEffect }
  /** `good` tells whether the colour was right, and so whether the card is kept. */
  | { type: 'guessed'; seat: number; card: Card; good: boolean }
  /** The card has to be played this turn. */
  | { type: 'ordered'; seat: number; card: Card }
  | { type: 'swapped'; seat: number; cards: Card[] }
  /** Somebody who was out is back, for one turn or for good. */
  | { type: 'returned'; seat: number; ghost: boolean }
  /** A ghost lost the card that kept them here. */
  | { type: 'faded'; seat: number }
  /** `seat` kept `target` from losing 1 health. */
  | { type: 'saved'; seat: number; target: number; card: Card }
  /** A hand card changes hands without being taken. */
  | { type: 'gave'; seat: number; to: number; card: Card }
  /** Everybody sees this player's hand. */
  | { type: 'showed'; seat: number; cards: Card[] }
  /** Hidden roles were dealt again. */
  | { type: 'roles' }
  /** Two players changed places. */
  | { type: 'moved'; seat: number; other: number }
  | { type: 'learned'; seat: number; abilities: CharacterEffect[] }
  /** Nuggets gained, or spent if the number is below 0. */
  | { type: 'nuggets'; seat: number; count: number }
  | { type: 'bought'; seat: number; goods: GoodsEffect; target: number | null }
  /** `seat` paid to discard goods of `from`, or lost their own with their last health. */
  | { type: 'cracked'; seat: number; from: number; goods: GoodsEffect }
  /** One character turned over the next of the goods. */
  | { type: 'found'; seat: number; goods: GoodsEffect }
  /** Load tokens gained, or paid if the number is below 0. */
  | { type: 'tokens'; seat: number; count: number }
  /** Charged gear ran out of tokens, or blew up. */
  | { type: 'spent'; seat: number; card: Card }
  | { type: 'bombPassed'; from: number; to: number; card: Card }
  /** A card went back to the hand it was played from. */
  | { type: 'kept'; seat: number; card: Card }
  /** The train moved. `seat` is null when it moved by itself. */
  | { type: 'train'; seat: number | null; at: number }
  /** It reached the end of the line. */
  | { type: 'terminus'; engine: Engine }
  | { type: 'boarded'; seat: number; card: Card; station: Station | null; target: number }
  /** Two cards in play changed places. */
  | { type: 'traded'; seat: number; other: number; gave: Card; got: Card }
  | { type: 'reshuffled' }
  | { type: 'ended'; side: Side };

const seat = z.int().nonnegative();
const attack = z.enum([
  'shot',
  'mass_shot',
  'mass_shot_discard',
  'ricochet',
  'barrage',
  'trick',
  'train',
  'duel',
]);

/** The same events as one player may see them. A `null` card is one they may not see. */
export const viewEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('started') }),
  z.strictObject({ type: z.literal('turn'), seat }),
  z.strictObject({
    type: z.literal('drew'),
    seat,
    cards: z.array(cardSchema.nullable()),
    from: z.enum(['deck', 'discard', 'draft', 'reward']),
  }),
  z.strictObject({ type: z.literal('revealed'), seat, card: cardSchema, extra: z.boolean() }),
  z.strictObject({
    type: z.literal('took'),
    seat,
    from: seat,
    card: cardSchema.nullable(),
    hidden: z.boolean(),
  }),
  z.strictObject({ type: z.literal('removed'), seat, from: seat, card: cardSchema }),
  z.strictObject({ type: z.literal('played'), seat, card: cardSchema, target: seat.optional() }),
  z.strictObject({ type: z.literal('equipped'), seat, card: cardSchema, target: seat }),
  z.strictObject({
    type: z.literal('fate'),
    seat,
    test: z.enum(fateTests),
    cards: z.array(cardSchema),
    good: z.boolean(),
  }),
  z.strictObject({ type: z.literal('dynamitePassed'), from: seat, to: seat, card: cardSchema }),
  z.strictObject({ type: z.literal('skipped'), seat }),
  z.strictObject({ type: z.literal('attacked'), source: seat, target: seat, attack }),
  z.strictObject({ type: z.literal('answered'), seat, card: cardSchema, safe: z.boolean() }),
  z.strictObject({ type: z.literal('hit'), seat, source: seat.nullable(), amount: z.int() }),
  z.strictObject({ type: z.literal('healed'), seat, amount: z.int() }),
  z.strictObject({ type: z.literal('mended'), seat, cards: z.array(cardSchema) }),
  z.strictObject({ type: z.literal('draft'), cards: z.array(cardSchema) }),
  z.strictObject({ type: z.literal('discarded'), seat, cards: z.array(cardSchema) }),
  z.strictObject({ type: z.literal('out'), seat, role: roleSchema, killer: seat.nullable() }),
  z.strictObject({ type: z.literal('inherited'), seat, from: seat, count: z.int() }),
  z.strictObject({ type: z.literal('penalty'), seat }),
  z.strictObject({ type: z.literal('night'), seat }),
  z.strictObject({
    type: z.literal('haunted'),
    seat,
    target: seat,
    card: cardSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal('borrowed'),
    seat,
    from: seat,
    ability: characterEffectSchema,
  }),
  z.strictObject({
    type: z.literal('ability'),
    seat,
    ability: powerIdSchema,
    cards: z.array(cardSchema),
  }),
  z.strictObject({ type: z.literal('event'), event: eventEffectSchema }),
  z.strictObject({ type: z.literal('guessed'), seat, card: cardSchema, good: z.boolean() }),
  z.strictObject({ type: z.literal('ordered'), seat, card: cardSchema }),
  z.strictObject({ type: z.literal('swapped'), seat, cards: z.array(cardSchema) }),
  z.strictObject({ type: z.literal('returned'), seat, ghost: z.boolean() }),
  z.strictObject({ type: z.literal('faded'), seat }),
  z.strictObject({ type: z.literal('saved'), seat, target: seat, card: cardSchema }),
  z.strictObject({ type: z.literal('gave'), seat, to: seat, card: cardSchema.nullable() }),
  z.strictObject({ type: z.literal('showed'), seat, cards: z.array(cardSchema) }),
  z.strictObject({ type: z.literal('roles') }),
  z.strictObject({ type: z.literal('moved'), seat, other: seat }),
  z.strictObject({
    type: z.literal('learned'),
    seat,
    abilities: z.array(characterEffectSchema),
  }),
  z.strictObject({ type: z.literal('nuggets'), seat, count: z.int() }),
  z.strictObject({
    type: z.literal('bought'),
    seat,
    goods: goodsEffectSchema,
    target: seat.nullable(),
  }),
  z.strictObject({ type: z.literal('cracked'), seat, from: seat, goods: goodsEffectSchema }),
  z.strictObject({ type: z.literal('found'), seat, goods: goodsEffectSchema }),
  z.strictObject({ type: z.literal('tokens'), seat, count: z.int() }),
  z.strictObject({ type: z.literal('spent'), seat, card: cardSchema }),
  z.strictObject({ type: z.literal('bombPassed'), from: seat, to: seat, card: cardSchema }),
  z.strictObject({ type: z.literal('kept'), seat, card: cardSchema }),
  z.strictObject({ type: z.literal('train'), seat: seat.nullable(), at: z.int() }),
  z.strictObject({ type: z.literal('terminus'), engine: engineSchema }),
  z.strictObject({
    type: z.literal('boarded'),
    seat,
    card: cardSchema,
    station: stationSchema.nullable(),
    target: seat,
  }),
  z.strictObject({
    type: z.literal('traded'),
    seat,
    other: seat,
    gave: cardSchema,
    got: cardSchema,
  }),
  z.strictObject({ type: z.literal('reshuffled') }),
  z.strictObject({ type: z.literal('ended'), side: z.enum(sides) }),
]);
export type ViewEvent = z.infer<typeof viewEventSchema>;

/** Hides cards that `viewer` has not seen. A watcher (`null`) sees what everyone sees. Only drawing and taking from a hand are secret. */
export function eventFor(event: GameEvent, viewer: number | null): ViewEvent {
  if (event.type === 'drew' && event.from !== 'discard' && event.from !== 'draft')
    return event.seat === viewer ? event : { ...event, cards: event.cards.map(() => null) };
  if (event.type === 'took' && event.hidden && event.seat !== viewer && event.from !== viewer)
    return { ...event, card: null };
  if (event.type === 'gave' && event.seat !== viewer && event.to !== viewer)
    return { ...event, card: null };
  return event;
}
