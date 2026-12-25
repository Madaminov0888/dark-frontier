import {
  isDelayed,
  type CardEffect,
  type GameView,
  type PlayerView,
} from '@dark-frontier/game-domain';
import type { MemberView, Person } from '@dark-frontier/shared-contracts';
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { face, gearMark, picture, pip } from '../../design/design';
import type { TableScene } from '../../game-renderer/table-scene';
import { Avatar } from '../../ui/people';
import { useScreen } from '../../ui/screen';
import { Icon, Pips } from '../../ui/ui';
import { baseSeat, gearSide, othersFrom, spotOf } from './table-layout';
import { drawRing } from './turn-ring';
import { Nuggets } from './Market';
import { Tokens } from './Tokens';
import type { Shown } from './useShow';
import { VerdictText } from './VerdictText';
import { cardName, goodsName, presence, roleName, type NameOf } from './words';

const FAN_MAX = 8;
/** Waits that light up the player they are about. */
const HITS = ['attack', 'duel', 'roulette', 'dying', 'check'];

export function Table({
  view,
  name,
  people,
  members,
  seconds,
  lit,
  chosen,
  mark,
  canDraw,
  check,
  shown,
  scene,
  onSeat,
  onDraw,
  onCheck,
  children,
}: {
  view: GameView;
  name: NameOf;
  /** By seat. */
  people: (Person | MemberView)[];
  /** By seat. `undefined` when that person has left the room. */
  members: (MemberView | undefined)[];
  /** Seconds left to answer a shot, or `null` when nobody is answering one. */
  seconds: number | null;
  /** Seats that can be chosen now, or `null` when nothing is being aimed. */
  lit: number[] | null;
  /** Seats picked so far for a card that hits several, and what to call them. */
  chosen: number[];
  mark: string;
  canDraw: boolean;
  /** Whose tap turns over the top card, while a barrel, jail or dynamite waits for it. */
  check: 'mine' | 'theirs' | null;
  /** What the table is looking at. */
  shown: Shown;
  scene: RefObject<TableScene | null>;
  onSeat: (seat: number) => void;
  onDraw: () => void;
  onCheck: () => void;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { pending: w } = view;
  const you = baseSeat(view);
  const count = view.players.length;
  const { wide, unit } = useScreen();
  const others = othersFrom(you, view.order);
  const turning = shown.check && shown.cards.length > 0;
  const aim =
    w?.source != null
      ? {
          from: spotOf(w.source, you, view.order, wide),
          to: spotOf(w.target, you, view.order, wide),
        }
      : null;

  useScene(box, scene, view, wide);
  useRing(box, view, others, wide ? unit * 1.35 : 1, wide);

  return (
    <div id="table" ref={box}>
      <svg id="ring" aria-hidden="true" />
      <div id="seats" className={`n${String(count - 1)}`}>
        {aim && (
          <svg className="aimline" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            {['a', 'b'].map((c) => (
              <line
                key={c}
                className={c}
                x1={aim.from[0]}
                y1={aim.from[1]}
                x2={aim.to[0]}
                y2={aim.to[1]}
              />
            ))}
          </svg>
        )}
        {others.map((seat) => {
          const p = view.players[seat];
          if (!p) return null;
          return (
            <Foe
              key={seat}
              player={p}
              name={name(seat)}
              person={people[seat]}
              member={members[seat]}
              players={count}
              spot={spotOf(seat, you, view.order, wide)}
              wide={wide}
              gold={view.market.length > 0}
              active={view.turn === seat && !view.result && w?.kind !== 'haunt'}
              ghost={p.ghost || (w?.kind === 'haunt' && w.target === seat)}
              hit={w?.target === seat && HITS.includes(w.kind)}
              seconds={w?.target === seat && HITS.includes(w.kind) ? seconds : null}
              lit={lit?.includes(seat) ?? null}
              chosen={chosen.includes(seat) ? mark : null}
              onClick={() => {
                onSeat(seat);
              }}
            />
          );
        })}
      </div>
      {(check ?? turning) && <div className="hush" aria-hidden="true" />}
      <button
        id="deckb"
        type="button"
        className={check ? 'beat' : ''}
        aria-label={check === 'mine' ? 'Check the top card' : `Draw ${String(view.draws)} cards`}
        disabled={!canDraw && check !== 'mine'}
        onClick={check === 'mine' ? onCheck : onDraw}
      >
        {check === 'mine' ? <span>Check</span> : canDraw && <span>Draw {view.draws}</span>}
      </button>
      {/* A choice for everybody already fills the middle of the table. */}
      {shown.cards.length > 0 && (turning || !children) && (
        <div
          className={`turned ${turning ? 'check' : ''}`}
          key={`cards${String(shown.key)}`}
          ref={(node) => {
            node?.style.setProperty('--hold', `${String(shown.ms)}ms`);
            node?.style.setProperty('--n', String(shown.cards.length));
          }}
        >
          {shown.cards.map((c, i) => (
            <span key={c?.id ?? `hidden${String(i)}`}>
              <img src={window.Cards.backUrl} alt="" />
              {c && <img src={window.Cards.url(c.effect, pip(c))} alt="" />}
            </span>
          ))}
        </div>
      )}
      {children}
      <p id="say" key={shown.key} className={`pop ${turning ? 'check' : ''}`} aria-live="polite">
        {/* Nothing at all without a text, so the empty line stays hidden. */}
        {shown.text && `${shown.text} `}
        {shown.verdict && <VerdictText verdict={shown.verdict} />}
      </p>
    </div>
  );
}

function Foe({
  player: p,
  name,
  person,
  member,
  players,
  spot,
  wide,
  gold,
  active,
  ghost,
  hit,
  seconds,
  lit,
  chosen,
  onClick,
}: {
  player: PlayerView;
  name: string;
  person: Person | undefined;
  member: MemberView | undefined;
  players: number;
  spot: readonly [number, number];
  wide: boolean;
  /** Whether nuggets are in the game. */
  gold: boolean;
  active: boolean;
  /** Out, but choosing somebody to help or haunt. */
  ghost: boolean;
  /** Shot at, or checking a card. */
  hit: boolean;
  seconds: number | null;
  lit: boolean | null;
  /** What the player was picked for, if they were. */
  chosen: string | null;
  onClick: () => void;
}) {
  const tag = presence(member);
  const shown = Math.min(p.handCount, FAN_MAX);
  const classes = [
    'foe',
    p.alive ? '' : 'out',
    active ? 'now' : '',
    hit ? 'hit' : '',
    lit === null ? '' : lit ? 'aim' : 'far',
    chosen ? 'chosen' : '',
    ghost ? 'ghost' : '',
    p.role === 'red' || p.role === 'blue' ? `sash-${p.role}` : '',
  ];
  const gearNames = p.gear.map((c) => cardName(c.effect)).join(', ') || 'none';
  return (
    <button
      type="button"
      className={classes.join(' ')}
      style={{ left: `${String(spot[0] * 100)}%`, top: `${String(spot[1] * 100)}%` }}
      aria-label={
        p.alive
          ? `${name}, ${String(p.hp)} health, ${String(p.handCount)} cards${p.distance === null ? '' : `, distance ${String(p.distance)}`}, gear: ${gearNames}`
          : `${name}, out`
      }
      onClick={onClick}
    >
      <img src={face(p.character)} alt="" />
      {(p.role === 'sheriff' || p.role === 'legend') && (
        <i className="badge" title={roleName(p.role)}>
          <Icon name="star" />
        </i>
      )}
      {p.alive && (
        <span className="fan" aria-hidden="true">
          {Array.from({ length: shown }, (_, k) => (
            <i
              key={k}
              ref={(node) => {
                node?.style.setProperty('--k', String(k - (shown - 1) / 2));
                const card = p.open?.[k];
                if (node)
                  node.style.backgroundImage = card ? `url(${picture(`card-${card.effect}`)})` : '';
              }}
            />
          ))}
          <u>{p.handCount}</u>
        </span>
      )}
      {gold && p.alive && <Nuggets count={p.nuggets} />}
      {p.tokens > 0 && <Tokens count={p.tokens} />}
      {seconds !== null && <i className="ct">{seconds}</i>}
      <span
        className={`fg ${gearSide(spot, players, wide)}`}
        ref={(node) => {
          node?.style.setProperty('--n', String(p.gear.length + p.goods.length));
        }}
      >
        {p.gear.map((c, i) => (
          <GearTag key={c.id} effect={c.effect} load={p.loads[i] ?? 0} />
        ))}
        {p.goods.map((effect) => (
          <i key={effect} title={goodsName(effect)} className="goods">
            <img src={picture(`goods-${effect}`)} alt="" />
          </i>
        ))}
      </span>
      {lit !== null && p.distance !== null && (
        <em className="ds">
          {chosen ?? `Distance ${String(p.distance)}`}
          {!chosen && p.parts && p.parts.further.length + p.parts.closer.length > 0 && (
            <small>
              {' '}
              ({[...p.parts.further.map(() => '+1'), ...p.parts.closer.map(() => '−1')].join(' ')})
            </small>
          )}
        </em>
      )}
      <b className="who">
        {person && <Avatar person={person} bot={tag === 'computer' || member?.bot === true} />}
        <span>{name}</span>
      </b>
      {p.ghost ? (
        <small>Ghost</small>
      ) : p.alive ? (
        <Pips value={p.hp} of={p.maxHp} />
      ) : (
        <small>{p.role && p.role !== 'loner' ? `${roleName(p.role)}, out` : 'Out'}</small>
      )}
      {tag !== 'here' && p.alive && !member?.bot && (
        <em className="away">{tag === 'away' ? 'Away' : 'Computer'}</em>
      )}
    </button>
  );
}

/** `load` is how many tokens lie on it. */
function GearTag({ effect, load }: { effect: CardEffect; load: number }) {
  return (
    <i title={cardName(effect)} className={isDelayed(effect) ? 'later' : load > 0 ? 'loaded' : ''}>
      <img src={picture(`card-${effect}`)} alt="" />
      <u>{gearMark(effect)}</u>
      {load > 0 && <s>{load}</s>}
    </i>
  );
}

/** Mounts the moving picture under the seats. The game stays playable if it cannot start. */
function useScene(
  box: RefObject<HTMLDivElement | null>,
  scene: RefObject<TableScene | null>,
  view: GameView,
  wide: boolean,
) {
  const top = useRef(view.discardTop);
  useEffect(() => {
    top.current = view.discardTop;
  });
  useEffect(() => {
    let gone = false;
    let mounted: TableScene | null = null;
    const host = box.current;
    if (!host) return;
    import('../../game-renderer/table-scene')
      .then((module) => module.mountTableScene(host, wide))
      .then((ready) => {
        if (gone) {
          ready.destroy();
          return;
        }
        mounted = ready;
        scene.current = ready;
        if (top.current) ready.lay(top.current);
      })
      .catch((error: unknown) => {
        console.warn('The table effects did not start.', error);
      });
    return () => {
      gone = true;
      scene.current = null;
      mounted?.destroy();
    };
  }, [box, scene, wide]);
}

/** Redraws the turn arrows after every change, once the seats have their final places. */
function useRing(
  box: RefObject<HTMLDivElement | null>,
  view: GameView,
  others: number[],
  /** Pixels on screen for each pixel of the drawing. */
  scale: number,
  wide: boolean,
) {
  const draw = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    draw.current = () => {
      const table = box.current;
      const ring = table?.querySelector('#ring');
      if (!table || !ring || !table.clientWidth) return;
      const width = table.clientWidth / scale;
      const height = table.clientHeight / scale;
      const you = baseSeat(view);
      const origin = table.getBoundingClientRect();
      const taken = Array.from(
        table.querySelectorAll('.foe>img,.foe>b,.foe>.pips,.foe>small,.foe .fg i,.fan'),
        (node) => node.getBoundingClientRect(),
      )
        .filter((r) => r.width > 0)
        .map(
          (r) =>
            [
              (r.left - origin.left) / scale,
              (r.top - origin.top) / scale,
              (r.right - origin.left) / scale,
              (r.bottom - origin.top) / scale,
            ] as const,
        );
      const seats = [you, ...others].flatMap((seat) => {
        const p = view.players[seat];
        if (!p?.alive) return [];
        const [x, y] = spotOf(seat, you, view.order, wide);
        const here: [number, number] = [x * width, y * height];
        const mine = seat === you;
        const edge = wide ? height * 0.7 : height - 8;
        return [
          {
            from: mine ? ([width * 0.26, edge] as [number, number]) : here,
            to: mine ? ([width * 0.74, edge] as [number, number]) : here,
            distance: p.distance,
            inReach: p.inReach,
            active: seat === view.turn,
          },
        ];
      });
      ring.setAttribute('viewBox', `0 0 ${String(width)} ${String(height)}`);
      ring.innerHTML = drawRing(width, height, seats, taken, wide);
    };
    draw.current();
  });
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(() => {
      draw.current();
    });
    observer.observe(box.current);
    return () => {
      observer.disconnect();
    };
  }, [box]);
}
