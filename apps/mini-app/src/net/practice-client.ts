import { DUEL_PLAYERS } from '@dark-frontier/game-domain';
import { Room } from '@dark-frontier/game-room';
import { RoomClient, type Outgoing } from './client';

const YOU = { id: 'you', name: 'You', photo: null };
const FIRST_BOTS = 3;

/** A room inside this page: the same rules and timing as the server, against computer players. */
export class PracticeClient extends RoomClient {
  readonly practice = true;
  private readonly room: Room;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sent = 0;

  constructor(duel = false) {
    super();
    this.room = Room.create('SOLO', YOU, Date.now(), Math.random, duel ? DUEL_PLAYERS : undefined);
    // Enough computer players to start at once. The lobby adds more.
    for (let i = 0; i < (duel ? 1 : FIRST_BOTS); i++) this.send({ type: 'room.addBot' });
  }

  /** Nobody else has to get ready, so one tap starts the match. */
  play(): void {
    this.send({ type: 'room.ready', ready: true });
    // A duel starts by itself.
    if (this.room.state.settings.maxPlayers !== DUEL_PLAYERS) this.send({ type: 'room.start' });
  }

  send(message: Outgoing): void {
    const outcome = this.room.handle(YOU.id, { ...message, requestId: '' }, Date.now());
    if (outcome.ok) this.publish();
    else this.fail(outcome.code);
  }

  close(): void {
    clearTimeout(this.timer);
  }

  private publish(): void {
    this.receive(this.room.snapshotFor(YOU.id, Date.now(), this.sent));
    this.sent = this.room.lastEvent;
    clearTimeout(this.timer);
    this.timer = setTimeout(this.tick, Math.max(0, this.room.nextWake() - Date.now()));
  }

  private readonly tick = () => {
    if (this.room.expired(Date.now())) return;
    this.room.tick(Date.now());
    this.publish();
  };
}
