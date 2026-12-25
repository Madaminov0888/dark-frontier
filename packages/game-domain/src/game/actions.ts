import { z } from 'zod';
import { cardEffectSchema, characterEffectSchema } from '../content/effects';
import { goodsEffectSchema } from '../content/goods';
import { eventEffectSchema } from '../content/events';

const card = z.int().nonnegative().max(999);
const seat = z.int().nonnegative().max(7);
const pending = z.int().nonnegative();

/** What a player can start by a button: an ability, or something an event or gear allows. */
export const powerIdSchema = z.union([
  characterEffectSchema,
  eventEffectSchema,
  cardEffectSchema,
  goodsEffectSchema,
]);
export type PowerId = z.infer<typeof powerIdSchema>;

/** Everything a player can ask for during a match. */
export const gameActionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('draw'),
    /** Where the first card comes from. Only two characters may use anything but the deck. */
    from: z.enum(['deck', 'discard', 'player', 'gear']),
    seat: seat.optional(),
    /** The gear card to take instead of drawing. */
    card: card.optional(),
  }),
  z.strictObject({
    type: z.literal('play'),
    card,
    target: seat.optional(),
    /** For cards that take or remove a card: a gear card's ID, or a random hand card. */
    pick: z.union([z.literal('hand'), card]).optional(),
    /** A second hand card, for cards that are only played by discarding another one. */
    cost: card.optional(),
    /** How often tokens are paid to make the card stronger. */
    boost: z.int().min(1).max(3).optional(),
    /** More targets, each for tokens. */
    also: z.array(seat).max(7).optional(),
    /** Somebody a card for many players leaves out. */
    spare: seat.optional(),
  }),
  /** Use up gear that was laid down on an earlier turn. */
  z.strictObject({
    type: z.literal('use'),
    card,
    target: seat.optional(),
    pick: z.union([z.literal('hand'), card]).optional(),
  }),
  /** An ability that the player starts by themselves. */
  z.strictObject({
    type: z.literal('ability'),
    ability: powerIdSchema,
    cards: z.array(card).max(2),
    target: seat.optional(),
    pick: z.union([z.literal('hand'), card]).optional(),
    /** The card that somebody else has to play, for the event that allows it. */
    name: cardEffectSchema.optional(),
  }),
  /** Guess the colour of the top card instead of drawing. */
  z.strictObject({ type: z.literal('guess'), red: z.boolean() }),
  /** Swap hand cards for as many new ones. */
  z.strictObject({ type: z.literal('swap'), pending, cards: z.array(card).max(60) }),
  /** Throw away the hand cards that the game asks for. */
  z.strictObject({ type: z.literal('toss'), pending, cards: z.array(card).max(2) }),
  /** Keep somebody from losing 1 health, then take 2 cards from them or from the deck. */
  z.strictObject({
    type: z.literal('save'),
    pending,
    card,
    from: z.enum(['deck', 'hand']),
  }),
  z.strictObject({ type: z.literal('endTurn') }),
  z.strictObject({ type: z.literal('discard'), card }),
  z.strictObject({
    type: z.literal('answer'),
    pending,
    card,
    /** Pay tokens to get the card back. */
    boost: z.literal(1).optional(),
  }),
  z.strictObject({ type: z.literal('pass'), pending }),
  /** Turn over the top card of the deck for a barrel, jail or dynamite. */
  z.strictObject({ type: z.literal('check'), pending }),
  z.strictObject({ type: z.literal('pick'), pending, card }),
  /** Choose one of the seats the game offers. */
  z.strictObject({ type: z.literal('choose'), pending, seat }),
  /** Choose what the shown player loses. */
  z.strictObject({
    type: z.literal('strip'),
    pending,
    pick: z.union([z.literal('hand'), card]),
  }),
  /** Trade two hand cards for 1 health. Only one character may. */
  z.strictObject({ type: z.literal('mend'), cards: z.tuple([card, card]) }),
  /** Buy one of the goods on offer. The place after the last one is for goods found some other way. */
  z.strictObject({
    type: z.literal('buy'),
    slot: z.int().min(0).max(3),
    /** The card it is used as, when there is a choice. */
    as: cardEffectSchema.optional(),
    target: seat.optional(),
    pick: z.union([z.literal('hand'), card]).optional(),
  }),
  /** Move the train one station on. */
  z.strictObject({ type: z.literal('advance') }),
  /** Take a railcar, counted from the locomotive, and pay what its station asks for. */
  z.strictObject({
    type: z.literal('board'),
    car: z.int().min(0).max(2),
    cards: z.array(card).max(2),
    target: seat.optional(),
  }),
  /** Discard a healing card for a nugget. */
  z.strictObject({ type: z.literal('sell'), card }),
  /** Pay to discard goods that lie in front of somebody else. */
  z.strictObject({ type: z.literal('crack'), seat, goods: goodsEffectSchema }),
  /** Pay for 1 health, at any time. Only one of the goods allows it. */
  z.strictObject({ type: z.literal('patch') }),
  /** A ghost gives a living player a card, or takes one away. */
  z.strictObject({ type: z.literal('haunt'), pending, seat, gift: z.boolean() }),
]);
export type GameAction = z.infer<typeof gameActionSchema>;

export type RuleErrorCode =
  | 'game_over'
  | 'not_your_turn'
  | 'wrong_phase'
  | 'waiting'
  | 'out_of_date'
  | 'not_your_card'
  | 'bad_target'
  | 'out_of_range'
  | 'cannot_play'
  | 'cannot_answer'
  | 'must_play'
  /** The train was moved, so a railcar has to be taken. */
  | 'must_board'
  | 'bad_player_count';

/** The action is not allowed. The state is unchanged. */
export class RuleError extends Error {
  override readonly name = 'RuleError';
  constructor(readonly code: RuleErrorCode) {
    super(code);
  }
}
