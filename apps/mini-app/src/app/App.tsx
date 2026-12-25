import type { RoomError } from '@dark-frontier/shared-contracts';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { loadDesign } from '../design/design';
import { InfoBook } from '../features/book/InfoBook';
import { Game } from '../features/game/Game';
import { Lobby } from '../features/lobby/Lobby';
import { CodeSheet, NameSheet } from '../features/menu/EnterSheets';
import { HowToPlay } from '../features/menu/HowToPlay';
import { Menu } from '../features/menu/Menu';
import { Settings } from '../features/menu/Settings';
import { Results } from '../features/results/Results';
import { ApiError, createRoom, findRoom, forgetSession, signIn } from '../net/api';
import type { RoomClient } from '../net/client';
import { PracticeClient } from '../net/practice-client';
import { SocketClient } from '../net/socket-client';
import { recall, remember } from '../net/storage';
import { startTelegram, telegram } from '../net/telegram';
import { ToastProvider, useToast } from '../ui/toast';
import { News } from '../ui/people';
import { Button, Notice } from '../ui/ui';

/** A build without a server, to try the game alone. */
const ONLINE = import.meta.env.VITE_PRACTICE_ONLY !== 'true';

const PROBLEMS: Record<string, string> = {
  offline: 'No connection. Check your internet and try again.',
  no_room: 'There is no room with that code.',
  room_full: 'That room is full.',
  not_signed_in: 'Please sign in again.',
};
const problem = (error: unknown) =>
  (error instanceof ApiError && PROBLEMS[error.code]) || 'Something went wrong. Try again.';

const REFUSED: Record<RoomError, string> = {
  bad_message: 'That didn’t work.',
  not_host: 'Only the host can do that.',
  room_full: 'The table is full.',
  game_running: 'The game is already running.',
  not_enough_players: 'There are not enough players yet.',
  not_ready: 'Not everyone is ready.',
  too_fast: 'Slow down a little.',
  illegal_action: 'You can’t do that now.',
  watching: 'You are only watching for now.',
};

/** What to do once we know who the person is. */
type Goal = { type: 'create'; duel: boolean } | { type: 'join'; code: string };

export function App() {
  return (
    <div id="stage">
      <div id="phone">
        <ToastProvider>
          <Start />
        </ToastProvider>
      </div>
    </div>
  );
}

function invitedTo(): string | null {
  const code =
    new URLSearchParams(location.search).get('room') ??
    telegram()?.initDataUnsafe.start_param ??
    recall('room');
  return code && /^[A-Za-z0-9]{4}$/.test(code) ? code.toUpperCase() : null;
}

function Start() {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    Promise.all([loadDesign(), ONLINE ? startTelegram() : null]).then(
      () => {
        if (!gone) setState('ready');
      },
      () => {
        if (!gone) setState('failed');
      },
    );
    return () => {
      gone = true;
    };
  }, [attempt]);

  if (state === 'ready') return <Main />;
  if (state === 'loading')
    return (
      <div id="boot">
        <b>Dark Frontier</b>
        <span>Lighting the lamps</span>
      </div>
    );
  return (
    <Notice title="The town didn’t load" text="Check your internet and try again.">
      <Button
        className="main"
        onClick={() => {
          setState('loading');
          setAttempt(attempt + 1);
        }}
      >
        Try again
      </Button>
    </Notice>
  );
}

