import type {
  ClientMessage,
  LoggedEvent,
  RoomError,
  Snapshot,
} from '@dark-frontier/shared-contracts';

type WithoutId<M> = M extends unknown ? Omit<M, 'requestId'> : never;
export type Outgoing = WithoutId<ClientMessage>;

export interface ClientState {
  /** `refused` means the room exists but will not seat this person. */
  status: 'connecting' | 'open' | 'lost' | 'left' | 'removed' | 'missed' | 'refused';
  snapshot: Snapshot | null;
  /** When the snapshot's clock runs out, in this device's own time. */
  endsAt: number | null;
  /** Everything that happened in the current match, as far as this device knows. */
  log: LoggedEvent[];
}

/** One seat in one room. The screens cannot tell a server room from a practice room. */
export abstract class RoomClient {
  abstract readonly practice: boolean;
  private state: ClientState = { status: 'connecting', snapshot: null, endsAt: null, log: [] };
  private readonly watchers = new Set<() => void>();
  private readonly eventWatchers = new Set<(events: LoggedEvent[]) => void>();
  private readonly errorWatchers = new Set<(code: RoomError) => void>();

  abstract send(message: Outgoing): void;
  abstract close(): void;

  readonly getState = (): ClientState => this.state;
  readonly subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };
  /** Calls back with new events only, not with the past that arrives after connecting. */
  onEvents(watcher: (events: LoggedEvent[]) => void): () => void {
    this.eventWatchers.add(watcher);
    return () => this.eventWatchers.delete(watcher);
  }

  onErrors(watcher: (code: RoomError) => void): () => void {
    this.errorWatchers.add(watcher);
    return () => this.errorWatchers.delete(watcher);
  }

  protected fail(code: RoomError): void {
    for (const watcher of this.errorWatchers) watcher(code);
  }

  protected update(change: Partial<ClientState>): void {
    this.state = { ...this.state, ...change };
    for (const watcher of this.watchers) watcher();
  }

  protected receive(snapshot: Snapshot): void {
    const before = this.state;
    const sameMatch = before.snapshot?.room.match === snapshot.room.match;
    const known = sameMatch ? (before.log.at(-1)?.seq ?? 0) : 0;
    const fresh = snapshot.events.filter((e) => e.seq > known);
    const live = before.snapshot !== null && before.status === 'open';
    this.update({
      status: 'open',
      snapshot,
      endsAt: snapshot.clock && Date.now() + snapshot.clock.leftMs,
      log: [...(sameMatch ? before.log : []), ...fresh].slice(-200),
    });
    if (live && fresh.length) for (const watcher of this.eventWatchers) watcher(fresh);
  }
}
