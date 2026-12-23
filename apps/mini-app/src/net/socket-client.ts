import { serverMessageSchema, SOCKET_PROTOCOL } from '@dark-frontier/shared-contracts';
import { ApiError, findRoom } from './api';
import { RoomClient, type Outgoing } from './client';

const RETRY_MS = [500, 1_000, 2_000, 4_000];

/** `crypto.randomUUID` is missing on plain http pages, which local tests between phones use. */
function requestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** A room on the server. Reconnects by itself, and the server then sends a fresh snapshot. */
export class SocketClient extends RoomClient {
  readonly practice = false;
  private socket: WebSocket | null = null;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private done = false;

  constructor(
    private readonly code: string,
    private readonly token: string,
  ) {
    super();
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  }

  /** Phones freeze pages in the background, so try again at once when the person returns. */
  private readonly wake = () => {
    if (document.hidden || this.done || this.socket) return;
    clearTimeout(this.timer);
    this.connect();
  };

  private connect(): void {
    const url = new URL(`/api/rooms/${this.code}/socket`, location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const socket = new WebSocket(url, [SOCKET_PROTOCOL, this.token]);
    this.socket = socket;
    let opened = false;
    socket.onopen = () => {
      opened = true;
      this.retries = 0;
    };
    socket.onmessage = ({ data }) => {
      const message = serverMessageSchema.parse(JSON.parse(String(data)));
      if (message.type === 'room.snapshot') this.receive(message);
      else if (message.type === 'rejected') this.fail(message.code);
      else this.finish(message.reason);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.socket = null;
      if (this.done) return;
      this.update({ status: this.getState().snapshot ? 'lost' : 'connecting' });
      if (!opened) void this.explain();
      const wait = RETRY_MS[Math.min(this.retries++, RETRY_MS.length - 1)] ?? 4_000;
      this.timer = setTimeout(() => {
        if (!this.done) this.connect();
      }, wait);
    };
  }

  /** A refused socket gives no reason, so ask whether the room is still there. */
  private async explain(): Promise<void> {
    try {
      await findRoom(this.code);
      if (!this.getState().snapshot && this.retries >= 3) this.finish('refused');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'no_room') this.finish('refused');
    }
  }

  private finish(status: 'left' | 'removed' | 'missed' | 'refused'): void {
    this.close();
    this.update({ status });
  }

  send(message: Outgoing): void {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify({ ...message, requestId: requestId() }));
  }

  close(): void {
    this.done = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    this.socket?.close();
  }
}
