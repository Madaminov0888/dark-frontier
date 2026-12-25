import { basePack, inOrder, isReady, playerLimits, rulesFor } from '@dark-frontier/game-content';
import {
  actingSeat,
  applyAction,
  canDefend,
  chooseBotAction,
  chooseBotRescue,
  concede,
  createGame,
  DUEL_PLAYERS,
  eventFor,
  RuleError,
  timeoutAction,
  viewFor,
  type GameAction,
  type GameEvent,
  type GameState,
  type Random,
} from '@dark-frontier/game-domain';
import type {
  ChatLine,
  ClientMessage,
  Clock,
  LoggedEvent,
  Person,
  RoomError,
  RoomSettings,
  Snapshot,
} from '@dark-frontier/shared-contracts';
import { revealMs, watchMs } from './pace';

/** Time to answer a shot with nothing to stop it. Anyone who can stop it has as long as for a turn. */
export const ANSWER_MS = 5_000;
/** Hidden extra time that covers a slow network. */
const GRACE_MS = 700;
/** Time to tap the deck for anything but a barrel. Then the card turns over by itself. */
export const CHECK_MS = 6_000;
export const CHOICE_MS = 20_000;
/** A ghost has less time, because everybody else waits between two turns. */
export const HAUNT_MS = 12_000;
/** A player who loses their connection gets this long before the computer plays for them. */
export const COVER_AFTER_MS = 20_000;
/** A host who is gone this long hands over the room. Long enough to send friends an invite. */
export const HOST_AWAY_MS = 60_000;
/** With the turn timer off, nobody can hold up other people for longer than this. */
export const IDLE_TURN_MS = 10 * 60_000;
/** At the start nobody's clock runs, and no computer player moves, while people read their role. */
export const READING_MS = 20_000;
/** Turns in a row that may run out without a move before the person loses their seat. */
export const MISSED_LIMIT = 2;
export const EXPIRE_MS = 2 * 60 * 60 * 1000;
const MAX_CHAT = 40;
const MAX_LOG = 60;
const MAX_WATCHERS = 12;
const BOT_NAMES = ['Cole', 'Ida', 'Rex', 'Vera', 'Otto', 'Pearl', 'Hank', 'June'];

interface Member extends Person {
  bot: boolean;
  ready: boolean;
  /** When the last connection closed, or `null` while connected. */
  awaySince: number | null;
  /** Left during a match. The computer keeps the seat until the match ends. */
  left: boolean;
  /** Turns in a row that ran out without a move. At the limit the person loses the seat. */
  missed: number;
  /** Duels won since both people sat down. */
  wins: number;
}

/** Somebody without a seat. */
interface Watcher extends Person {
  awaySince: number | null;
}

/** Plain data, so a server can store it and carry on after a restart. */
export interface RoomState {
  code: string;
  hostId: string;
  settings: RoomSettings;
  /** In the order they sat down, which is also the order in which they become host. */
  members: Member[];
  watchers: Watcher[];
  chat: ChatLine[];
  nextId: number;
  match: number;
  /** Who started the last duel. The other one starts the next. */
  opener: string | null;
  seats: { id: string; name: string }[];
  game: GameState | null;
  log: { seq: number; round: number; event: GameEvent }[];
  clock: { key: string; endsAt: number; totalMs: number } | null;
  /** Time left of a turn that is waiting for somebody else's answer. */
  turnLeft: { key: string; ms: number } | null;
  /**
   * The start of a match, while `ids` still read their role. `seenAt` is when the table has seen
   * everything that happened so far.
   */
  reading: { ids: string[]; until: number; seenAt: number } | null;
  /** The turn in which its player last moved, and the last turn that counted as missed. */
  movedIn: string | null;
  missedIn: string | null;
  /** Who watched the last match to its end, and so may see its result. */
  audience: string[];
  botAt: number | null;
  activeAt: number;
}

