import { z } from 'zod';

export const MAX_NAME_LENGTH = 24;

/** Either Telegram's signed launch data, or a guest name where guests are allowed. */
export const sessionRequestSchema = z.union([
  z.strictObject({ initData: z.string().min(1).max(8192) }),
  z.strictObject({ guestName: z.string().trim().min(1).max(MAX_NAME_LENGTH) }),
]);
export type SessionRequest = z.infer<typeof sessionRequestSchema>;

export const sessionResponseSchema = z.object({
  token: z.string(),
  userId: z.string(),
  name: z.string(),
  /** The bot's username, to build invite links. `null` on a server without a bot. */
  bot: z.string().nullable(),
  /** Whether a link to the bot can open the game itself, or only the bot's chat. */
  directLinks: z.boolean(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

/** Letters and digits that are hard to confuse when read aloud. */
export const ROOM_CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const roomCodeSchema = z.string().regex(/^[A-HJKMNP-Z2-9]{4}$/);
/** What a new room is for. Without a body it is a full table. */
export const roomRequestSchema = z.strictObject({ duel: z.boolean() });
export const roomResponseSchema = z.object({ code: roomCodeSchema });

/** The id of a message that waits for the person to choose a chat. */
export const inviteResponseSchema = z.object({ id: z.string() });

export const apiErrorSchema = z.object({ error: z.string() });

/** WebSocket subprotocol. The session token travels as a second one, so it stays out of URLs. */
export const SOCKET_PROTOCOL = 'dark-frontier.v1';
