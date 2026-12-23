import { canDuel, modeTexts, playerLimits } from '@dark-frontier/game-content';
import { DUEL_PLAYERS } from '@dark-frontier/game-domain';
import type { MemberView, RoomSettings, RoomView } from '@dark-frontier/shared-contracts';
import { useState } from 'react';
import { picture } from '../../design/design';
import type { RoomClient } from '../../net/client';
import { PracticeClient } from '../../net/practice-client';
import { inviteLink, sendInvite } from '../../net/api';
import { telegram } from '../../net/telegram';
import { useToast } from '../../ui/toast';
import { Avatar, AvatarStack, WatchersSheet } from '../../ui/people';
import { Button, Icon, IconButton, Sheet } from '../../ui/ui';
import { Expansions } from './Expansions';
import { ModePicker } from './ModePicker';
import { timerLabel, TurnTimer } from './TurnTimer';
import { ChatSheet } from '../chat/ChatSheet';

export function Lobby({
  client,
  room,
  onLeave,
}: {
  client: RoomClient;
  room: RoomView;
  /** Leaves a practice room, where nobody has to be told. */
  onLeave: () => void;
}) {
  const [open, setOpen] = useState<'chat' | 'leave' | 'invite' | 'watchers' | null>(null);
  const [picked, setPicked] = useState<MemberView | null>(null);
  const toast = useToast();
  const close = () => {
    setOpen(null);
    setPicked(null);
  };

  const { practice } = client;
  const { members, watchers, settings } = room;
  const me = members.find((m) => m.id === room.you);
  const host = room.hostId === room.you;
  const waiting = members.filter((m) => !m.ready).length;
  const duel = settings.maxPlayers === DUEL_PLAYERS;
  const limits = playerLimits(settings.packs, settings.mode, settings.maxPlayers);
  const missing = limits.min - members.length;
  const free = settings.maxPlayers - members.length;
  const status =
    missing > 0
      ? duel
        ? 'Waiting for an opponent'
        : `${String(missing)} more to start`
      : waiting > 0
        ? duel
          ? 'The duel starts when you are both ready'
          : `${String(waiting)} not ready yet`
        : host
          ? 'Everyone is ready'
          : 'Waiting for the host to start';
  const change = (next: Partial<RoomSettings>) => {
    client.send({ type: 'room.settings', settings: { ...settings, ...next } });
  };
  const lastLine = room.chat.at(-1);
  const [sending, setSending] = useState(false);
  /** In Telegram this goes straight to choosing a chat. Elsewhere it shows the link and the code. */
  const invite = () => {
    if (!telegram()) {
      setOpen('invite');
      return;
    }
    setSending(true);
    void sendInvite(room.code, duel).then((sent) => {
      setSending(false);
      if (!sent) setOpen('invite');
    });
  };
  /** Alone, every seat but one belongs to the computer, so one number says it all. */
  const setPlayers = (count: number) => {
    const last = members.findLast((m) => m.bot);
    if (count > members.length) {
      // An expansion can allow more seats than the table was opened with.
      if (count > settings.maxPlayers) change({ maxPlayers: count });
      client.send({ type: 'room.addBot' });
    } else if (last) client.send({ type: 'room.remove', memberId: last.id });
  };
  const setDuel = (on: boolean) => {
    if (on === duel) return;
    const { min, max } = playerLimits(settings.packs, settings.mode);
    if (on && !canDuel(settings.mode)) {
      toast(`${modeTexts[settings.mode].name} needs more players, so the mode changed.`);
      change({ maxPlayers: DUEL_PLAYERS, mode: 'classic' });
    } else change({ maxPlayers: on ? DUEL_PLAYERS : max });
    // A practice table is full from the start.
    if (practice && !on)
      for (let i = members.length; i < min; i++) client.send({ type: 'room.addBot' });
  };
  const count = practice ? members.length : settings.maxPlayers;
  const fewest = practice ? limits.min : Math.max(limits.min, members.length);
  const setCount = practice
    ? setPlayers
    : (maxPlayers: number) => {
        change({ maxPlayers });
      };

  return (
    <section className="screen lobby">
      <div className="hero">
        <img src={picture('saloon')} alt="" />
        <div className="over">
          <IconButton
            icon="back"
            label="Leave room"
            onClick={() => {
              if (practice) onLeave();
              else setOpen('leave');
            }}
          />
          <div>
            <h1>The Lantern</h1>
            {practice ? (
              <p className="mode">Practice against the computer</p>
            ) : (
              <button
                type="button"
                className="code"
                onClick={() => {
                  setOpen('invite');
                }}
              >
                Room {room.code} <Icon name="copy" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="scroll grow">
        <div className="house">
          {!practice && !(duel && free === 0) && (
            <Button className="main invite" disabled={sending} onClick={invite}>
              {duel ? 'Challenge a friend' : 'Invite friends'}
            </Button>
          )}
          <h2 className="sub">Table</h2>
          <div className="opts">
            <div className="game-row">
              <span>
                <b>Game</b>
                <small>{duel ? 'One on one, every role open' : 'Everyone at one table'}</small>
              </span>
              {host ? (
                <span className="seg" role="group" aria-label="Game">
                  {[false, true].map((on) => (
                    <button
                      key={String(on)}
                      type="button"
                      aria-pressed={duel === on}
                      disabled={on && members.filter((m) => !m.bot).length > DUEL_PLAYERS}
                      onClick={() => {
                        setDuel(on);
                      }}
                    >
                      {on ? 'Duel' : 'Full table'}
                    </button>
                  ))}
                </span>
              ) : (
                <b>{duel ? 'Duel' : 'Full table'}</b>
              )}
            </div>
            <ModePicker
              mode={settings.mode}
              packs={settings.packs}
              players={duel ? DUEL_PLAYERS : members.length}
              duel={duel}
              onChange={
                host
                  ? (mode) => {
                      change({ mode });
                    }
                  : undefined
              }
            />
            {!duel && (
              <div>
                <span>
                  <b>{practice ? 'Players' : 'Seats'}</b>
                  <small>
                    {limits.min} to {limits.max}
                  </small>
                </span>
                {host ? (
                  <span className="step">
                    <button
                      type="button"
                      aria-label={practice ? 'Fewer players' : 'Fewer seats'}
                      disabled={count <= fewest}
                      onClick={() => {
                        setCount(count - 1);
                      }}
                    >
                      −
                    </button>
                    <b>{count}</b>
                    <button
                      type="button"
                      aria-label={practice ? 'More players' : 'More seats'}
                      disabled={count >= limits.max}
                      onClick={() => {
                        setCount(count + 1);
                      }}
                    >
                      +
                    </button>
                  </span>
                ) : (
                  <b>{settings.maxPlayers}</b>
                )}
              </div>
            )}
            <Expansions
              packs={settings.packs}
              onChange={
                host
                  ? (packs) => {
                      change({ packs });
                    }
                  : undefined
              }
            />
            <div className="timer-row">
              <span>
                <b>Turn timer</b>
                <small>The turn ends when time runs out</small>
              </span>
              {host ? (
                <TurnTimer
                  value={settings.turnSeconds}
                  onChange={(turnSeconds) => {
                    change({ turnSeconds });
                  }}
                />
              ) : (
                <b>{timerLabel(settings.turnSeconds)}</b>
              )}
            </div>
          </div>
        </div>
        <div className="bar">
          <h2 className="sub">
            At the bar{' '}
            <small>
              {practice
                ? `${String(count)} players`
                : `${String(members.length)} of ${String(count)}`}
            </small>
          </h2>
          <ul className="seats">
            {members.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  className={m.ready || practice ? 'rdy' : ''}
                  onClick={() => {
                    if (host && m.id !== room.you) setPicked(m);
                  }}
                >
                  <span className="seatpic arrive">
                    <Avatar person={m} size="big" bot={m.bot} />
                  </span>
                  <b>{m.id === room.you ? 'You' : m.name}</b>
                  <small>
                    {m.bot
                      ? 'Computer'
                      : !m.connected
                        ? 'Away'
                        : m.ready || practice
                          ? 'Ready'
                          : 'Not ready'}
                    {duel && m.wins > 0 && `, ${String(m.wins)} won`}
                  </small>
                  {m.id === room.hostId && (
                    <i className="host arrive" title="Host">
                      <Icon name="star" />
                    </i>
                  )}
                </button>
              </li>
            ))}
            {free > 0 && !practice && (
              <li>
                <button type="button" className="empty" onClick={invite}>
                  <span>+</span>
                  <b>Invite</b>
                  <small>{free} free</small>
                </button>
              </li>
            )}
            {free > 0 && host && (
              <li>
                <button
                  type="button"
                  className="empty"
                  onClick={() => {
                    client.send({ type: 'room.addBot' });
                  }}
                >
                  <span>+</span>
                  <b>Computer</b>
                  <small>Add a player</small>
                </button>
              </li>
            )}
          </ul>
          <p className="hint">
            {duel
              ? 'Characters are dealt when the duel starts. Whoever goes second gets 1 more card.'
              : settings.mode === 'last_standing'
                ? 'Characters are dealt when the game starts.'
                : 'Roles and characters are dealt when the game starts.'}
          </p>
        </div>
        <div className="talk">
          {watchers.length > 0 && (
            <button
              type="button"
              className="watchers"
              onClick={() => {
                setOpen('watchers');
              }}
            >
              <AvatarStack people={watchers} />
              <span>
                <b>{watchers.length} watching</b>
                <small>They sit down when a seat is free</small>
              </span>
            </button>
          )}

          {!practice && (
            <button
              type="button"
              className="last"
              onClick={() => {
                setOpen('chat');
              }}
            >
              <Icon name="chat" />{' '}
              {lastLine ? (
                <>
                  <b>{lastLine.by === null ? '' : lastLine.name}</b> {lastLine.text}
                </>
              ) : (
                'Chat'
              )}
            </button>
          )}
        </div>
      </div>

      {practice ? (
        <footer className="foot">
          <Button
            className="main"
            onClick={() => {
              if (client instanceof PracticeClient) client.play();
            }}
          >
            {duel ? 'Start the duel' : 'Start game'}
          </Button>
        </footer>
      ) : (
        <footer className={`foot ${host && !duel ? 'two' : ''}`}>
          {me && (
            <Button
              className={me.ready ? '' : 'main'}
              onClick={() => {
                client.send({ type: 'room.ready', ready: !me.ready });
              }}
            >
              {me.ready ? 'Not ready' : 'I’m ready'}
            </Button>
          )}
          {host && !duel && (
            <Button
              className="main"
              disabled={missing > 0 || waiting > 0}
              onClick={() => {
                client.send({ type: 'room.start' });
              }}
            >
              Start game
            </Button>
          )}
          <p>{me ? status : 'The table is full. You get the next free seat.'}</p>
        </footer>
      )}

      {open === 'chat' && <ChatSheet client={client} room={room} onClose={close} />}
      {open === 'invite' && <InviteSheet code={room.code} onClose={close} onNote={toast} />}
      {open === 'watchers' && <WatchersSheet people={watchers} onClose={close} />}
      {open === 'leave' && (
        <Sheet title="Leave this room?" onClose={close}>
          {host && members.some((m) => !m.bot && m.id !== room.you) && (
            <p>You are the host. The next person takes over if you go.</p>
          )}
          <div className="stack">
            <Button
              className="main"
              onClick={() => {
                client.send({ type: 'room.leave' });
              }}
            >
              Leave room
            </Button>
            <Button onClick={close}>Stay</Button>
          </div>
        </Sheet>
      )}
      {picked && (
        <Sheet title={picked.name} onClose={close}>
          <div className="stack">
            <Button
              onClick={() => {
                client.send({ type: 'room.remove', memberId: picked.id });
                close();
              }}
            >
              Remove from room
            </Button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function InviteSheet({
  code,
  onClose,
  onNote,
}: {
  code: string;
  onClose: () => void;
  onNote: (text: string) => void;
}) {
  const link = inviteLink(code);
  const copy = (text: string, done: string) => {
    // Plain http pages have no clipboard. The code is on screen either way.
    const { clipboard } = navigator as { clipboard?: Clipboard };
    if (!clipboard) {
      onNote(`The code is ${code}.`);
      return;
    }
    clipboard.writeText(text).then(
      () => {
        onNote(done);
      },
      () => {
        onNote(`The code is ${code}.`);
      },
    );
  };
  return (
    <Sheet title="Invite to the table" onClose={onClose}>
      <p>Friends tap “Join with a code” and type this:</p>
      <p className="big-code">{code}</p>
      {link && <p className="link">{link}</p>}
      <div className="stack">
        {link && (
          <Button
            className="main"
            onClick={() => {
              copy(link, 'Link copied.');
            }}
          >
            Copy the link
          </Button>
        )}
        <Button
          onClick={() => {
            copy(code, 'Code copied.');
          }}
        >
          Copy the code
        </Button>
      </div>
    </Sheet>
  );
}