export type Outcome = { ok: true } | { ok: false; code: RoomError };
const OK: Outcome = { ok: true };
const no = (code: RoomError): Outcome => ({ ok: false, code });

/**
 * One room: who sits in it, its match, its clock and its computer players. It has no sockets, timers
 * or storage. The caller passes in the time, calls `tick` at `nextWake`, and sends out snapshots.
 */
export class Room {
  constructor(
    readonly state: RoomState,
    private readonly random: Random,
  ) {
    // A room that was stored before there were modes and expansions.
    const old: Partial<RoomSettings> = state.settings;
    old.mode ??= 'classic';
    old.packs ??= [];
    for (const m of state.members as (Omit<Member, 'wins'> & { wins?: number })[]) m.wins ??= 0;
    (state as Partial<RoomState>).opener ??= null;
    (state as Partial<RoomState>).reading ??= null;
    const game: Partial<GameState> | null = state.game;
    if (game && !(game.mode && game.events && game.order && game.later)) state.game = null;
  }

  static create(
    code: string,
    host: Person,
    now: number,
    random: Random,
    maxPlayers = basePack.rules.maxPlayers,
  ) {
    const room = new Room(
      {
        code,
        hostId: host.id,
        settings: { turnSeconds: 45, maxPlayers, packs: [], mode: 'classic' },
        members: [],
        watchers: [],
        chat: [],
        nextId: 1,
        match: 0,
        opener: null,
        seats: [],
        game: null,
        log: [],
        clock: null,
        turnLeft: null,
        reading: null,
        movedIn: null,
        missedIn: null,
        audience: [],
        botAt: null,
        activeAt: now,
      },
      random,
    );
    room.join(host, now);
    return room;
  }

  private get playing(): boolean {
    return this.state.game !== null && this.state.game.result === null;
  }

  private get duel(): boolean {
    return this.state.settings.maxPlayers === DUEL_PLAYERS;
  }

  private member(id: string): Member | undefined {
    return this.state.members.find((m) => m.id === id);
  }

  /** The person's own seat, unless the computer has taken it over for good. */
  private seated(id: string): Member | undefined {
    const m = this.member(id);
    return m?.left ? undefined : m;
  }

  /** Whether the person lost their seat because they did not play. */
  missedOut(id: string): boolean {
    const m = this.member(id);
    return m !== undefined && !this.watcher(id) && m.left && m.missed >= MISSED_LIMIT;
  }

  private watcher(id: string): Watcher | undefined {
    return this.state.watchers.find((w) => w.id === id);
  }

  has(id: string): boolean {
    return this.seated(id) !== undefined || this.watcher(id) !== undefined;
  }

  /** People who are here now, with or without a seat, other than `id`. */
  private othersHere(id: string): boolean {
    const { members, watchers } = this.state;
    return (
      members.some((m) => !m.bot && !m.left && m.awaySince === null && m.id !== id) ||
      watchers.some((w) => w.awaySince === null && w.id !== id)
    );
  }

  /**
   * Sits down, or comes back to a seat. During a match, and while every seat is taken, newcomers
   * watch instead.
   */
  join(user: Person, now: number): Outcome {
    const { state } = this;
    const { id, name, photo } = user;
    state.activeAt = now;
    const known = this.watcher(id) ?? this.member(id);
    if (known && !this.missedOut(id)) {
      if ('left' in known && known.left) {
        known.left = false;
        this.note('is back.', user);
      }
      Object.assign(known, { name, photo, awaySince: null });
    } else if (!this.playing && state.members.length < state.settings.maxPlayers) {
      this.sit(user);
      this.note('joined the room.', user);
    } else {
      if (state.watchers.length >= MAX_WATCHERS) return no('room_full');
      state.watchers.push({ id, name, photo, awaySince: null });
      this.note('came to watch.', user);
    }
    this.schedule(now);
    return OK;
  }

