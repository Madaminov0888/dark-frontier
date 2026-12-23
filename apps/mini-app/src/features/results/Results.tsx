import { endings } from '@dark-frontier/game-content';
import type { GameView } from '@dark-frontier/game-domain';
import { face, picture } from '../../design/design';
import { useScreen } from '../../ui/screen';
import { Button } from '../../ui/ui';
import { roleName } from '../game/words';

export function Results({
  view,
  seats,
  practice,
  onAgain,
  onLobby,
  onHome,
}: {
  view: GameView;
  seats: { name: string }[];
  practice: boolean;
  onAgain: () => void;
  onLobby: () => void;
  onHome: () => void;
}) {
  const { wide } = useScreen();
  const { result } = view;
  if (!result) return null;
  const { you } = view;
  const won = you !== null && result.winners.includes(you);
  return (
    <section className="screen results">
      <img className="bg" src={picture(wide ? 'dusk-wide' : 'dusk')} alt="" />
      <header>
        <h1>{endings[result.side].title}</h1>
        <p>
          {you === null ? '' : won ? 'You win. ' : 'You lose. '}
          {endings[result.side].text}
        </p>
      </header>
      <div className="acts">
        <ul className="roster">
          {view.players.map((p) => (
            <li key={p.seat} className={result.winners.includes(p.seat) ? 'won' : ''}>
              <img src={face(p.character)} alt="" />
              <b>{p.seat === you ? 'You' : seats[p.seat]?.name}</b>
              <small>{p.role && p.role !== 'loner' && roleName(p.role)}</small>
            </li>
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
          <div>
            <dt>Players out</dt>
            <dd>{view.players.filter((p) => !p.alive).length}</dd>
          </div>
        </dl>
        {practice ? (
          <Button className="main big" onClick={onAgain}>
            Play again
          </Button>
        ) : (
          <Button className="main big" onClick={onLobby}>
            Back to the room
          </Button>
        )}
        {practice ? (
          <Button onClick={onLobby}>Back to the lobby</Button>
        ) : (
          <Button onClick={onHome}>Leave room</Button>
        )}
      </div>
    </section>
  );
}
