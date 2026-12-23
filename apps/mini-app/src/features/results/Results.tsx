import { endings } from '@dark-frontier/game-content';
import type { GameView } from '@dark-frontier/game-domain';
import { Fragment } from 'react';
import { face, picture } from '../../design/design';
import { useScreen } from '../../ui/screen';
import { Button } from '../../ui/ui';
import { duelEnd, roleName } from '../game/words';

export function Results({
  view,
  seats,
  wins,
  practice,
  onAgain,
  onLobby,
  onHome,
}: {
  view: GameView;
  seats: { name: string }[];
  /** Duels won in this room, by seat. */
  wins: number[];
  practice: boolean;
  onAgain: () => void;
  onLobby: () => void;
  onHome: () => void;
}) {
  const { wide } = useScreen();
  const { result } = view;
  if (!result) return null;
  const { you } = view;
  const duel = view.players.length === 2;
  const nameOf = (seat: number) => (seat === you ? 'You' : (seats[seat]?.name ?? 'Stranger'));
  const won = you !== null && result.winners.includes(you);
  return (
    <section className="screen results">
      <img className="bg" src={picture(wide ? 'dusk-wide' : 'dusk')} alt="" />
      <header>
        <h1>{duel ? duelEnd(result.winners[0] ?? 0, nameOf) : endings[result.side].title}</h1>
        <p>
          {duel
            ? 'The dust settles, and only one is standing.'
            : `${you === null ? '' : won ? 'You win. ' : 'You lose. '}${endings[result.side].text}`}
        </p>
      </header>
      <div className="acts">
        <ul className={`roster ${duel ? 'pair' : ''}`}>
          {view.players.map((p) => (
            <Fragment key={p.seat}>
              {duel && p.seat === 1 && (
                <li className="score" aria-label="Duels won">
                  {wins.join(' : ')}
                </li>
              )}
              <li className={result.winners.includes(p.seat) ? 'won' : ''}>
                <img src={face(p.character)} alt="" />
                <b>{nameOf(p.seat)}</b>
                <small>{p.role && p.role !== 'loner' && roleName(p.role)}</small>
              </li>
            </Fragment>
          ))}
        </ul>
        <dl>
          <div>
            <dt>Rounds</dt>
            <dd>{view.round}</dd>
          </div>
          {you !== null && (
            <div>
              <dt>Your shots</dt>
              <dd>{view.players[you]?.shotsFired ?? 0}</dd>
            </div>
          )}
          {!duel && (
            <div>
              <dt>Players out</dt>
              <dd>{view.players.filter((p) => !p.alive).length}</dd>
            </div>
          )}
        </dl>
        {practice ? (
          <Button className="main big" onClick={onAgain}>
            {duel ? 'Rematch' : 'Play again'}
          </Button>
        ) : (
          <Button className="main big" onClick={duel ? onAgain : onLobby}>
            {duel ? 'Rematch' : 'Back to the room'}
          </Button>
        )}
        {practice ? (
          <Button onClick={onLobby}>Back to the lobby</Button>
        ) : (
          <Button onClick={duel ? onLobby : onHome}>
            {duel ? 'Back to the room' : 'Leave room'}
          </Button>
        )}
      </div>
    </section>
  );
}