  private sit({ id, name, photo }: Person, bot = false): void {
    // Duels are counted between the same two people.
    for (const m of this.state.members) m.wins = 0;
    this.state.opener = null;
    this.state.members.push({
      id,
      name,
      photo,
      bot,
      ready: bot,
      awaySince: null,
      left: false,
      missed: 0,
      wins: 0,
    });
  }

  /** The person's last connection closed. */
  disconnect(id: string, now: number): void {
    const who = this.seated(id) ?? this.watcher(id);
    if (!who) return;
    who.awaySince = now;
    this.schedule(now);
  }

  private remove(m: Member, now: number): void {
    const { state } = this;
    if (this.playing && !m.bot) {
      m.left = true;
      this.doneReading(m.id, now);
      if (this.duel) {
        this.giveUp(m, now);
        return;
      }
      m.awaySince ??= now;
    } else {
      state.members = state.members.filter((o) => o !== m);
    }
    this.schedule(now);
  }

  /** Nobody wants to finish a duel against an empty chair, so the other one wins it. */
  private giveUp(m: Member, now: number): void {
    const { game, seats } = this.state;
    const seat = seats.findIndex((s) => s.id === m.id);
    if (!game || seat < 0) return;
    const step = concede(game, seat, this.random);
    this.advance(step.state, step.events, now);
  }

  /** Whether the host has left, or has been gone for too long. */
  private hostGone(now: number): boolean {
    const host = this.seated(this.state.hostId);
    return !host || (host.awaySince !== null && now - host.awaySince >= HOST_AWAY_MS);
  }

  private nextHost(): Member | undefined {
    const people = this.state.members.filter(
      (m) => !m.bot && !m.left && m.id !== this.state.hostId,
    );
    // Somebody who is away can only take over from a host who has really left.
    return (
      people.find((m) => m.awaySince === null) ??
      (this.seated(this.state.hostId) ? undefined : people[0])
    );
  }

  /**
   * Keeps the people in order: drops watchers who are gone, fills free seats between matches, and
   * passes the room on when its host is gone.
   */
  private tidy(now: number): boolean {
    const { state } = this;
    const before = state.nextId;
    const count = state.watchers.length;
    state.watchers = state.watchers.filter(
      (w) => w.awaySince === null || now - w.awaySince < COVER_AFTER_MS,
    );
    while (!this.playing && state.members.length < state.settings.maxPlayers) {
      const next = state.watchers.find((w) => w.awaySince === null);
      if (!next) break;
      state.watchers = state.watchers.filter((w) => w !== next);
      this.sit(next);
      this.note('took a free seat.', next);
    }
    const heir = this.hostGone(now) ? this.nextHost() : undefined;
    if (heir) {
      state.hostId = heir.id;
      this.note('is the host now.', heir);
    }
    return state.nextId !== before || state.watchers.length !== count;
  }

  handle(id: string, message: ClientMessage, now: number): Outcome {
    const { state } = this;
    const m = this.seated(id);
    if (!m) return this.handleWatcher(id, message, now);
    state.activeAt = now;
    const hostOnly = ['room.settings', 'room.addBot', 'room.remove', 'room.start'].includes(
      message.type,
    );
    if (hostOnly && state.hostId !== id) return no('not_host');
    if (hostOnly && this.playing) return no('game_running');

    switch (message.type) {
      case 'room.ready':
        if (this.playing) return no('game_running');
        m.ready = message.ready;
        return this.startDuel(now);
      case 'room.settings':
        return this.change(message.settings, now);
      case 'room.addBot': {
        if (state.members.length >= state.settings.maxPlayers) return no('room_full');
        const name = BOT_NAMES.find((n) => !state.members.some((o) => o.name === n)) ?? 'Stranger';
        this.sit({ id: `bot-${String(state.nextId++)}`, name, photo: null }, true);
        return this.startDuel(now);
      }
      case 'room.remove': {
        const other = this.member(message.memberId);
        if (!other || other === m) return no('bad_message');
        this.note('was removed by the host.', other);
        this.remove(other, now);
        return OK;
      }
      case 'room.leave':
        this.note('left the room.', m);
        this.remove(m, now);
        return OK;
      case 'chat.send':
        this.say(m.id, m.name, message.text);
        return OK;
      case 'room.start':
        return this.start(now);
      case 'game.read':
        this.doneReading(id, now);
        return OK;
      case 'game.action': {
        const seat = state.seats.findIndex((s) => s.id === id);
        if (!state.game || seat < 0) return no('illegal_action');
        const turn = this.turnKey(state.game);
        const outcome = this.act(seat, message.action, now);
        if (outcome.ok) {
          m.missed = 0;
          if (seat === turn.seat) state.movedIn = turn.key;
        }
        return outcome;
      }
    }
  }

