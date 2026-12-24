import {
  roomResponseSchema,
  serverMessageSchema,
  sessionResponseSchema,
  SOCKET_PROTOCOL,
  type ServerMessage,
  type Snapshot,
} from '@dark-frontier/shared-contracts';
import type { RoomState } from '@dark-frontier/game-room';
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

const api = (path: string, init?: RequestInit) =>
  exports.default.fetch(new Request(`https://example.com/api${path}`, init));

async function signIn(guestName: string) {
  const response = await api('/session', { method: 'POST', body: JSON.stringify({ guestName }) });
  return sessionResponseSchema.parse(await response.json());
}

/** A player's phone: keeps the last snapshot and everything that arrived. */
class Phone {
  readonly received: ServerMessage[] = [];
  private constructor(private readonly socket: WebSocket) {
    socket.addEventListener('message', ({ data }) => {
      this.received.push(serverMessageSchema.parse(JSON.parse(String(data))));
    });
    socket.accept();
  }

  static async connect(code: string, token: string): Promise<Phone> {
    const response = await api(`/rooms/${code}/socket`, {
      headers: { upgrade: 'websocket', 'sec-websocket-protocol': `${SOCKET_PROTOCOL}, ${token}` },
    });
    if (!response.webSocket) throw new Error(`No socket: ${String(response.status)}`);
    return new Phone(response.webSocket);
  }

  send(message: object): void {
    this.socket.send(JSON.stringify({ requestId: crypto.randomUUID(), ...message }));
  }

  close(): void {
    this.socket.close();
  }

  get last(): Snapshot {
    const last = this.received.filter((m) => m.type === 'room.snapshot').at(-1);
    if (!last) throw new Error('No snapshot yet');
    return last;
  }

  async until(done: (phone: this) => boolean): Promise<void> {
    await expect.poll(() => this.received.length > 0 && done(this), { timeout: 3_000 }).toBe(true);
  }
}

async function openRoom(names: string[]) {
  const people = await Promise.all(names.map(signIn));
  const response = await api('/rooms', {
    method: 'POST',
    headers: { authorization: `Bearer ${people[0]?.token ?? ''}` },
  });
  const { code } = roomResponseSchema.parse(await response.json());
  const phones: Phone[] = [];
  for (const { token } of people) phones.push(await Phone.connect(code, token));
  return { code, people, phones };
}

async function startedRoom() {
  const table = await openRoom(['Ann', 'Ben', 'Cy', 'Di']);
  for (const phone of table.phones) phone.send({ type: 'room.ready', ready: true });
  const host = table.phones[0];
  if (!host) throw new Error('No host');
  await host.until((p) => p.last.room.members.filter((m) => m.ready).length === 4);
  host.send({ type: 'room.start' });
  for (const phone of table.phones) await phone.until((p) => p.last.game !== null);
  return { ...table, host };
}

describe('joining a room', () => {
  it('seats several phones with one code', async () => {
    const { phones } = await openRoom(['Ann', 'Ben', 'Cy']);
    for (const phone of phones) await phone.until((p) => p.last.room.members.length === 3);
    expect(phones[1]?.last.room.members.map((m) => m.name)).toEqual(['Ann', 'Ben', 'Cy']);
  });

  it('refuses unknown rooms and people without a session', async () => {
    expect((await api('/rooms/ZZZZ')).status).toBe(404);
    expect((await api('/rooms', { method: 'POST' })).status).toBe(401);
    const { code } = await openRoom(['Ann']);
    expect((await api(`/rooms/${code}`)).status).toBe(200);
    await expect(Phone.connect(code, 'forged.token')).rejects.toThrow('401');
  });

  it('lets only the host start, and only when everyone is ready', async () => {
    const { phones } = await openRoom(['Ann', 'Ben', 'Cy', 'Di']);
    const [host, guest] = phones;
    guest?.send({ type: 'room.start' });
    host?.send({ type: 'room.start' });
    const code = (p: Phone | undefined) => p?.received.find((m) => m.type === 'rejected')?.code;
    await expect.poll(() => [code(guest), code(host)]).toEqual(['not_host', 'not_ready']);
  });
});

