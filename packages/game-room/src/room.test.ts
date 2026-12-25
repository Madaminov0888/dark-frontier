import type { CardEffect } from '@dark-frontier/game-domain';
import { serverMessageSchema, type ClientMessage } from '@dark-frontier/shared-contracts';
import { describe, expect, it } from 'vitest';
import { beats, REVEAL_MS, watchMs } from './pace';
import {
  ANSWER_MS,
  COVER_AFTER_MS,
  EXPIRE_MS,
  HOST_AWAY_MS,
  IDLE_TURN_MS,
  READING_MS,
  Room,
  type RoomState,
} from './room';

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
  /** Starts a match and lets everybody read their role, unless `read` is false. */
  const start = (read = true) => {
    for (const id of ['ann', ...names]) send(id, { type: 'room.ready', ready: true });
    const outcome = send('ann', { type: 'room.start' });
    if (read && outcome.ok) for (const id of ['ann', ...names]) send(id, { type: 'game.read' });
    return outcome;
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
    const settings = { turnSeconds: 45, maxPlayers: 3, packs: [], mode: 'classic' } as const;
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

describe('a room stored before there were modes, expansions and duels', () => {
  it('goes back to its lobby, and its players can start again', () => {
    const t = setup(['ben', 'cy', 'di']);
    t.start();
    const stored = JSON.parse(JSON.stringify(t.room.state)) as Record<string, unknown> & {
      settings: object;
      members: object[];
      game: object;
      clock: object;
    };
    const drop = (from: object, ...keys: string[]) => {
      for (const key of keys) Reflect.deleteProperty(from, key);
    };
    drop(stored, 'opener');
    drop(stored.settings, 'mode', 'packs');
    drop(stored.game, 'mode', 'events', 'order', 'later');
    drop(stored.clock, 'totalMs');
    for (const m of stored.members) drop(m, 'wins');

    const room = new Room(stored as unknown as RoomState, seeded(3));
    const ids = ['ann', 'ben', 'cy', 'di'];
    const readable = () => {
      const snapshot: unknown = JSON.parse(JSON.stringify(room.snapshotFor('ann', t.now())));
      return serverMessageSchema.safeParse(snapshot).success;
    };
    for (const id of ids) room.join({ id, name: id, photo: null }, t.now());
    expect(room.state.game).toBeNull();
    expect(readable()).toBe(true);
    for (const id of ids)
      room.handle(id, { type: 'room.ready', ready: true, requestId: '' }, t.now());
    expect(room.handle('ann', { type: 'room.start', requestId: '' }, t.now())).toEqual({
      ok: true,
    });
    expect(readable()).toBe(true);
  });
});

describe('reading the role at the start', () => {
  /** Starts with `first` as the one to move. */
  function dealt(bots: number, first: 'person' | 'bot') {
    for (let seed = 1; seed < 100; seed++) {
      const t = setup(bots > 0 ? ['ben'] : ['ben', 'cy', 'di'], bots, seed);
      t.start(false);
      if (t.onTurn().startsWith('bot') === (first === 'bot')) return t;
    }
    throw new Error('No such deal');
  }

  it('gives the first player a whole turn after everybody has read', () => {
    const t = dealt(0, 'person');
    const clock = () => t.room.snapshotFor(t.onTurn(), t.now()).clock;
    expect(clock()).toMatchObject({ leftMs: READING_MS + 45_000, totalMs: 45_000 });
    t.wait(8_000);
    for (const id of ['ann', 'ben', 'cy']) t.send(id, { type: 'game.read' });
    expect(clock()?.leftMs).toBe(READING_MS + 45_000 - 8_000);
    t.send('di', { type: 'game.read' });
    expect(clock()?.leftMs).toBe(45_000);
    // Saying it twice takes nothing away.
    t.send('di', { type: 'game.read' });
    expect(clock()?.leftMs).toBe(45_000);
  });

  it('keeps computer players still until then, but not for longer than the limit', () => {
    const t = dealt(3, 'bot');
    const { state } = t.room;
    const planned = state.botAt ?? 0;
    expect(planned - t.now()).toBeGreaterThan(READING_MS);
    t.wait(5_000);
    t.send('ann', { type: 'game.read' });
    expect(state.botAt).toBe(planned);
    t.send('ben', { type: 'game.read' });
    expect(state.botAt).toBe(planned - (READING_MS - 5_000));

    const slow = dealt(3, 'bot');
    const from = slow.now();
    slow.until(() => slow.room.state.log.some((l) => l.event.type === 'drew'));
    expect(slow.now() - from).toBeLessThan(READING_MS + 20_000);
  });

  it('does not wait for somebody who has left', () => {
    const t = dealt(3, 'bot');
    t.send('ann', { type: 'game.read' });
    expect(t.room.state.reading?.ids).toEqual(['ben']);
    t.send('ben', { type: 'room.leave' });
    expect(t.room.state.reading).toBeNull();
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

  /** Ann, or whoever is next, shoots somebody who then holds only `hand`. */
  function shotAt(turnSeconds: 0 | 45 | 300, hand: CardEffect[], barrel = false) {
    const t = setup(['ben', 'cy', 'di']);
    t.send('ann', {
      type: 'room.settings',
      settings: { turnSeconds, maxPlayers: 4, packs: [], mode: 'classic' },
    });
    t.start();
    const { game, seats } = t.room.state;
    if (!game) throw new Error('No match');
    const find = (effect: CardEffect) => game.cards.findIndex((c) => c.effect === effect);
    const shooter = game.players[game.turn];
    const target = game.players[game.order[(game.order.indexOf(game.turn) + 1) % 4] ?? 0];
    if (!shooter || !target) throw new Error('No players');
    // Characters without a say in this.
    shooter.character = 'choose_two_of_three';
    target.character = 'choose_two_of_three';
    target.hp = 3;
    target.hand = hand.map(find);
    target.gear = barrel ? [find('barrel')] : [];
    const shot = find('shot');
    shooter.hand = [shot];
    game.phase = 'play';
    const [from, to] = [seats[shooter.seat]?.id ?? '', seats[target.seat]?.id ?? ''];
    const played = t.send(from, {
      type: 'game.action',
      action: { type: 'play', card: shot, target: target.seat },
    });
    expect(played.ok).toBe(true);
    return { ...t, from, to, clock: (id: string) => t.room.snapshotFor(id, t.now()).clock };
  }

  it('gives 5 seconds to answer a shot that nothing can stop', () => {
    const t = shotAt(300, ['mustang']);
    expect(t.clock(t.to)).toMatchObject({ leftMs: ANSWER_MS, totalMs: ANSWER_MS });
    // Nothing happens before the time is up.
    t.wait(ANSWER_MS);
    expect(t.room.tick(t.now())).toBe(false);
    t.next();
    expect(t.room.state.game?.pending).toBeNull();
  });

  it.each([45, 300] as const)('gives a whole turn of %i seconds to use a dodge', (seconds) => {
    const t = shotAt(seconds, ['dodge']);
    const ms = seconds * 1000;
    expect(t.clock(t.to)).toMatchObject({ leftMs: ms, totalMs: ms });
    t.wait(ms);
    expect(t.room.tick(t.now())).toBe(false);
    t.next();
    expect(t.room.state.game?.pending).toBeNull();
  });

  it('gives a whole turn to check a barrel, and 5 seconds after it if nothing else helps', () => {
    const t = shotAt(300, ['mustang'], true);
    expect(t.room.state.game?.pending?.kind).toBe('check');
    expect(t.clock(t.to)?.leftMs).toBe(300_000);
    // The barrel is open on the table, and so is its clock.
    expect(t.clock(t.from)?.leftMs).toBe(300_000);
    const { game } = t.room.state;
    // The next card is no heart.
    const spade = game?.cards.findIndex((c) => c.suit === 'S') ?? 0;
    game?.deck.push(spade);
    game?.deck.unshift(spade);
    const pending = game?.pending?.id ?? 0;
    t.send(t.to, { type: 'game.action', action: { type: 'check', pending } });
    expect(t.room.state.game?.pending?.kind).toBe('attack');
    // Their five seconds start once everybody has seen the card.
    expect(t.clock(t.to)?.leftMs).toBe(REVEAL_MS + ANSWER_MS);
  });

  it('lets the table see every move before a computer player makes the next one', () => {
    const t = setup([], 3);
    t.start();
    let moves = 0;
    for (let i = 0; i < 5_000 && !t.room.state.game?.result; i++) {
      const { botAt, clock } = t.room.state;
      const from = t.room.lastEvent;
      const before = t.now();
      t.next();
      const events = t.room.state.log.filter((l) => l.seq > from).map((l) => l.event);
      if (events.length === 0) continue;
      // The computer moves by itself, never because its time ran out.
      if (botAt !== null) {
        expect(clock?.endsAt ?? Infinity).toBeGreaterThan(botAt);
        expect(t.now()).toBeGreaterThan(before);
        moves++;
      }
      const next = t.room.state.botAt;
      if (next !== null) expect(next - t.now()).toBeGreaterThanOrEqual(watchMs(events) + 1_000);
    }
    expect(moves).toBeGreaterThan(20);
  });

  it('shows a shot as one beat and a checked card before its result', () => {
    const card = { id: 1, effect: 'shot', suit: 'S', rank: 7 } as const;
    const shot = beats([
      { type: 'played', seat: 0, card, target: 1 },
      { type: 'attacked', source: 0, target: 1, attack: 'shot' },
    ]);
    expect(shot).toHaveLength(1);
    const check = beats([
      { type: 'fate', seat: 1, test: 'barrel', cards: [card], good: false },
      { type: 'hit', seat: 1, source: 0, amount: 1 },
    ]);
    expect(check.map((b) => b.events[0]?.type)).toEqual(['fate', 'hit']);
    expect(check[0]?.ms).toBe(REVEAL_MS);
  });

  it('never tells the others how long somebody has to answer', () => {
    for (const hand of [['dodge'], ['mustang']] as CardEffect[][]) {
      const t = shotAt(300, hand);
      expect(t.clock(t.from)).toBeNull();
    }
  });

  it('shows no limit for an answer when the timer is off', () => {
    const t = shotAt(0, ['dodge']);
    expect(t.clock(t.to)).toBeNull();
    expect(t.room.nextWake()).toBe(t.now() + IDLE_TURN_MS);
    const helpless = shotAt(0, ['mustang']);
    expect(helpless.clock(helpless.to)?.leftMs).toBe(ANSWER_MS);
  });

  it('gives the shooter the rest of their turn back after a long answer', () => {
    const t = shotAt(300, ['dodge']);
    t.wait(200_000);
    const { game } = t.room.state;
    const pending = game?.pending?.id ?? 0;
    t.send(t.to, { type: 'game.action', action: { type: 'pass', pending } });
    expect(t.clock(t.from)?.leftMs).toBe(300_000);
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
    t.start(false);
    expect(t.room.snapshotFor('ann', t.now()).clock).toBeNull();
    // The table has seen the deal by the time everybody has read their role.
    t.wait(READING_MS / 2);
    for (const id of ['ann', 'ben', 'cy', 'di']) t.send(id, { type: 'game.read' });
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