  /** Switching an expansion off can lower the number of seats, but never below the people here. */
  private change(settings: RoomSettings, now: number): Outcome {
    const { state } = this;
    const packs = inOrder(settings.packs).filter(isReady);
    const { min, max } = playerLimits(packs, settings.mode, settings.maxPlayers);
    const maxPlayers = Math.min(Math.max(settings.maxPlayers, min), max);
    if (maxPlayers < state.members.filter((m) => !m.bot).length) return no('room_full');
    // Computer players make room, the last one first.
    while (state.members.length > maxPlayers)
      state.members.splice(
        state.members.findLastIndex((m) => m.bot),
        1,
      );
    state.settings = { ...settings, packs, maxPlayers };
    for (const o of state.members) o.ready = o.bot;
    this.say(null, 'Room', 'The setup changed. Ready up again.');
    this.schedule(now);
    return OK;
  }

  private handleWatcher(id: string, message: ClientMessage, now: number): Outcome {
    const { state } = this;
    const w = this.watcher(id);
    if (!w) return no('bad_message');
    state.activeAt = now;
    switch (message.type) {
      case 'chat.send':
        this.say(w.id, w.name, message.text);
        return OK;
      case 'room.leave':
        state.watchers = state.watchers.filter((o) => o !== w);
        this.note('stopped watching.', w);
        return OK;
      default:
        return no('watching');
    }
  }

  /** Tells the room what happened to somebody. */
  private note(what: string, { id, name, photo }: Person): void {
    this.say(null, 'Room', `${name} ${what}`, { id, name, photo });
  }

  private say(by: string | null, name: string, text: string, about: Person | null = null): void {
    this.state.chat.push({ id: this.state.nextId++, by, name, text, about });
    this.state.chat = this.state.chat.slice(-MAX_CHAT);
  }

  // Matches

  /** Two people only need to be ready. A full table waits for its host. */
  private startDuel(now: number): Outcome {
    const { members } = this.state;
    const both = members.length === DUEL_PLAYERS && members.every((m) => m.ready);
    return this.duel && both ? this.start(now) : OK;
  }

  private start(now: number): Outcome {
    const { state } = this;
    const { packs, mode, maxPlayers } = state.settings;
    const rules = rulesFor(packs, mode, maxPlayers);
    if (state.members.length < rules.minPlayers) return no('not_enough_players');
    if (state.members.some((m) => !m.ready)) return no('not_ready');

    // Seats are drawn by lot. The browser turns the table so everyone sits at the bottom.
    const seats = state.members.map(({ id, name }) => ({ id, name, order: this.random() }));
    state.seats = seats.sort((a, b) => a.order - b.order).map(({ id, name }) => ({ id, name }));
    state.match++;
    state.log = [];
    state.turnLeft = null;
    state.movedIn = null;
    state.missedIn = null;
    state.audience = [];
    for (const m of state.members) m.missed = 0;
    const last = this.duel ? state.seats.findIndex((s) => s.id === state.opener) : -1;
    const step = createGame(
      rules,
      state.seats.length,
      this.random,
      last < 0 ? undefined : (last + 1) % state.seats.length,
    );
    state.opener = state.seats[step.state.turn]?.id ?? null;
    const ids = state.members.filter((m) => !this.covered(m, now)).map((m) => m.id);
    state.reading = ids.length > 0 ? { ids, until: now + READING_MS, seenAt: now } : null;
    this.advance(step.state, step.events, now);
    return OK;
  }

