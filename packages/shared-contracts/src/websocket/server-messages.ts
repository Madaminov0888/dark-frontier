import { gameViewSchema, viewEventSchema } from '@dark-frontier/game-domain';
import { z } from 'zod';
import { roomSettingsSchema } from './client-messages';

/** An https address of a Telegram profile photo. */
export const photoSchema = z.url({ protocol: /^https$/ }).max(512);

/** Somebody in the room, with or without a seat. */
export const personSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  photo: photoSchema.nullable(),
});
export type Person = z.infer<typeof personSchema>;

export const memberViewSchema = personSchema.extend({
  bot: z.boolean(),
  ready: z.boolean(),
  connected: z.boolean(),
  /** The computer is playing for this person because they left or lost their connection. */
  covered: z.boolean(),
  /** Turns in a row that ran out without a move. */
  missed: z.int(),
  /** Duels won in a row of duels against the same person. */
  wins: z.int(),
});
export type MemberView = z.infer<typeof memberViewSchema>;

export const chatLineSchema = z.strictObject({
  id: z.int(),
  /** `null` for a note from the room itself. */
  by: z.string().nullable(),
  name: z.string(),
  text: z.string(),
  /** Set when a person comes or goes, so the app can show their photo. */
  about: personSchema.nullable(),
});
export type ChatLine = z.infer<typeof chatLineSchema>;

export const roomViewSchema = z.strictObject({
  code: z.string(),
  hostId: z.string(),
  you: z.string(),
  settings: roomSettingsSchema,
  /** Everyone with a seat, in the order they sat down. */
  members: z.array(memberViewSchema),
  /** People without a seat. They move up when one is free between games. */
  watchers: z.array(personSchema),
  chat: z.array(chatLineSchema),
  /** Counts matches in this room. 0 until the first one starts. */
  match: z.int(),
});
export type RoomView = z.infer<typeof roomViewSchema>;

/** Time left when the message was sent, so a wrong phone clock does not matter. */
export const clockSchema = z.strictObject({
  key: z.string(),
  leftMs: z.int().nonnegative(),
  /** How long this wait lasts altogether. */
  totalMs: z.int().positive(),
});
export type Clock = z.infer<typeof clockSchema>;

export const loggedEventSchema = z.strictObject({
  seq: z.int(),
  round: z.int(),
  event: viewEventSchema,
});
export type LoggedEvent = z.infer<typeof loggedEventSchema>;

export const roomErrorSchema = z.enum([
  'bad_message',
  'not_host',
  'room_full',
  'game_running',
  'not_enough_players',
  'not_ready',
  'too_fast',
  'illegal_action',
  'watching',
]);
export type RoomError = z.infer<typeof roomErrorSchema>;

export const serverMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('room.snapshot'),
    room: roomViewSchema,
    game: z
      .strictObject({
        view: gameViewSchema,
        /** Who sits in every seat. They may have left the room since. */
        seats: z.array(z.strictObject({ id: z.string(), name: z.string() })),
      })
      .nullable(),
    clock: clockSchema.nullable(),
    /** What happened since the last snapshot, or the recent past after connecting. */
    events: z.array(loggedEventSchema),
  }),
  z.strictObject({ type: z.literal('rejected'), requestId: z.string(), code: roomErrorSchema }),
  /** The room will not talk to this client again. */
  z.strictObject({ type: z.literal('closed'), reason: z.enum(['left', 'removed', 'missed']) }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type Snapshot = Extract<ServerMessage, { type: 'room.snapshot' }>;
