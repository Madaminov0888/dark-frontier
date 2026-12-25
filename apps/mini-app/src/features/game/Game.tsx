import { beats } from '@dark-frontier/game-room';
import {
  isBlue,
  canLoot,
  takesGear,
  type CardEffect,
  type EventEffect,
  type GameAction,
  type GameView,
  type PlayerView,
  type ViewEvent,
} from '@dark-frontier/game-domain';
import type { MemberView, RoomView, Snapshot } from '@dark-frontier/shared-contracts';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { loadCharacter, loadExpansions, picture, pip, warmEvents } from '../../design/design';
import type { TableScene } from '../../game-renderer/table-scene';
import type { ClientState, RoomClient } from '../../net/client';
import { useToast } from '../../ui/toast';
import { AvatarStack, WatchersSheet } from '../../ui/people';
import { useScreen } from '../../ui/screen';
import { Button, Icon, IconButton, Sheet } from '../../ui/ui';
import { InfoBook } from '../book/InfoBook';
import { library, modeTexts } from '@dark-frontier/game-content';
import { ModeRules } from '../lobby/ModePicker';
import { ChatSheet } from '../chat/ChatSheet';
import { SettingsList } from '../menu/Settings';
import { ActBar } from './ActBar';
import { EventSheet, EventTag } from './EventCard';
import { FaceOff } from './FaceOff';
import { animate } from './animate';
import { ClosedHand, Hand } from './Hand';
import { MarketSheet, MarketTag, type Buying } from './Market';
import { HIDDEN, Mine } from './Mine';
import { LogSheet, LootSheet, NameSheet, PlayerSheet, RoleSheet } from './PlayerSheets';
import { playSounds } from './sound-cues';
import { baseSeat, spotOf } from './table-layout';
import { Table } from './Table';
import { TimeBar } from './TimeBar';
import { TrainSheet, TrainTag } from './Train';
import { useCountdown } from './useCountdown';
import { useShow, type Scene } from './useShow';
import { can, cardName, describe, distanceWhy, namesFor, verdict } from './words';

const RESULTS_AFTER_MS = 3_200;
/** The same length as the deck's pulse in beta.css. */
const HEARTBEAT_MS = 1_200;
const HEART_MS = 9_000;
/** Seconds. A longer wait shows its time in the bar only. */
const COUNT_FROM = 10;

type Open =
  | { sheet: 'log' | 'chat' | 'menu' | 'role' | 'sound' | 'leave' | 'watchers' | 'mode' }
  | { sheet: 'player'; seat: number }
  | { sheet: 'book'; entry?: CardEffect }
  /** `card` is null when an ability takes gear instead of drawing. */
  | { sheet: 'loot'; card: number | null; seat: number; verb: 'Take' | 'Remove' }
  | { sheet: 'event'; event: EventEffect }
  /** Which card somebody else has to play. */
  | { sheet: 'name'; seat: number }
  | { sheet: 'market' }
  | { sheet: 'train' };

interface GameProps {
  client: RoomClient;
  state: ClientState;
  room: RoomView;
  game: NonNullable<Snapshot['game']>;
  onResults: () => void;
  onLeave: () => void;
}

/** Waits for the portraits of this match, then shows the table. */
export function Game(props: GameProps) {
  const [ready, setReady] = useState(false);
  /** Whether this device saw the match begin. The first move can come before the pictures do. */
  const [fresh] = useState(
    () =>
      props.game.view.round === 1 && !props.state.log.some(({ event }) => event.type === 'drew'),
  );
  const { players } = props.game.view;
  const cast = players.map((p) => p.character).join();
  const packs = useRef(props.game.view.packs);
  const characters = useRef(players.map((p) => p.character));
  useEffect(() => {
    let gone = false;
    window.Sound.warm();
    window.Sound.fx('shuffle');
    warmEvents(packs.current);
    void Promise.all([
      loadExpansions(packs.current),
      Promise.allSettled(characters.current.map(loadCharacter)),
    ]).then(() => {
      if (!gone) setReady(true);
    });
    return () => {
      gone = true;
    };
  }, [cast]);
  if (ready) return <Match {...props} fresh={fresh} />;
  return (
    <section className="screen game">
      <div className="load">
        <img src={window.Cards.backUrl} alt="" />
        <b>Shuffling the deck</b>
      </div>
    </section>
  );
}