  /** Once the last person has read their role, everything that waited for them moves up. */
  private doneReading(id: string, now: number): void {
    const { state } = this;
    const { reading } = state;
    if (!reading) return;
    reading.ids = reading.ids.filter((other) => other !== id);
    if (reading.ids.length > 0) return;
    state.reading = null;
    const early = reading.until - Math.max(now, reading.seenAt);
    if (early <= 0) return;
    if (state.clock) state.clock.endsAt -= early;
    if (state.botAt !== null) state.botAt -= early;
  }

  private act(seat: number, action: GameAction, now: number): Outcome {
    const { game } = this.state;
    if (!game) return no('illegal_action');
    if (action.type === 'pass' && this.rescue(game, action.pending, now)) return OK;
    try {
      const step = applyAction(game, seat, action, this.random);
      this.advance(step.state, step.events, now);
      return OK;
    } catch (error) {
      if (error instanceof RuleError) return no('illegal_action');
      throw error;
    }
  }

  /** Computer players may step in right before somebody takes a hit. */
  private rescue(game: GameState, pending: number, now: number): boolean {
    if (game.pending?.id !== pending) return false;
    for (const [seat, { id }] of this.state.seats.entries()) {
      const m = this.member(id);
      const action = m && this.covered(m, now) ? chooseBotRescue(viewFor(game, seat)) : null;
      if (action && this.act(seat, action, now).ok) return true;
    }
    return false;
  }

  private advance(game: GameState, events: GameEvent[], now: number): void {
    const { state } = this;
    state.game = game;
    for (const event of events) state.log.push({ seq: state.nextId++, round: game.round, event });
    state.log = state.log.slice(-MAX_LOG);
    state.botAt = null;
    if (game.result) {
      if (this.duel)
        for (const seat of game.result.winners) {
          const winner = this.member(state.seats[seat]?.id ?? '');
          if (winner) winner.wins++;
        }
      state.members = state.members.filter((m) => !m.left);
      for (const m of state.members) {
        m.ready = m.bot;
        m.missed = 0;
      }
      state.audience = state.watchers.map((w) => w.id);
    }
    this.schedule(now, events);
  }

  // Time

  private turnKey({ round, turn, encore }: GameState): { seat: number; key: string } {
    return {
      seat: turn,
      key: `turn-${String(this.state.match)}-${String(round)}-${String(turn)}${encore ? '-again' : ''}`,
    };
  }

  private actor(): Member | undefined {
    const { game, seats } = this.state;
    const seat = game && actingSeat(game);
    return seat === null ? undefined : this.member(seats[seat]?.id ?? '');
  }

  private covered(m: Member, now: number): boolean {
    return m.bot || m.left || (m.awaySince !== null && now - m.awaySince >= COVER_AFTER_MS);
  }