describe('playing a match', () => {
  it('deals each phone its own hand and hides the rest', async () => {
    const { phones } = await startedRoom();
    const views = phones.map((p) => p.last.game?.view);
    expect(new Set(views.map((v) => v?.you)).size).toBe(4);
    const hands = views.flatMap((v) => v?.hand.map((c) => c.id) ?? []);
    expect(new Set(hands).size).toBe(hands.length);
    for (const view of views) {
      const known = view?.players.filter((p) => p.role !== null).map((p) => p.seat);
      expect(known?.length).toBe(view?.players[view.you ?? -1]?.role === 'sheriff' ? 1 : 2);
    }
  });

  it('accepts the sheriff\u2019s draw, shows it to all, and refuses everyone else', async () => {
    const { phones } = await startedRoom();
    const view = (p: Phone) => p.last.game?.view;
    const sheriff = phones.find((p) => view(p)?.turn === view(p)?.you);
    const other = phones.find((p) => p !== sheriff);
    if (!sheriff || !other) throw new Error('No players');
    other.send({ type: 'game.action', action: { type: 'draw', from: 'deck' } });
    await other.until((p) => p.received.some((m) => m.type === 'rejected'));

    const before = view(sheriff)?.hand.length ?? 0;
    sheriff.send({ type: 'game.action', action: { type: 'draw', from: 'deck' } });
    // Characters are dealt at random, and one of them first chooses from three cards.
    const drawn = (p: Phone) => p.last.events.find(({ event }) => event.type === 'drew')?.event;
    await other.until((p) => drawn(p) !== undefined || view(p)?.pending?.kind === 'keep');
    const seen = drawn(other);
    const cards = seen?.type === 'drew' ? seen.cards : view(other)?.pending?.cards;
    expect(cards?.every((card) => card === null)).toBe(true);
    await sheriff.until(
      (p) => (view(p)?.hand.length ?? 0) >= before + 2 || view(p)?.pending !== null,
    );
  });

  it('gives a returning player the same seat and hand', async () => {
    const { code, people, phones } = await startedRoom();
    const phone = phones[2];
    const token = people[2]?.token;
    if (!phone || !token) throw new Error('No player');
    const hand = phone.last.game?.view.hand;
    phone.close();
    await phones[0]?.until((p) => p.last.room.members.some((m) => !m.connected));
    const again = await Phone.connect(code, token);
    await again.until((p) => p.last.game !== null);
    expect(again.last.game?.view.hand).toEqual(hand);
    expect(again.last.events.length).toBeGreaterThan(0);
  });

  it('lets a latecomer watch without a hand, and tells the others', async () => {
    const { code, host } = await startedRoom();
    const { token } = await signIn('Late');
    const late = await Phone.connect(code, token);
    await late.until((p) => p.last.game !== null);
    expect(late.last.game?.view).toMatchObject({ you: null, hand: [] });
    await host.until((p) => p.last.room.watchers.length === 1);
    expect(host.last.room.chat.at(-1)?.about?.name).toBe('Late');
    late.send({ type: 'game.action', action: { type: 'draw', from: 'deck' } });
    await late.until((p) => p.received.some((m) => m.type === 'rejected'));
  });

  it('makes the second person host when the first one leaves', async () => {
    const { people, phones } = await openRoom(['Ann', 'Ben', 'Cy']);
    phones[0]?.send({ type: 'room.leave' });
    await phones[2]?.until((p) => p.last.room.members.length === 2);
    expect(phones[2]?.last.room.hostId).toBe(people[1]?.userId);
  });

  it('takes the seat of someone who missed two turns, and lets them back in to watch', async () => {
    const { code, people, phones } = await startedRoom();
    const turnOf = (p: Phone) => p.last.game?.view.players[p.last.game.view.turn]?.seat;
    const index = phones.findIndex((p) => p.last.game?.view.you === turnOf(p));
    const [phone, person] = [phones[index], people[index]];
    if (!phone || !person) throw new Error('No player');
    // Skip ahead to the end of a second turn without a move.
    await runInDurableObject(env.ROOMS.getByName(code), (instance) => {
      const { state } = (instance as unknown as { room: { state: RoomState } }).room;
      for (const m of state.members) m.missed = 1;
      if (state.game) state.game.pending = null;
      state.clock = { key: `turn-1-1-${String(state.game?.turn)}`, endsAt: 0, totalMs: 45_000 };
    });
    await runDurableObjectAlarm(env.ROOMS.getByName(code));
    await phone.until((p) => p.received.some((m) => m.type === 'closed' && m.reason === 'missed'));
    const again = await Phone.connect(code, person.token);
    await again.until((p) => p.last.game !== null);
    expect(again.last.game?.view.you).toBeNull();
  });

  it('keeps a timer running for the match', async () => {
    const { code } = await startedRoom();
    expect(await runDurableObjectAlarm(env.ROOMS.getByName(code))).toBe(true);
  });
});
