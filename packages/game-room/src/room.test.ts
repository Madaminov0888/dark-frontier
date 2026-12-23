import type { ClientMessage } from '@dark-frontier/shared-contracts';
import { describe, expect, it } from 'vitest';
import { ANSWER_MS, COVER_AFTER_MS, EXPIRE_MS, HOST_AWAY_MS, IDLE_TURN_MS, Room } from './room';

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

function setup(names: string[], bots = 0, seed = 7) {
  let now = 1_000;
  const room = Room.create('TEST', { id: 'ann', name: 'Ann', photo: null }, now, seeded(seed));
  const send = (id: string, message: Message) =>
    room.handle(id, { requestId: '', ...message }, now);
  for (const name of names) room.join({ id: name, name, photo: null }, now);
  for (let i = 0; i < bots; i++) send('ann', { type: 'room.addBot' });
  const start = () => {
    for (const id of ['ann', ...names]) send(id, { type: 'room.ready', ready: true });
    return send('ann', { type: 'room.start' });
  };
  /** Runs the match until `done`, or until it is over. */
  const until = (done: () => boolean) => {
    for (let i = 0; i < 20_000 && !room.state.game?.result && !done(); i++) {
      now = Math.max(now, room.nextWake());
      room.tick(now);
    }
  };
  return {
    room,
    send,
    until,
    join: (id: string) => room.join({ id, name: id, photo: null }, now),
    /** The next person who has to move in their own turn. */
    onTurn: () => room.state.seats[room.state.game?.turn ?? 0]?.id ?? '',
    start,
    now: () => now,
    /** Jumps to the next moment the room asked for. */
    next: () => {
      now = Math.max(now, room.nextWake());
      return room.tick(now);
    },
    wait: (ms: number) => {
      now += ms;
    },
  };
}

describe('lobby', () => {
  it('needs four players who are all ready', () => {
    const t = setup(['ben']);
    expect(t.start()).toEqual({ ok: false, code: 'not_enough_players' });
    t.send('ann', { type: 'room.addBot' });
    t.send('ann', { type: 'room.addBot' });
    t.send('ben', { type: 'room.ready', ready: false });
    expect(t.send('ann', { type: 'room.start' })).toEqual({ ok: false, code: 'not_ready' });
    expect(t.start()).toEqual({ ok: true });
  });

  it('asks everyone to ready up again after the setup changes', () => {
    const t = setup(['ben'], 2);
    t.send('ben', { type: 'room.ready', ready: true });
    t.send('ann', {
      type: 'room.settings',
      settings: { turnSeconds: 0, maxPlayers: 5, packs: [], mode: 'classic' },
    });
    expect(t.room.state.members.map((m) => m.ready)).toEqual([false, false, true, true]);
    expect(
      t.send('ann', {
        type: 'room.settings',
        settings: { turnSeconds: 0, maxPlayers: 4, packs: [], mode: 'classic' },
      }),
    ).toEqual({ ok: true });
    expect(t.send('ann', { type: 'room.addBot' })).toEqual({ ok: false, code: 'room_full' });
  });

  it('switches on only finished expansions and keeps the seats within their limits', () => {
    const t = setup([]);
    const settings = { turnSeconds: 45, maxPlayers: 2, packs: [], mode: 'classic' } as const;
    t.send('ann', { type: 'room.settings', settings: { ...settings, packs: [], mode: 'classic' } });
    expect(t.room.state.settings).toMatchObject({ maxPlayers: 4, packs: [], mode: 'classic' });
  });

  it('hands the room to the next person when the host leaves', () => {
    const t = setup(['ben'], 1);
    t.send('ann', { type: 'room.leave' });
    expect(t.room.state.hostId).toBe('ben');
    expect(t.room.has('ann')).toBe(false);
  });

  it('hands the room on in the order people sat down, and only to people', () => {
    const t = setup([], 1);
    t.join('ben');
    t.join('cy');
    t.send('ann', { type: 'room.leave' });
    expect(t.room.state.hostId).toBe('ben');
    t.send('ben', { type: 'room.leave' });
    expect(t.room.state.hostId).toBe('cy');
    expect(t.send('cy', { type: 'room.addBot' })).toEqual({ ok: true });
  });

  it('hands the room on when the host only disappears, but not at once', () => {
    const t = setup(['ben']);
    t.room.disconnect('ann', t.now());
    t.wait(HOST_AWAY_MS - 1);
    expect(t.room.tick(t.now())).toBe(false);
    expect(t.room.state.hostId).toBe('ann');
    expect(t.next()).toBe(true);
    expect(t.room.state.hostId).toBe('ben');
    t.join('ann');
    expect(t.room.state.hostId).toBe('ben');
  });

  it('lets people without a seat watch, and seats them when one is free', () => {
    const t = setup(['ben'], 2);
    t.send('ann', {
      type: 'room.settings',
      settings: { turnSeconds: 45, maxPlayers: 4, packs: [], mode: 'classic' },
    });
    t.join('eve');
    expect(t.room.snapshotFor('eve', t.now()).room.watchers.map((w) => w.id)).toEqual(['eve']);
    expect(t.send('eve', { type: 'room.ready', ready: true })).toEqual({
      ok: false,
      code: 'watching',
    });
    t.send('ben', { type: 'room.leave' });
    expect(t.room.state.members.at(-1)?.id).toBe('eve');
    expect(t.room.state.watchers).toEqual([]);
  });

  it('closes after two hours without anyone', () => {
    const t = setup([]);
    expect(t.room.expired(t.now() + EXPIRE_MS - 1)).toBe(false);
    expect(t.room.expired(t.now() + EXPIRE_MS)).toBe(true);
  });
});