  /**
   * Works out when the current wait ends and when a computer player should move. Returns whether
   * anybody's place in the room changed. `events` is what the table has yet to see.
   */
  private schedule(now: number, events: GameEvent[] = []): boolean {
    const { state } = this;
    const changed = this.tidy(now);
    const { game } = state;
    const actor = this.actor();
    if (!game || !actor) {
      state.clock = null;
      state.botAt = null;
      return changed;
    }

    const { reading } = state;
    if (reading && events.length > 0)
      reading.seenAt = Math.max(reading.seenAt, now + watchMs(events));
    const held = reading && now < reading.until ? Math.max(reading.until, reading.seenAt) : now;

    const w = game.pending;
    const { key: turnKey } = this.turnKey(game);
    const key = w ? `wait-${String(state.match)}-${String(w.id)}` : turnKey;
    if (state.clock?.key !== key) {
      // Nobody's time runs while a checked card turns over.
      const start = Math.max(held, now + revealMs(events));
      // A turn's own clock stops while somebody else is answering.
      if (state.clock?.key === turnKey)
        state.turnLeft = { key: turnKey, ms: state.clock.endsAt - now };
      if (w && !canDefend(game)) {
        const answer = w.kind === 'attack' || w.kind === 'duel' || w.kind === 'roulette';
        const totalMs = answer
          ? ANSWER_MS
          : w.kind === 'check'
            ? CHECK_MS
            : w.kind === 'haunt'
              ? HAUNT_MS
              : CHOICE_MS;
        const grace = answer || w.kind === 'check' ? GRACE_MS : 0;
        state.clock = { key, endsAt: start + totalMs + grace, totalMs };
      } else if (state.settings.turnSeconds === 0) {
        const waiting = !actor.bot && this.othersHere(actor.id);
        state.clock = waiting ? { key, endsAt: held + IDLE_TURN_MS, totalMs: IDLE_TURN_MS } : null;
      } else {
        const totalMs = state.settings.turnSeconds * 1000;
        const kept =
          state.turnLeft?.key === key
            ? Math.min(Math.max(state.turnLeft.ms, 5_000), totalMs)
            : null;
        state.clock = {
          key,
          endsAt: start + (w ? totalMs + GRACE_MS : (kept ?? totalMs)),
          totalMs,
        };
      }
    }

    if (!this.covered(actor, now)) state.botAt = null;
    else state.botAt ??= Math.max(held, now + watchMs(events)) + this.botPause(game);
    // A calm computer player is never cut off by the clock.
    if (state.clock && state.botAt !== null)
      state.clock.endsAt = Math.max(state.clock.endsAt, state.botAt + 1);
    return changed;
  }

  /**
   * How long a computer player thinks, once the table has seen what happened before. An answer to a
   * shot takes the same time whether or not they can stop it.
   */
  private botPause(game: GameState): number {
    const between = (from: number, to: number) => from + this.random() * (to - from);
    const kind = game.pending?.kind;
    if (kind === 'attack' || kind === 'duel' || kind === 'roulette' || kind === 'dying')
      return between(2_000, 4_500);
    // Two or three heartbeats.
    if (kind === 'check') return between(2_400, 3_600);
    if (kind) return between(1_800, 3_200);
    return game.phase === 'draw' ? between(1_000, 1_800) : between(1_800, 3_800);
  }

  /** When `tick` is next needed. */
  nextWake(): number {
    const { state } = this;
    const times = [state.activeAt + EXPIRE_MS];
    if (state.clock) times.push(state.clock.endsAt);
    if (state.botAt !== null) times.push(state.botAt);
    const actor = this.actor();
    if (actor && state.botAt === null && actor.awaySince !== null)
      times.push(actor.awaySince + COVER_AFTER_MS);
    for (const w of state.watchers)
      if (w.awaySince !== null) times.push(w.awaySince + COVER_AFTER_MS);
    const host = this.seated(state.hostId);
    if (host && host.awaySince !== null && this.nextHost())
      times.push(host.awaySince + HOST_AWAY_MS);
    return Math.min(...times);
  }

  expired(now: number): boolean {
    return now >= this.state.activeAt + EXPIRE_MS;
  }

