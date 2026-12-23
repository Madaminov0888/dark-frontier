import { describe, expect, it } from 'vitest';
import { clientMessageSchema, MAX_CHAT_LENGTH } from './client-messages';

const requestId = '3f0f5a0e-7c1b-4c55-9d5e-0a4f0d6b8c11';

describe('clientMessageSchema', () => {
  it('accepts a well-formed message', () => {
    const message = { type: 'room.ready', requestId, ready: true };
    expect(clientMessageSchema.parse(message)).toEqual(message);
  });

  it.each([
    ['an unknown type', { type: 'room.explode', requestId }],
    ['a missing request ID', { type: 'room.leave' }],
    ['an identity claimed by the client', { type: 'room.leave', requestId, userId: '42' }],
    ['an unknown move', { type: 'game.action', requestId, action: { type: 'win' } }],
    ['a blank chat message', { type: 'chat.send', requestId, text: '   ' }],
    [
      'a long chat message',
      { type: 'chat.send', requestId, text: 'a'.repeat(MAX_CHAT_LENGTH + 1) },
    ],
  ])('rejects %s', (_label, message) => {
    expect(clientMessageSchema.safeParse(message).success).toBe(false);
  });
});