function Match({
  client,
  state,
  room,
  game,
  fresh,
  onResults,
  onLeave,
}: GameProps & { fresh: boolean }) {
  const { view, seats } = game;
  const [open, setOpen] = useState<Open | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  /** Two cards being traded for health, or `null` outside that mode. */
  const [trade, setTrade] = useState<number[] | null>(null);
  /** Cards that will be discarded to play the selected card or to use an ability. */
  const [paid, setPaid] = useState<number[]>([]);
  const [ability, setAbility] = useState<GameView['powers'][number]['ability'] | null>(null);
  /** The choice whose sheet was put away for a look at the table. */
  const [putAway, setPutAway] = useState<number | null>(null);
  /** Whether the viewer's ghost gives a card or takes one. */
  const [gift, setGift] = useState(false);
  /** Goods that still need a target. */
  const [buying, setBuying] = useState<Buying | null>(null);
  /** The railcar that is being paid for, counted from the locomotive. */
  const [boarding, setBoarding] = useState<number | null>(null);
  /** What tokens are paid for with one card: how often, and which players besides. */
  const [extra, setExtra] = useState<{ card: number; boost: number; seats: number[] } | null>(null);
  const scene = useRef<TableScene | null>(null);
  const toast = useToast();
  const name = namesFor(view, seats);
  const watching = view.you === null;
  const base = baseSeat(view);
  const me = view.players[base];
  /** Whether the others at the table can't know the viewer's role. */
  const secret =
    me !== undefined && HIDDEN.includes(me.role) && view.players.some((p) => p.role === null);
  const members = seats.map((s) => room.members.find((m) => m.id === s.id));
  const people = seats.map((s, i) => members[i] ?? { ...s, photo: null });
  const wins = members.map((m) => m?.wins ?? 0);
  /** Only at the start of a duel, not after coming back to one. */
  const [facing, setFacing] = useState(fresh && seats.length === 2);
  /** Everybody else starts by reading their role. A duel has no secrets, and shows its fighters. */
  const [reading, setReading] = useState(fresh && !watching && seats.length > 2);
  const latest = useLatestLine(state, view, seats);
  const { wide } = useScreen();
  const shooter = useRef<number | null>(view.pending?.source ?? null);
  /** Set by the viewer's own move until its events arrive. */
  const moved = useRef(false);
  const { shown, busy, show } = useShow(latest, ({ beat: { events } }) => {
    const now = client.getState().snapshot?.game?.view ?? view;
    playSounds(events, now);
    const spot = (seat: number) => spotOf(seat, baseSeat(now), now.order, wide);
    if (scene.current)
      shooter.current = animate(scene.current, events, spot, shooter.current, wide);
  });

  const { pending: w } = view;
  const time = useCountdown(state.endsAt);
  // The clock has some extra time while a checked card turns over.
  const total = state.snapshot?.clock?.totalMs ?? 0;
  const left = time === null ? null : Math.min(time, Math.ceil(total / 1000));
  const answering =
    w?.kind === 'attack' || w?.kind === 'duel' || w?.kind === 'roulette' || w?.kind === 'dying';
  const checking = w?.kind === 'check' ? w : null;
  // A long wait only counts down on the table near its end. The bar shows all of it.
  const seconds = (answering || checking) && left !== null && left <= COUNT_FROM ? left : null;
  const asked = (answering || w?.kind === 'strike') && w.target === view.you;
  const myCheck = checking?.target === view.you;
  const choosing = w && (w.kind === 'draft' || w.kind === 'keep') ? w : null;
  const myPick = choosing?.target === view.you;
  const mySeat = w?.kind === 'choose' && w.target === view.you ? w : null;
  const myStrip = w?.kind === 'strip' && w.target === view.you ? w : null;
  const mySwap = w?.kind === 'swap' && w.target === view.you;
  const myToss = w?.kind === 'toss' && w.target === view.you;
  const haunting = w?.kind === 'haunt' ? w : null;
  const myHaunt = haunting !== null && view.haunt !== null;
  const myTurn = view.turn === view.you && !w && !view.result;

  // What was being paid for is over once somebody else has to act, or the turn has moved on.
  const moment = `${String(view.turn)} ${view.phase} ${String(w?.id)}`;
  const [seen, setSeen] = useState(moment);
  if (seen !== moment) {
    setSeen(moment);
    setPaid([]);
    setAbility(null);
    setBuying(null);
    setBoarding(null);
    setExtra(null);
  }

  const myMove =
    asked || myPick || myCheck || myHaunt || !!mySeat || !!myStrip || mySwap || myToss || myTurn;
  // The room has stopped waiting for readers, so the sheet must not hide a move that costs time.
  if (reading && myMove && time !== null && time * 1000 < total) setReading(false);
  /** Lets the clocks and the computer players start, once everybody has done this. */
  const doneReading = () => {
    if (!watching) client.send({ type: 'game.read' });
  };

  const current = useRef({ view, seats });
  useEffect(() => {
    current.current = { view, seats };
  });

  // What just happened, one beat after another.
  useEffect(
    () =>
      client.onEvents((logged) => {
        // The snapshot is already the newest one, even though it is not on screen yet.
        const { view, seats } = client.getState().snapshot?.game ?? current.current;
        const names = namesFor(view, seats);
        const scenes = beats(logged.map((l) => l.event)).map((beat): Scene => {
          const told = beat.events.find((e) => describe(e, view.you, names) !== null);
          const [first] = beat.events;
          const own = first !== undefined && isOwn(first, view.you);
          return {
            beat,
            text: told ? describe(told, view.you, names) : null,
            verdict: told ? verdict(told) : null,
            cards: own ? [] : beat.cards,
            own,
          };
        });
        show(scenes, moved.current);
        moved.current = false;
      }),
    [client, show],
  );

  // Only the player who has to answer knows how long is left, so only they hear the ticks.
  const ticking = answering && w.kind !== 'dying' ? left : null;
  useEffect(() => {
    if (ticking !== null && ticking > 0 && ticking < 5) window.Sound.fx('tick');
  }, [ticking]);

  // The whole table hears the heart when a card is about to turn over.
  const checkId = checking?.id ?? null;
  useEffect(() => {
    if (checkId === null) return;
    const beat = () => {
      window.Sound.fx('heart');
    };
    beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    // A barrel can wait for minutes. The heart does not.
    const calm = setTimeout(() => {
      clearInterval(timer);
    }, HEART_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(calm);
    };
  }, [checkId]);

  const over = view.result !== null;
  const showResults = useRef(onResults);
  useEffect(() => {
    showResults.current = onResults;
  });
  const [rested, setRested] = useState(false);
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(() => {
      setRested(true);
    }, RESULTS_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [over]);
  useEffect(() => {
    // The table sees the last card before the results.
    if (over && rested && !busy) showResults.current();
  }, [over, rested, busy]);

  if (!me) return null;

  const close = () => {
    setOpen(null);
  };
  const act = (action: GameAction) => {
    setSelected(null);
    setTrade(null);
    setPaid([]);
    setAbility(null);
    setBuying(null);
    setExtra(null);
    setBoarding(null);
    setOpen(null);
    moved.current = true;
    client.send({ type: 'game.action', action });
  };

  const onTable = [view.event, view.show].filter((e) => e !== null);
  /** Everything that lies on the table for everybody. */
  const tiles = onTable.length + (view.market.length > 0 ? 1 : 0) + (view.train ? 1 : 0);
  const pool = choosing ? choosing.cards : [...view.hand, ...(watching ? [] : me.gear)];
  const card = pool.find((c) => c.id === selected) ?? null;
  const move = view.moves.find((m) => m.card === card?.id) ?? null;
  const power = view.powers.find((p) => p.ability === ability && !p.blocked) ?? null;
  /** What is being planned, a card or an ability, and what it still costs. */
  const fare = view.fares.find((f) => f.car === boarding && !f.blocked) ?? null;
  const plan = power ?? fare ?? (move?.blocked === null ? { ...move, cards: move.cost } : null);
  const spent = extra?.card === card?.id ? extra : null;
  const boost = Math.min(spent?.boost ?? 0, move?.boost?.max ?? 0);
  /** Tokens let this card hit several players, so they are chosen first and played at together. */
  const several = card && !power && move?.blocked === null && move.boost?.seats ? move.boost : null;
  /** One character leaves somebody out of a card for many. */
  const sparing = card !== null && !power && move?.blocked === null && move.spare;
  const alive = view.players.filter((p) => p.alive && p.seat !== view.you).map((p) => p.seat);
  const aims = (spent?.seats ?? []).filter((s) =>
    several ? move?.targets?.includes(s) : sparing && alive.includes(s),
  );
  const way = view.offers
    .find((o) => o.slot === buying?.slot)
    ?.ways.find((o) => o.as === buying?.as);
  const settled = plan !== null && paid.length === plan.cards;
  const mayDraw = myTurn && view.phase === 'draw';
  const mayTake = mayDraw && view.event !== 'peyote' && !power;
  const mayRob = mayTake && can(me, 'draw_from_player');
  const mayLoot = mayTake && can(me, 'draw_from_gear');
  const robbed = view.players
    .filter((p) => p.alive && p.seat !== view.you)
    .filter((p) => (mayRob && p.handCount > 0) || (mayLoot && p.gear.length > 0))
    .map((p) => p.seat);
  const lit =
    haunting && view.haunt
      ? view.haunt[gift ? 'gift' : 'loss']
      : mySeat
        ? mySeat.seats
        : way?.targets
          ? way.targets
          : plan?.targets && settled
            ? plan.targets
            : sparing
              ? alive
              : mayRob || mayLoot
                ? robbed
                : null;

  /** Plays the planned card, uses the laid-down gear or starts the ability. */
  const go = (target?: number, pick?: 'hand' | number) => {
    const at = target !== undefined && { target };
    if (buying) {
      act({
        type: 'buy',
        slot: buying.slot,
        ...at,
        ...(buying.as && { as: buying.as }),
        ...(pick !== undefined && { pick }),
      });
      return;
    }
    if (power) {
      act({
        type: 'ability',
        ability: power.ability,
        cards: paid,
        ...at,
        ...(pick !== undefined && { pick }),
      });
      return;
    }
    if (fare) {
      act({ type: 'board', car: fare.car, cards: paid, ...at });
      return;
    }
    if (!card) return;
    const what = { card: card.id, ...at, ...(pick !== undefined && { pick }) };
    const [cost] = paid;
    if (me.gear.some((c) => c.id === card.id)) act({ type: 'use', ...what });
    else
      act({
        type: 'play',
        ...what,
        ...(cost !== undefined && { cost }),
        ...(boost > 0 && { boost }),
        ...(several && aims.length > 1 && { also: aims.slice(1) }),
        ...(sparing && aims[0] !== undefined && { spare: aims[0] }),
      });
  };

  const tapSeat = (seat: number) => {
    const target = view.players[seat];
    if (!target) return;
    if (haunting && lit?.includes(seat)) {
      act({ type: 'haunt', pending: haunting.id, seat, gift });
      return;
    }
    if (mySeat && lit?.includes(seat)) {
      act({ type: 'choose', pending: mySeat.id, seat });
      return;
    }
    if (mayLoot && lit?.includes(seat)) {
      setOpen({ sheet: 'loot', card: null, seat, verb: 'Take' });
      return;
    }
    if (mayRob && lit?.includes(seat)) {
      act({ type: 'draw', from: 'player', seat });
      return;
    }
    if (!lit || mayRob || mayLoot || mySeat || haunting || !(card ?? power ?? way ?? fare)) {
      setOpen({ sheet: 'player', seat });
      return;
    }
    if (!lit.includes(seat)) {
      const range = power ? view.reach : (move?.range ?? null);
      const what = card && !power ? cardName(card.effect) : 'this';
      const weapon = range === view.reach && what !== cardName('steal_near');
      toast(
        range !== null && target.distance !== null && target.distance > range
          ? `${name(seat)} is at distance ${String(target.distance)} (${distanceWhy(target)}). ${weapon ? 'Your weapon' : what} reaches ${String(range)}.`
          : card?.suit === 'D' && can(target, 'ignore_diamonds')
            ? `Diamonds do nothing to ${name(seat)}.`
            : `${name(seat)} can’t be chosen for ${what}.`,
      );
      return;
    }
    if (fare) {
      go(seat);
      return;
    }
    if (way) {
      const verb = way.loot === 'take' ? 'Take' : 'Remove';
      if (way.loot && target.gear.length > 0) setOpen({ sheet: 'loot', card: null, seat, verb });
      else go(seat, way.loot ? 'hand' : undefined);
      return;
    }
    if (power?.ability === 'dorothy_rage') {
      setOpen({ sheet: 'name', seat });
      return;
    }
    if (power?.loot) {
      const verb = power.loot === 'take' ? 'Take' : 'Remove';
      if (target.gear.length > 0) setOpen({ sheet: 'loot', card: null, seat, verb });
      else go(seat, 'hand');
      return;
    }
    if (card && !power && move?.loot) {
      const verb = move.loot === 'take' ? 'Take' : 'Remove';
      if (target.gear.length > 0) setOpen({ sheet: 'loot', card: card.id, seat, verb });
      else go(seat, 'hand');
      return;
    }
    if ((several || sparing) && card) {
      const rest = aims.filter((s) => s !== seat);
      const seats = aims.includes(seat) ? rest : [...rest, seat].slice(-1 - (several?.max ?? 0));
      setExtra({ card: card.id, boost: 0, seats });
      return;
    }
    go(seat);
  };

  const tapCard = (id: number) => {
    window.Sound.fx('tap');
    if (asked && !trade) {
      if (view.saves.includes(id)) act({ type: 'save', pending: w.id, card: id, from: 'deck' });
      else if (view.answers.includes(id)) act({ type: 'answer', pending: w.id, card: id });
      return;
    }
    if (trade) {
      setTrade(trade.includes(id) ? trade.filter((c) => c !== id) : [...trade, id].slice(-2));
      return;
    }
    if (myToss) {
      setPaid(paid.includes(id) ? paid.filter((c) => c !== id) : [...paid, id].slice(-w.count));
      return;
    }
    if (mySwap) {
      setPaid(paid.includes(id) ? paid.filter((c) => c !== id) : [...paid, id]);
      return;
    }
    if (plan && plan.cards > 0 && id !== selected) {
      const from = (power ?? fare ?? move)?.from ?? [];
      if (from.includes(id))
        setPaid(
          paid.includes(id) ? paid.filter((c) => c !== id) : [...paid, id].slice(-plan.cards),
        );
      return;
    }
    setPaid([]);
    setBuying(null);
    setBoarding(null);
    setSelected(selected === id ? null : id);
  };

  /** Tapping the table or any empty spot puts the card back. A near miss of Play does not. */
  const tapEmpty = (event: MouseEvent) => {
    const { target } = event;
    if (target instanceof Element && !target.closest('button, .iw, #act, .spread, .veil')) {
      setSelected(null);
      setPaid([]);
      setAbility(null);
      setBuying(null);
      setBoarding(null);
    }
  };

  const step = view.result
    ? 'the game is over'
    : watching
      ? 'watching'
      : myTurn
        ? view.phase
        : asked || myPick || myCheck || myHaunt || mySeat || myStrip || mySwap || myToss
          ? 'your answer'
          : 'wait';

  return (
    <section className="screen game" onClick={tapEmpty}>
      <header className="gtop">
        <div id="status" role="status">
          <b>
            {haunting
              ? `${myHaunt ? 'Your' : `${name(haunting.target)}’s`} ghost`
              : view.turn === view.you
                ? 'Your turn'
                : `${name(view.turn)}’s turn`}
          </b>
          <small>
            Round {view.round}
            {view.lastDaylight === null
              ? ''
              : view.dark
                ? ', night'
                : `, dark after ${String(view.lastDaylight)}`}
            , {step}{' '}
          </small>
        </div>
        {room.watchers.length > 0 && (
          <div id="watch">
            <button
              type="button"
              aria-label={`${String(room.watchers.length)} watching`}
              onClick={() => {
                setOpen({ sheet: 'watchers' });
              }}
            >
              <AvatarStack people={room.watchers} />
              <small>
                <Icon name="eye" />
                {room.watchers.length}
              </small>
            </button>
          </div>
        )}
        <IconButton
          icon="log"
          label="What happened"
          onClick={() => {
            setOpen({ sheet: 'log' });
          }}
        />
        {!client.practice && (
          <IconButton
            icon="chat"
            label="Chat"
            onClick={() => {
              setOpen({ sheet: 'chat' });
            }}
          />
        )}
        <IconButton
          icon="more"
          label="Game menu"
          onClick={() => {
            setOpen({ sheet: 'menu' });
          }}
        />
      </header>

      {tiles > 0 && (
        <div
          id="events"
          className={`${onTable.length > 1 ? 'two' : ''} ${view.market.length > 0 ? 'shop' : ''} ${tiles > 1 ? 'shared' : ''}`}
        >
          {onTable.map((event) => (
            <EventTag
              key={event}
              event={event}
              onOpen={() => {
                setOpen({ sheet: 'event', event });
              }}
            />
          ))}
          {view.market.length > 0 && (
            <MarketTag
              view={view}
              onOpen={() => {
                setOpen({ sheet: 'market' });
              }}
            />
          )}
          <TrainTag
            view={view}
            onOpen={() => {
              setOpen({ sheet: 'train' });
            }}
          />
        </div>
      )}
      <Table
        view={view}
        name={name}
        people={people}
        members={members}
        seconds={seconds}
        lit={lit}
        chosen={aims}
        mark={sparing ? 'Left out' : 'Picked'}
        canDraw={mayDraw && view.event !== 'peyote'}
        check={checking ? (myCheck ? 'mine' : 'theirs') : null}
        shown={shown}
        scene={scene}
        onSeat={tapSeat}
        onDraw={() => {
          act({ type: 'draw', from: 'deck' });
        }}
        onCheck={() => {
          if (checking) act({ type: 'check', pending: checking.id });
        }}
      >
        {choosing && choosing.cards.length > 0 && (
          <div
            className={`spread ${choosing.cards.length > 6 ? 'many' : ''}`}
            ref={(node) => {
              const count = choosing.cards.length;
              node?.style.setProperty('--n', String(count));
              node?.style.setProperty('--each', String(Math.ceil(count / 2)));
            }}
          >
            <p>
              {choosing.kind === 'keep'
                ? choosing.by === 'map'
                  ? 'Your next cards'
                  : 'Choose one to put back'
                : myPick
                  ? 'Choose your card'
                  : `${name(choosing.target)} is choosing`}
            </p>
            {choosing.cards.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={!myPick}
                aria-pressed={selected === c.id}
                aria-label={cardName(c.effect)}
                onClick={() => {
                  tapCard(c.id);
                }}
              >
                <img src={window.Cards.url(c.effect, pip(c))} alt="" />
              </button>
            ))}
          </div>
        )}
      </Table>

      <Mine
        player={me}
        gold={view.market.length > 0}
        armed={view.packs.includes('armed-dangerous')}
        selected={[...(selected === null ? [] : [selected]), ...paid]}
        live={
          asked && !trade
            ? view.answers
            : [
                ...view.moves.map((m) => m.card),
                ...((power ?? fare ?? (move?.blocked === null ? move : null))?.from ?? []),
              ]
        }
        onGear={tapCard}
        secret={secret}
        person={watching ? (people[base] ?? null) : null}
        onSelf={() => {
          setOpen({ sheet: 'player', seat: base });
        }}
        onRole={() => {
          setOpen({ sheet: 'role' });
        }}
      />
      {watching ? (
        <ClosedHand count={me.handCount} />
      ) : (
        <Hand
          cards={view.hand}
          selected={trade ?? (choosing ? [] : [...(card ? [card.id] : []), ...paid])}
          answers={
            asked && !trade
              ? [...view.answers, ...view.saves]
              : view.saves.length > 0
                ? view.saves
                : fare && fare.cards > 0
                  ? fare.from
                  : null
          }
          onCard={(id) => {
            if (!choosing) tapCard(id);
          }}
          onInfo={(info) => {
            setOpen({ sheet: 'book', entry: info.effect });
          }}
        />
      )}
      <TimeBar
        seconds={state.endsAt !== null && !view.result ? left : null}
        totalMs={total}
        mine={myMove}
      />
      <ActBar
        view={view}
        name={name}
        seconds={seconds}
        asked={asked}
        myPick={myPick}
        myCheck={myCheck}
        myTurn={myTurn}
        gift={gift}
        onGift={setGift}
        watching={watching ? watchNote(room, seats) : null}
        card={card}
        move={move}
        paid={paid.length}
        boost={boost}
        onBoost={(times) => {
          if (card) setExtra({ card: card.id, boost: times, seats: [] });
        }}
        aims={several ? aims : null}
        spared={sparing ? (aims[0] ?? -1) : null}
        fare={fare}
        onStopBoarding={() => {
          setBoarding(null);
          setPaid([]);
        }}
        onTrain={() => {
          setOpen({ sheet: 'train' });
        }}
        buying={buying && way ? buyingText(view, buying) : null}
        onStopBuying={() => {
          setBuying(null);
        }}
        power={power}
        onPower={(next) => {
          setBuying(null);
          setBoarding(null);
          setSelected(null);
          setPaid([]);
          setAbility(next);
        }}
        onGo={go}
        onStrip={() => {
          setPutAway(null);
        }}
        swap={mySwap ? paid : null}
        toss={myToss ? paid : null}
        trade={trade}
        onTrade={setTrade}
        onAction={act}
        onResults={onResults}
      />

      {open?.sheet === 'log' && (
        <LogSheet log={state.log} you={view.you} name={name} onClose={close} />
      )}
      {open?.sheet === 'chat' && <ChatSheet client={client} room={room} onClose={close} />}
      {open?.sheet === 'role' && (
        <RoleSheet view={view} player={me} secret={secret} name={name} onClose={close} />
      )}
      {open?.sheet === 'player' && (
        <PlayerInfo
          view={view}
          seat={open.seat}
          title={name(open.seat)}
          member={members[open.seat]}
          onClose={close}
        />
      )}
      {open?.sheet === 'watchers' && <WatchersSheet people={room.watchers} onClose={close} />}
      {open?.sheet === 'book' && <InfoBook start={open.entry} onClose={close} />}
      {open?.sheet === 'loot' && (
        <Loot
          view={view}
          open={open}
          hands={
            (open.card !== null && !(card && takesGear(move?.as ?? card.effect))) ||
            power?.ability === 'repeat_card' ||
            !!way
          }
          title={name(open.seat)}
          onPick={(pick) => {
            if (open.card !== null || power || way) go(open.seat, pick);
            else if (pick !== 'hand')
              act({ type: 'draw', from: 'gear', seat: open.seat, card: pick });
          }}
          onClose={close}
        />
      )}
      {myStrip?.victim != null && myStrip.id !== putAway && view.players[myStrip.victim] && (
        <LootSheet
          player={myStrip.victim === view.you ? blueOnly(me) : (view.players[myStrip.victim] ?? me)}
          name={myStrip.victim === view.you ? 'your gear' : name(myStrip.victim)}
          verb="Remove"
          onPick={(pick) => {
            act({ type: 'strip', pending: myStrip.id, pick });
          }}
          onClose={() => {
            setPutAway(myStrip.id);
          }}
        />
      )}
      {open?.sheet === 'event' && (
        <EventSheet
          event={open.event}
          left={open.event === view.show ? view.showsLeft : view.eventsLeft}
          onClose={close}
        />
      )}
      {open?.sheet === 'market' && (
        <MarketSheet
          view={view}
          name={name}
          onBuy={(next, needsTarget) => {
            setSelected(null);
            setPaid([]);
            setAbility(null);
            setBoarding(null);
            if (needsTarget) {
              setBuying(next);
              setOpen(null);
            } else act({ type: 'buy', slot: next.slot, ...(next.as && { as: next.as }) });
          }}
          onCrack={(seat, effect) => {
            act({ type: 'crack', seat, goods: effect });
          }}
          onClose={close}
        />
      )}
      {open?.sheet === 'train' && (
        <TrainSheet
          view={view}
          onMove={() => {
            act({ type: 'advance' });
          }}
          onBoard={(car) => {
            const next = view.fares.find((f) => f.car === car);
            setSelected(null);
            setPaid([]);
            setAbility(null);
            setBuying(null);
            if (next?.cards === 0 && !next.targets) act({ type: 'board', car, cards: [] });
            else {
              setBoarding(car);
              setOpen(null);
            }
          }}
          onClose={close}
        />
      )}
      {open?.sheet === 'name' && power && (
        <NameSheet
          view={view}
          name={name(open.seat)}
          onPick={(effect) => {
            const { seat } = open;
            act({
              type: 'ability',
              ability: 'dorothy_rage',
              cards: [],
              target: seat,
              name: effect,
            });
          }}
          onClose={close}
        />
      )}
      {open?.sheet === 'sound' && (
        <Sheet title="Settings" onClose={close}>
          <SettingsList />
        </Sheet>
      )}
      {open?.sheet === 'menu' && (
        <Sheet title="Game menu" onClose={close}>
          <div className="stack">
            <Button className="main" onClick={close}>
              {watching ? 'Keep watching' : 'Keep playing'}
            </Button>
            <Button
              onClick={() => {
                setOpen({ sheet: 'book' });
              }}
            >
              Info book
            </Button>
            {view.mode !== 'classic' && (
              <Button
                onClick={() => {
                  setOpen({ sheet: 'mode' });
                }}
              >
                How {modeTexts[view.mode].name} works
              </Button>
            )}
            <Button
              onClick={() => {
                setOpen({ sheet: 'sound' });
              }}
            >
              Sound and motion
            </Button>
            <Button
              onClick={() => {
                setOpen({ sheet: 'leave' });
              }}
            >
              Leave the game
            </Button>
          </div>
        </Sheet>
      )}
      {open?.sheet === 'mode' && (
        <Sheet title={modeTexts[view.mode].name} onClose={close}>
          <ModeRules mode={view.mode} />
        </Sheet>
      )}
      {open?.sheet === 'leave' && (
        <Sheet title="Leave the game?" onClose={close}>
          <p>
            {client.practice
              ? 'This practice game ends.'
              : watching
                ? 'You stop watching. The others keep playing.'
                : 'The computer plays your cards until the end, so the others can finish.'}
          </p>
          <div className="stack">
            <Button className="main" onClick={onLeave}>
              Leave
            </Button>
            <Button onClick={close}>Stay</Button>
          </div>
        </Sheet>
      )}
      {facing && (
        <FaceOff
          view={view}
          base={base}
          name={name}
          people={people}
          wins={wins}
          onDone={() => {
            setFacing(false);
            doneReading();
          }}
        />
      )}
      {reading && (
        <RoleSheet
          opening
          view={view}
          player={me}
          secret={secret}
          name={name}
          onClose={() => {
            setReading(false);
            doneReading();
          }}
        />
      )}
      <img hidden src={picture(wide ? 'dusk-wide' : 'dusk')} alt="" />
    </section>
  );
}

