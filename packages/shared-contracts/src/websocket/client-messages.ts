import { gameActionSchema, modeIds, packIdSchema } from '@dark-frontier/game-domain';
import { z } from 'zod';

export const MAX_CHAT_LENGTH = 200;

const requestId = z.uuid();
const memberId = z.string().min(1).max(64);

/** Seconds a whole turn may take. 0 means no limit. */
export const TURN_SECONDS = [30, 45, 60, 90, 180, 300, 0] as const;
export type TurnSeconds = (typeof TURN_SECONDS)[number];

export const roomSettingsSchema = z.strictObject({
  turnSeconds: z.literal(TURN_SECONDS),
  mode: z.enum(modeIds),
  /** Seats. The room checks what the chosen expansions allow. 2 seats make every match a duel. */
  maxPlayers: z.int().min(2).max(8),
  /** Expansions mixed into the base game. */
  packs: z.array(packIdSchema).max(packIdSchema.options.length),
});
export type RoomSettings = z.infer<typeof roomSettingsSchema>;

/**
 * What a client may send to a room (spec section 11). Opening the socket already joins the room, and
 * the session says who is speaking, so no message carries an identity.
 */
export const clientMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('room.ready'), requestId, ready: z.boolean() }),
  z.strictObject({ type: z.literal('room.settings'), requestId, settings: roomSettingsSchema }),
  z.strictObject({ type: z.literal('room.addBot'), requestId }),
  z.strictObject({ type: z.literal('room.remove'), requestId, memberId }),
  z.strictObject({ type: z.literal('room.start'), requestId }),
  z.strictObject({ type: z.literal('room.leave'), requestId }),
  /** The player has looked at their role, so the match need not wait for them. */
  z.strictObject({ type: z.literal('game.read'), requestId }),
  z.strictObject({ type: z.literal('game.action'), requestId, action: gameActionSchema }),
  z.strictObject({
    type: z.literal('chat.send'),
    requestId,
    text: z.string().trim().min(1).max(MAX_CHAT_LENGTH),
  }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;