  /** Lets time pass. Returns whether anything changed. */
  tick(now: number): boolean {
    const { state } = this;
    const changed = this.schedule(now);
    const { game } = state;
    const seat = game && actingSeat(game);
    if (!game || seat === null) return changed;

    if (state.botAt !== null && now >= state.botAt) {
      if (this.countMissed(game, now)) return true;
      const action = chooseBotAction(viewFor(game, seat), this.random);
      if (action && this.act(seat, action, now).ok) return true;
      // A computer player must never hold up a match, so fall back to the plain timeout move.
      return this.timeout(game, now);
    }
    if (state.clock && now >= state.clock.endsAt) return this.timeout(game, now);
    return changed;
  }

  /**
   * Counts a turn that passes without a move from its own player, once. Answers to a shot never
   * count, or everyone could tell who let one through. Nobody loses a seat when no other person is
   * here to wait for them. Returns whether that ended the match, as it does in a duel.
   */
  private countMissed(game: GameState, now: number): boolean {
    const { state } = this;
    const { key } = this.turnKey(game);
    const m = this.actor();
    if (!m || m.bot || m.left || game.pending || !this.othersHere(m.id)) return false;
    if (state.movedIn === key || state.missedIn === key) return false;
    state.missedIn = key;
    m.missed++;
    if (m.missed < MISSED_LIMIT) {
      this.note('missed a turn.', m);
      return false;
    }
    if (this.duel) {
      this.note(`missed ${String(MISSED_LIMIT)} turns and gave up the duel.`, m);
      this.giveUp(m, now);
      return true;
    }
    // The computer finishes the hand, so the match stays fair for everyone else.
    m.left = true;
    this.note(`missed ${String(MISSED_LIMIT)} turns and was removed.`, m);
    return false;
  }

  private timeout(game: GameState, now: number): boolean {
    if (this.countMissed(game, now)) return true;
    const late = timeoutAction(game, this.random);
    return late !== null && this.act(late.seat, late.action, now).ok;
  }

  // What each person sees

  /** Everything `id` may know. `after` is the last event they already have. */
  snapshotFor(id: string, now: number, after = 0): Snapshot {
    const { state } = this;
    const { game } = state;
    const own = this.seated(id) ? state.seats.findIndex((s) => s.id === id) : -1;
    const seat = own < 0 ? null : own;
    // The long limit behind a timer that is off is not on show.
    const quiet = state.clock?.totalMs === IDLE_TURN_MS;
    // How long somebody has to answer would tell the others whether they hold a card that helps.
    const wait = game?.pending;
    const secret =
      (wait?.kind === 'attack' ||
        wait?.kind === 'duel' ||
        wait?.kind === 'roulette' ||
        wait?.kind === 'dying') &&
      wait.target !== seat;
    const clock: Clock | null =
      !state.clock || quiet || secret
        ? null
        : {
            key: state.clock.key,
            leftMs: Math.max(
              0,
              Math.round(state.clock.endsAt - now) -
                (state.clock.key.startsWith('wait') ? GRACE_MS : 0),
            ),
            totalMs: state.clock.totalMs,
          };
    const shown = game !== null && (seat !== null || this.playing || state.audience.includes(id));
    const events: LoggedEvent[] = shown
      ? state.log
          .filter((l) => l.seq > after)
          .map((l) => ({ ...l, event: eventFor(l.event, seat) }))
      : [];
    return {
      type: 'room.snapshot',
      room: {
        code: state.code,
        hostId: state.hostId,
        you: id,
        settings: state.settings,
        members: state.members.map((m) => ({
          id: m.id,
          name: m.name,
          photo: m.photo,
          bot: m.bot,
          ready: m.ready,
          connected: m.bot || (m.awaySince === null && !m.left),
          covered: !m.bot && this.covered(m, now),
          missed: m.missed,
          wins: m.wins,
        })),
        watchers: state.watchers.map(({ id, name, photo }) => ({ id, name, photo })),
        chat: state.chat,
        match: state.match,
      },
      game: shown ? { view: viewFor(game, seat), seats: state.seats } : null,
      clock,
      events,
    };
  }

  get lastEvent(): number {
    return this.state.log.at(-1)?.seq ?? 0;
  }
}