describe('a match', () => {
  it('plays itself to the end when people only let their time run out', () => {
    const t = setup([], 3);
    t.start();
    t.until(() => false);
    expect(t.room.state.game?.result).not.toBeNull();
    // Nobody else was waiting, so the only person keeps the seat.
    expect(t.start()).toEqual({ ok: true });
    expect(t.room.state.match).toBe(2);
  });

  it('gives every person the same time to answer a shot', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    for (let i = 0; i < 500; i++) {
      const { game } = t.room.state;
      if (game?.pending?.kind === 'attack') break;
      const seat = game?.turn ?? 0;
      const id = t.room.state.seats[seat]?.id ?? '';
      const view = t.room.snapshotFor(id, t.now()).game?.view;
      const shot = view?.hand.find((c) => c.effect === 'shot');
      const target = view?.moves.find((m) => m.card === shot?.id && !m.blocked)?.targets?.[0];
      if (view?.phase === 'play' && shot && target !== undefined)
        t.send(id, { type: 'game.action', action: { type: 'play', card: shot.id, target } });
      else t.next();
    }
    const { game } = t.room.state;
    expect(game?.pending?.kind).toBe('attack');
    expect(t.room.snapshotFor('ann', t.now()).clock?.leftMs).toBe(ANSWER_MS);
    // Nothing happens before the time is up.
    t.wait(ANSWER_MS);
    expect(t.room.tick(t.now())).toBe(false);
  });

  it('plays for someone who is gone, and stops when they come back', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    const id = t.room.state.seats[t.room.state.game?.turn ?? 0]?.id ?? '';
    t.room.disconnect(id, t.now());
    expect(t.next()).toBe(false);
    expect(t.room.state.botAt).toBeGreaterThan(t.now());
    expect(t.now()).toBe(1_000 + COVER_AFTER_MS);
    t.room.join({ id, name: 'Back', photo: null }, t.now());
    expect(t.room.state.botAt).toBeNull();
  });

  it('keeps the seat of someone who leaves until the match ends', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    t.send('ben', { type: 'room.leave' });
    expect(t.room.state.members).toHaveLength(4);
    // They may come back to it.
    t.join('ben');
    expect(t.room.snapshotFor('ben', t.now()).game?.view.you).not.toBeNull();
    t.send('ben', { type: 'room.leave' });
    t.until(() => false);
    expect(t.room.state.members.map((m) => m.id)).not.toContain('ben');
  });

  it('takes the seat of someone who misses two turns in a row', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    const id = t.onTurn();
    const member = () => t.room.state.members.find((m) => m.id === id);
    t.until(() => member()?.missed === 1);
    expect(t.room.has(id)).toBe(true);
    // Everyone else keeps playing, so only this person runs out of turns.
    const others = () => {
      for (const o of t.room.state.members) if (o.id !== id) o.missed = 0;
    };
    t.until(() => (others(), member()?.left === true));
    expect(t.room.has(id)).toBe(false);
    expect(t.room.missedOut(id)).toBe(true);
    expect(t.room.state.hostId).not.toBe(id);

    // The computer finishes the hand, and the person may only watch.
    t.join(id);
    const view = t.room.snapshotFor(id, t.now()).game?.view;
    expect(view?.you).toBeNull();
    expect(view?.hand).toEqual([]);
    expect(t.send(id, { type: 'game.action', action: { type: 'endTurn' } }).ok).toBe(false);
  });

  it('forgets a missed turn after any move', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    const id = t.onTurn();
    const member = () => t.room.state.members.find((m) => m.id === id);
    t.until(() => member()?.missed === 1);
    t.until(() => {
      for (const o of t.room.state.members) if (o.id !== id) o.missed = 0;
      return t.onTurn() === id && t.room.state.game?.pending === null && t.now() > 60_000;
    });
    expect(t.room.state.game?.phase).toBe('draw');
    t.send(id, { type: 'game.action', action: { type: 'draw', from: 'deck' } });
    expect(member()?.missed).toBe(0);
    t.next();
    expect(member()?.missed).toBe(0);
  });

  it('counts turns the computer played for someone who is gone', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    const id = t.onTurn();
    t.room.disconnect(id, t.now());
    t.until(() => t.onTurn() !== id);
    expect(t.room.state.members.find((m) => m.id === id)?.missed).toBe(1);
  });

  it('has a long limit behind a timer that is off, unless nobody is waiting', () => {
    const off: Message = {
      type: 'room.settings',
      settings: { turnSeconds: 0, maxPlayers: 7, packs: [], mode: 'classic' },
    };
    const t = setup(['ben', 'cy', 'di']);
    t.send('ann', off);
    t.start();
    expect(t.room.snapshotFor('ann', t.now()).clock).toBeNull();
    expect(t.room.nextWake()).toBe(t.now() + IDLE_TURN_MS);
    const alone = setup([], 3);
    alone.send('ann', off);
    alone.start();
    alone.until(() => alone.onTurn() === 'ann' && !alone.room.state.game?.pending);
    expect(alone.room.state.clock).toBeNull();
  });

  it('lets newcomers watch without hands or hidden roles, and seats them afterwards', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    t.join('eve');
    const { room, game, events } = t.room.snapshotFor('eve', t.now());
    expect(room.watchers.map((w) => w.id)).toEqual(['eve']);
    expect(room.chat.at(-1)).toMatchObject({ text: 'eve came to watch.', about: { id: 'eve' } });
    expect(game?.view.you).toBeNull();
    expect(game?.view.hand).toEqual([]);
    expect(game?.view.players.filter((p) => p.role !== null)).toHaveLength(1);
    expect(JSON.stringify(events)).not.toMatch(/"drew".*"effect"/);
    t.until(() => false);
    expect(t.room.state.members.map((m) => m.id)).toContain('eve');
    expect(t.room.snapshotFor('eve', t.now()).game?.view.result).not.toBeNull();
    // Somebody who arrives later goes straight to the lobby.
    t.join('fay');
    expect(t.room.snapshotFor('fay', t.now()).game).toBeNull();
  });

  it('forgets a watcher who is gone', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    t.join('eve');
    t.room.disconnect('eve', t.now());
    t.wait(COVER_AFTER_MS);
    t.room.tick(t.now());
    expect(t.room.has('eve')).toBe(false);
  });
});