function Main() {
  const [client, setClient] = useState<RoomClient | null>(null);
  const [screen, setScreen] = useState<'menu' | 'help' | 'settings'>('menu');
  const [asking, setAsking] = useState<'name' | 'code' | 'book' | null>(null);
  const [error, setError] = useState('');
  const goal = useRef<Goal | null>(null);
  const toast = useToast();

  const enter = useCallback(
    async (next: Goal, guestName?: string) => {
      goal.current = next;
      try {
        // Check the code before asking for a name.
        if (next.type === 'join') await findRoom(next.code);
        const session = await signIn(guestName);
        if (!session) {
          setAsking('name');
          return;
        }
        const code = next.type === 'join' ? next.code : await createRoom(session.token, next.duel);
        remember('room', code);
        setAsking(null);
        setError('');
        setClient(new SocketClient(code, session.token));
      } catch (failure) {
        if (failure instanceof ApiError && failure.code === 'not_signed_in') forgetSession();
        if (next.type === 'join') remember('room', null);
        setError(problem(failure));
        toast(problem(failure));
      }
    },
    [toast],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !ONLINE) return;
    started.current = true;
    const code = invitedTo();
    if (code) void Promise.resolve().then(() => enter({ type: 'join', code }));
  }, [enter]);

  const inMatch = client !== null;
  useEffect(() => {
    if (!inMatch) window.Sound.music('town');
  }, [inMatch]);

  const leave = useCallback(
    (note?: string) => {
      remember('room', null);
      if (location.search) history.replaceState(null, '', location.pathname);
      setClient((before) => {
        before?.close();
        return null;
      });
      if (note) toast(note);
    },
    [toast],
  );

  if (client)
    return (
      <InRoom
        client={client}
        onGone={leave}
        onReturn={(code) => {
          setClient(null);
          void enter({ type: 'join', code });
        }}
      />
    );
  if (screen === 'help')
    return (
      <HowToPlay
        onBack={() => {
          setScreen('menu');
        }}
      />
    );
  if (screen === 'settings')
    return (
      <Settings
        onBack={() => {
          setScreen('menu');
        }}
      />
    );
  return (
    <>
      <Menu
        online={ONLINE}
        onCreate={() => void enter({ type: 'create', duel: false })}
        onDuel={() => {
          if (ONLINE) void enter({ type: 'create', duel: true });
          else setClient(new PracticeClient(true));
        }}
        onJoin={() => {
          setError('');
          setAsking('code');
        }}
        onPractice={() => {
          setClient(new PracticeClient());
        }}
        onHelp={() => {
          setScreen('help');
        }}
        onBook={() => {
          setAsking('book');
        }}
        onSettings={() => {
          setScreen('settings');
        }}
      />
      {asking === 'book' && (
        <InfoBook
          onClose={() => {
            setAsking(null);
          }}
        />
      )}
      {asking === 'code' && (
        <CodeSheet
          error={error}
          onCode={(code) => void enter({ type: 'join', code })}
          onClose={() => {
            setAsking(null);
          }}
        />
      )}
      {asking === 'name' && (
        <NameSheet
          onName={(name) => {
            if (goal.current) void enter(goal.current, name);
          }}
          onClose={() => {
            setAsking(null);
          }}
        />
      )}
    </>
  );
}

function InRoom({
  client,
  onGone,
  onReturn,
}: {
  client: RoomClient;
  onGone: (note?: string) => void;
  /** Comes back to the same room, where only a place to watch is left. */
  onReturn: (code: string) => void;
}) {
  const state = useSyncExternalStore(client.subscribe, client.getState);
  /** The match whose results this person has opened, and the one they have closed. */
  const [seen, setSeen] = useState(0);
  const [closed, setClosed] = useState(0);
  const toast = useToast();
  const { snapshot, status } = state;
  const match = snapshot?.room.match ?? 0;
  const game = snapshot?.game && closed !== match ? snapshot.game : null;
  const playing = game !== null && !(game.view.result && seen === match);

  useEffect(
    () =>
      client.onErrors((code) => {
        toast(REFUSED[code]);
      }),
    [client, toast],
  );
  useEffect(() => {
    window.Sound.music(playing ? 'table' : 'town');
  }, [playing]);
  useEffect(() => {
    if (status === 'left') onGone();
    if (status === 'removed') onGone('The host removed you from the room.');
  }, [status, onGone]);

  if (status === 'refused')
    return (
      <Notice title="You can’t join this room" text="It may be full or closed.">
        <Button
          className="main"
          onClick={() => {
            onGone();
          }}
        >
          Back to the menu
        </Button>
      </Notice>
    );
  if (status === 'missed' && snapshot)
    return (
      <Notice
        title="You lost your seat"
        text="You missed 2 turns in a row, so the computer finishes your hand. You can still watch."
      >
        <Button
          className="main"
          onClick={() => {
            onReturn(snapshot.room.code);
          }}
        >
          Watch the game
        </Button>
        <Button
          onClick={() => {
            onGone();
          }}
        >
          Leave
        </Button>
      </Notice>
    );
  if (!snapshot)
    return (
      <Notice title="Finding your seat">
        <Button
          onClick={() => {
            onGone();
          }}
        >
          Cancel
        </Button>
      </Notice>
    );

  const leaveRoom = () => {
    client.send({ type: 'room.leave' });
    onGone();
  };
  return (
    <>
      {playing ? (
        <Game
          key={match}
          client={client}
          state={state}
          room={snapshot.room}
          game={game}
          onResults={() => {
            setSeen(match);
          }}
          onLeave={leaveRoom}
        />
      ) : game ? (
        <Results
          view={game.view}
          seats={game.seats}
          wins={game.seats.map((s) => snapshot.room.members.find((m) => m.id === s.id)?.wins ?? 0)}
          practice={client.practice}
          onAgain={() => {
            if (client instanceof PracticeClient) client.play();
            else {
              // A duel starts again as soon as both want it.
              client.send({ type: 'room.ready', ready: true });
              setClosed(match);
            }
          }}
          onLobby={() => {
            setClosed(match);
          }}
          onHome={leaveRoom}
        />
      ) : (
        <Lobby client={client} room={snapshot.room} onLeave={leaveRoom} />
      )}
      {!client.practice && <News room={snapshot.room} raised={playing} />}
      {status === 'lost' && (
        <p className="offline" role="status">
          Connection lost. Trying again.
        </p>
      )}
    </>
  );
}
