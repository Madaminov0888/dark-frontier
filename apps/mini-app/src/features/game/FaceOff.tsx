import type { GameView } from '@dark-frontier/game-domain';
import type { MemberView, Person } from '@dark-frontier/shared-contracts';
import { useEffect, useRef } from 'react';
import { picture } from '../../design/design';
import { Avatar } from '../../ui/people';
import { useScreen } from '../../ui/screen';
import type { NameOf } from './words';

const SHOWN_MS = 3_200;

/** Opens a duel: both fighters with their abilities, before the first card. A tap skips it. */
export function FaceOff({
  view,
  base,
  name,
  people,
  wins,
  onDone,
}: {
  view: GameView;
  /** The seat at the bottom edge. */
  base: number;
  name: NameOf;
  people: (Person | MemberView)[];
  /** Duels won so far, by seat. */
  wins: number[];
  onDone: () => void;
}) {
  const { wide } = useScreen();
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    window.Sound.fx('duel');
    const timer = setTimeout(() => {
      done.current();
    }, SHOWN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  const fighter = (seat: number, side: string) => {
    const player = view.players[seat];
    const person = people[seat];
    if (!player) return null;
    return (
      <span className={`fighter ${side}`}>
        <img src={window.Cards.person(player.character)} alt="" />
        <b>
          {person && <Avatar person={person} size="mid" bot={'bot' in person && person.bot} />}
          {name(seat)}
        </b>
      </span>
    );
  };
  const other = 1 - base;
  const played = wins.some((n) => n > 0);
  return (
    <button type="button" className="faceoff" aria-label="Start the duel" onClick={onDone}>
      <img className="bg" src={picture(wide ? 'dusk-wide' : 'dusk')} alt="" />
      {fighter(other, 'them')}
      <span className="versus">
        <b>{played ? `${String(wins[base] ?? 0)} : ${String(wins[other] ?? 0)}` : 'Duel'}</b>
        <small>
          {view.turn === view.you ? 'You draw first' : `${name(view.turn)} draws first`}
        </small>
      </span>
      {fighter(base, 'us')}
    </button>
  );
}