function buyingText(view: GameView, { slot, as }: Buying): string {
  const effect = view.offers.find((o) => o.slot === slot)?.goods;
  return as ? library.cards[as].text : effect ? library.goods[effect].text : '';
}

/** One event makes players choose among their own gear, but not the loaded kind or the kind for a later turn. */
const blueOnly = (p: PlayerView): PlayerView => ({
  ...p,
  handCount: 0,
  gear: p.gear.filter((c) => isBlue(c.effect)),
});

function watchNote(room: RoomView, seats: { id: string }[]): string {
  return seats.some((s) => s.id === room.you)
    ? 'You missed 2 turns in a row, so the computer finishes your hand.'
    : 'You get a free seat before the next game.';
}

/** Whether the viewer played, laid down or gave up the card, so they need no look at it. */
const isOwn = (event: ViewEvent, you: number | null): boolean =>
  you !== null &&
  event.type !== 'fate' &&
  event.type !== 'took' &&
  event.type !== 'removed' &&
  'seat' in event &&
  event.seat === you;

function useLatestLine(state: ClientState, view: GameView, seats: { name: string }[]): string {
  const [first] = useState(() => {
    const names = namesFor(view, seats);
    for (const { event } of [...state.log].reverse()) {
      const text = describe(event, view.you, names);
      if (text) return text;
    }
    return '';
  });
  return first;
}

