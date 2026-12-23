import type { ClientMessage, RoomSettings } from '@dark-frontier/shared-contracts';
import { describe, expect, it } from 'vitest';
import { Room } from './room';

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

type Message = ClientMessage extends infer M
  ? M extends unknown
    ? Omit<M, 'requestId'>
    : never
  : never;

function setup(seed = 7) {
  let now = 1_000;
  const person = (id: string) => ({ id, name: id, photo: null });
  const room = Room.create('DUEL', person('ann'), now, seeded(seed), 2);
  const send = (id: string, message: Message) =>
    room.handle(id, { requestId: '', ...message }, now);
  const ready = (id: string) => send(id, { type: 'room.ready', ready: true });
  return {
    room,
    send,
    ready,
    join: (id: string) => room.join(person(id), now),
    playing: () => room.state.game !== null && room.state.game.result === null,
    wins: () => Object.fromEntries(room.state.members.map((m) => [m.id, m.wins])),
    opener: () => room.state.seats[room.state.game?.first ?? -1]?.id,
    onTurn: () => room.state.seats[room.state.game?.turn ?? -1]?.id ?? '',
    now: () => now,
    until: (done: () => boolean) => {
      for (let i = 0; i < 20_000 && !room.state.game?.result && !done(); i++) {
        now = Math.max(now, room.nextWake());
        room.tick(now);
      }
    },
  };
}
const full: RoomSettings = { turnSeconds: 45, maxPlayers: 7, packs: [], mode: 'classic' };

describe('a duel room', () => {
  it('starts by itself when both people are ready', () => {
    const t = setup();
    t.ready('ann');
    expect(t.playing()).toBe(false);
    t.join('ben');
    expect(t.playing()).toBe(false);
    expect(t.ready('ben')).toEqual({ ok: true });
    expect(t.playing()).toBe(true);
  });

  it('lets a third person watch, who gets the seat of somebody who leaves', () => {
    const t = setup();
    t.join('ben');
    t.join('cy');
    expect(t.room.state.watchers.map((w) => w.id)).toEqual(['cy']);
    t.send('ben', { type: 'room.leave' });
    expect(t.room.state.members.map((m) => m.id)).toEqual(['ann', 'cy']);
  });

  it('gives the duel to the other one when somebody leaves', () => {
    const t = setup();
    t.join('ben');
    t.ready('ann');
    t.ready('ben');
    t.send('ben', { type: 'room.leave' });
    expect(t.playing()).toBe(false);
    expect(t.room.has('ben')).toBe(false);
    expect(t.wins()).toEqual({ ann: 1 });
    expect(t.room.snapshotFor('ann', t.now()).game?.view.result?.winners).toHaveLength(1);
  });

  it('ends after two missed turns, and keeps both seats', () => {
    const t = setup();
    t.join('ben');
    t.ready('ann');
    t.ready('ben');
    const id = t.onTurn();
    const other = id === 'ann' ? 'ben' : 'ann';
    t.until(() => {
      const m = t.room.state.members.find((o) => o.id === other);
      if (m) m.missed = 0;
      return false;
    });
    expect(t.wins()).toEqual({ [id]: 0, [other]: 1 });
    expect(t.room.has(id)).toBe(true);
    expect(t.room.state.chat.some((c) => c.text.includes('gave up the duel'))).toBe(true);
  });

  it('counts the duels and takes turns to start', () => {
    const t = setup();
    t.join('ben');
    const openers: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      t.ready('ann');
      t.ready('ben');
      openers.push(t.opener());
      t.until(() => false);
      expect(t.playing()).toBe(false);
    }
    expect(openers[0]).not.toBe(openers[1]);
    expect(openers).toEqual([openers[0], openers[1], openers[0], openers[1]]);
    const { ann = 0, ben = 0 } = t.wins();
    expect(ann + ben).toBe(4);
    // A new opponent starts from nothing.
    t.send('ben', { type: 'room.leave' });
    t.join('cy');
    expect(t.wins()).toEqual({ ann: 0, cy: 0 });
  });

  it('can turn into a full table and back', () => {
    const t = setup();
    expect(t.send('ann', { type: 'room.settings', settings: full })).toEqual({ ok: true });
    for (let i = 0; i < 4; i++) t.send('ann', { type: 'room.addBot' });
    t.ready('ann');
    expect(t.playing()).toBe(false);
    // Computer players make room for a duel.
    const small = { ...full, maxPlayers: 2 };
    expect(t.send('ann', { type: 'room.settings', settings: small })).toEqual({ ok: true });
    expect(t.room.state.members).toHaveLength(2);
    expect(t.playing()).toBe(false);
    t.ready('ann');
    expect(t.playing()).toBe(true);
  });

  it('stays a full table while more than two people have a seat', () => {
    const t = setup();
    t.send('ann', { type: 'room.settings', settings: full });
    t.join('ben');
    t.join('cy');
    expect(t.send('ann', { type: 'room.settings', settings: { ...full, maxPlayers: 2 } })).toEqual({
      ok: false,
      code: 'room_full',
    });
  });

  it('is not possible in a mode that needs more people', () => {
    const t = setup();
    t.send('ann', {
      type: 'room.settings',
      settings: { ...full, maxPlayers: 2, mode: 'blood_feud' },
    });
    expect(t.room.state.settings.maxPlayers).toBe(4);
  });
});
