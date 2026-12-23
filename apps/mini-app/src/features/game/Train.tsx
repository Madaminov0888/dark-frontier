import { library } from '@dark-frontier/game-content';
import type { GameView } from '@dark-frontier/game-domain';
import { picture } from '../../design/design';
import { Button, Sheet } from '../../ui/ui';
import { cardName } from './words';

type Train = NonNullable<GameView['train']>;

/** The station next to a railcar, counted from the locomotive. */
const stationOf = ({ stations, at }: Train, car: number) => stations[at - 1 - car];

/** The locomotive and what follows it, always on the table. */
export function TrainTag({ view, onOpen }: { view: GameView; onOpen: () => void }) {
  const { train } = view;
  if (!train) return null;
  const open = view.canAdvance || view.fares.some((f) => !f.blocked);
  const left = train.stations.length - train.at;
  return (
    <button
      id="train"
      type="button"
      className={open ? 'open' : ''}
      aria-label={`The train. Railcars: ${train.cars.map((c) => cardName(c.effect)).join(', ')}. ${String(left)} to the end of the line`}
      onClick={onOpen}
    >
      {[...train.cars.keys()].reverse().map((i) => {
        const car = train.cars[i];
        const station = stationOf(train, i);
        return (
          car && (
            <span key={car.id} className={station ? '' : 'wait'}>
              <img src={picture(`card-${car.effect}`)} alt="" />
              <b>{station ? library.stations[station].name : 'Not yet'}</b>
            </span>
          )
        );
      })}
      <span className="engine">
        <img src={picture(`engine-${train.engine}`)} alt="" />
        <b>{left === 1 ? 'Last stop' : `${String(left)} to go`}</b>
      </span>
    </button>
  );
}

export function TrainSheet({
  view,
  onMove,
  onBoard,
  onClose,
}: {
  view: GameView;
  onMove: () => void;
  onBoard: (car: number) => void;
  onClose: () => void;
}) {
  const { train, fares } = view;
  if (!train) return null;
  const riding = fares.length > 0;
  const engine = library.engines[train.engine];
  return (
    <Sheet title="The train" onClose={onClose}>
      <p>
        It moves one station at the start of every round. Once a turn you can take a railcar for
        what its station asks. The railcar lies in front of you like blue gear.
      </p>
      {view.canAdvance && (
        <div className="stack">
          <Button className="main" onClick={onMove}>
            Move the train one station
          </Button>
          <p className="hint">You can do this once a turn. Then you have to take a railcar.</p>
        </div>
      )}
      <ul className="list cars">
        <li>
          <img src={picture(`engine-${train.engine}`)} alt="" />
          <span>
            <b>{engine.name}</b>
            <small>{engine.text}</small>
          </span>
        </li>
        {train.cars.map((car, i) => {
          const station = stationOf(train, i);
          const fare = fares.find((f) => f.car === i);
          const sign = station && library.stations[station];
          const free = fare && fare.cards === 0 && station !== 'tombrock';
          return (
            <li key={car.id}>
              <img src={picture(`card-${car.effect}`)} alt="" />
              <span>
                <b>{cardName(car.effect)}</b>
                <small>{library.cards[car.effect].text}</small>
                <em>
                  {sign
                    ? `${sign.name}: ${free && !fare.blocked ? 'free for you' : `costs ${sign.pay}`}`
                    : 'Not at a station yet'}
                </em>
              </span>
              {riding && (
                <Button
                  className="sm"
                  disabled={!fare || fare.blocked !== null}
                  aria-label={`Take the ${cardName(car.effect)}`}
                  onClick={() => {
                    onBoard(i);
                  }}
                >
                  Take
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {!riding && <p className="hint">You can take one in your own turn, after you draw.</p>}
      <h3>The line</h3>
      <ol className="line">
        {train.stations.map((station, i) => (
          <li key={station} className={i === train.at ? 'here' : i < train.at ? 'past' : ''}>
            <b>{library.stations[station].name}</b>
            <small>{library.stations[station].pay}</small>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