function PlayerInfo({
  view,
  seat,
  title,
  member,
  onClose,
}: {
  view: GameView;
  seat: number;
  title: string;
  member: MemberView | undefined;
  onClose: () => void;
}) {
  const player = view.players[seat];
  return (
    player && (
      <PlayerSheet
        player={player}
        title={title}
        you={seat === view.you}
        reach={view.reach}
        member={member}
        onClose={onClose}
      />
    )
  );
}

function Loot({
  view,
  open,
  hands,
  title,
  onPick,
  onClose,
}: {
  view: GameView;
  open: Extract<Open, { sheet: 'loot' }>;
  /** Whether a hand card can be chosen too. */
  hands: boolean;
  title: string;
  onPick: (pick: 'hand' | number) => void;
  onClose: () => void;
}) {
  const whole = view.players[open.seat];
  const move = view.moves.find((m) => m.card === open.card);
  const effect =
    move?.as ??
    [...view.hand, ...(view.players[view.you ?? -1]?.gear ?? [])].find((c) => c.id === open.card)
      ?.effect;
  const player = whole && {
    ...whole,
    gear: whole.gear.filter((c) => !effect || canLoot(effect, c.effect)),
  };
  // The turn can end while the sheet is open.
  if (!player || view.turn !== view.you) return null;
  if (open.card !== null && !view.moves.some((m) => m.card === open.card)) return null;
  return (
    <LootSheet
      player={hands ? player : { ...player, handCount: 0 }}
      name={title}
      verb={open.verb}
      onPick={onPick}
      onClose={onClose}
    />
  );
}
