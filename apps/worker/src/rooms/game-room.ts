import { Room, type RoomState } from '@dark-frontier/game-room';
import {
  clientMessageSchema,
  personSchema,
  SOCKET_PROTOCOL,
  type RoomError,
  type ServerMessage,
} from '@dark-frontier/shared-contracts';
import { DurableObject } from 'cloudflare:workers';
import type { Identity } from '../auth/telegram';

/** Kept with each socket, so it survives while the object sleeps. */
interface Attachment {
  userId: string;
  /** The last game event this socket has received. */
  after: number;
}

const MAX_MESSAGE_LENGTH = 4_096;
const BURST = 20;
const BURST_MS = 4_000;

/** Whole numbers from the platform's secure generator, scaled to 0 up to 1. */
const secureRandom = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;

/**
 * Hosts one room. It stores the room, carries messages and wakes it up on time. The rules are in
 * `game-domain` and the room's behavior is in `game-room`.
 */
export class GameRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private readonly recent = new Map<WebSocket, number[]>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<RoomState>('room');
      if (stored) this.room = new Room(stored, secureRandom);
    });
  }

  /** Returns `false` when the code is taken. */
  async open(code: string, host: Identity, seats?: number): Promise<boolean> {
    if (this.room) return false;
    this.room = Room.create(code, host, Date.now(), secureRandom, seats);
    // Nobody is connected yet. The host's socket arrives next.
    this.room.disconnect(host.id, Date.now());
    await this.save();
    return true;
  }

  exists(): boolean {
    return this.room !== null;
  }

  /** How many can sit down here, or `null` when there is no room. */
  seats(): number | null {
    return this.room?.state.settings.maxPlayers ?? null;
  }

  /** Opens a socket for a user the Worker has already identified. */
  override async fetch(request: Request): Promise<Response> {
    const { room } = this;
    if (!room) return Response.json({ error: 'no_room' }, { status: 404 });
    const user = personSchema.parse(
      JSON.parse(decodeURIComponent(request.headers.get('x-user') ?? '')),
    );
    const joined = room.join(user, Date.now());
    if (!joined.ok) return Response.json({ error: joined.code }, { status: 409 });

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [user.id]);
    server.serializeAttachment({ userId: user.id, after: 0 } satisfies Attachment);
    await this.publish();
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'sec-websocket-protocol': SOCKET_PROTOCOL },
    });
  }

  override async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const { room } = this;
    if (!room) {
      socket.close(1011, 'No room');
      return;
    }
    const { userId } = socket.deserializeAttachment() as Attachment;
    const text = typeof data === 'string' && data.length <= MAX_MESSAGE_LENGTH ? data : '';
    const parsed = clientMessageSchema.safeParse(parseJson(text));
    if (!parsed.success) {
      this.reject(socket, '', 'bad_message');
      return;
    }
    const message = parsed.data;
    if (this.isTooFast(socket)) {
      this.reject(socket, message.requestId, 'too_fast');
      return;
    }

    const outcome = room.handle(userId, message, Date.now());
    if (!outcome.ok) {
      this.reject(socket, message.requestId, outcome.code);
      return;
    }
    if (message.type === 'room.leave') this.dismiss(userId, 'left');
    if (message.type === 'room.remove') this.dismiss(message.memberId, 'removed');
    await this.publish();
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    await this.gone(socket);
  }

  override async webSocketError(socket: WebSocket): Promise<void> {
    await this.gone(socket);
  }

  override async alarm(): Promise<void> {
    const { room } = this;
    if (!room) return;
    const now = Date.now();
    if (room.expired(now)) {
      for (const socket of this.ctx.getWebSockets()) socket.close(4000, 'Room expired');
      this.room = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    if (room.tick(now)) await this.publish();
    else await this.save();
  }

  private async gone(socket: WebSocket): Promise<void> {
    this.recent.delete(socket);
    const { userId } = socket.deserializeAttachment() as Attachment;
    const others = this.ctx.getWebSockets(userId).filter((other) => other !== socket);
    if (!this.room || others.length > 0) return;
    this.room.disconnect(userId, Date.now());
    await this.publish(socket);
  }

  private isTooFast(socket: WebSocket): boolean {
    const now = Date.now();
    const times = (this.recent.get(socket) ?? []).filter((time) => now - time < BURST_MS);
    times.push(now);
    this.recent.set(socket, times);
    return times.length > BURST;
  }

  private dismiss(
    userId: string,
    reason: Extract<ServerMessage, { type: 'closed' }>['reason'],
  ): void {
    for (const socket of this.ctx.getWebSockets(userId)) {
      this.send(socket, { type: 'closed', reason });
      socket.close(4001, reason);
    }
  }

  private reject(socket: WebSocket, requestId: string, code: RoomError): void {
    this.send(socket, { type: 'rejected', requestId, code });
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // The socket closed in the meantime. Its close handler deals with the player.
    }
  }

  /** Stores the room first, then shows everyone their own view of it. */
  private async publish(except?: WebSocket): Promise<void> {
    const { room } = this;
    if (!room) return;
    await this.save();
    const now = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      const { userId, after } = socket.deserializeAttachment() as Attachment;
      if (socket === except) continue;
      if (!room.has(userId)) {
        if (room.missedOut(userId)) this.dismiss(userId, 'missed');
        continue;
      }
      this.send(socket, room.snapshotFor(userId, now, after));
      socket.serializeAttachment({ userId, after: room.lastEvent } satisfies Attachment);
    }
  }

  private async save(): Promise<void> {
    const { room } = this;
    if (!room) return;
    await this.ctx.storage.put('room', room.state);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 10, room.nextWake()));
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
