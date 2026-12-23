import { z } from 'zod';

const card = z.int().nonnegative().max(999);
const seat = z.int().nonnegative().max(7);
const pending = z.int().nonnegative();

/** Everything a player can ask for during a match. */
export const gameActionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('draw'),
    /** Where the first card comes from. Only two characters may use anything but the deck. */
    from: z.enum(['deck', 'discard', 'player']),
    seat: seat.optional(),
  }),
  z.strictObject({
    type: z.literal('play'),
    card,
    target: seat.optional(),
    /** For cards that take or remove a card: a gear card's ID, or a random hand card. */
    pick: z.union([z.literal('hand'), card]).optional(),
  }),
  z.strictObject({ type: z.literal('endTurn') }),
  z.strictObject({ type: z.literal('discard'), card }),
  z.strictObject({ type: z.literal('answer'), pending, card }),
  z.strictObject({ type: z.literal('pass'), pending }),
  /** Turn over the top card of the deck for a barrel, jail or dynamite. */
  z.strictObject({ type: z.literal('check'), pending }),
  z.strictObject({ type: z.literal('pick'), pending, card }),
  /** Trade two hand cards for 1 health. Only one character may. */
  z.strictObject({ type: z.literal('mend'), cards: z.tuple([card, card]) }),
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
  | 'bad_player_count';

/** The action is not allowed. The state is unchanged. */
export class RuleError extends Error {
  override readonly name = 'RuleError';
  constructor(readonly code: RuleErrorCode) {
    super(code);
  }
}
