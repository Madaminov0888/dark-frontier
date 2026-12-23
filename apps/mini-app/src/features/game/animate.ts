import type { ViewEvent } from '@dark-frontier/game-domain';
import type { Spot, TableScene } from '../../game-renderer/table-scene';

const CENTER: Spot = [0.5, 0.5];
const BETWEEN_CARDS_MS = 130;
/** The viewer sits below the table, so shots at them land on its edge. */
const onTable = ([x, y]: Spot): Spot => [x, Math.min(y, 0.93)];

/** Turns events into card flights and shots. `shooter` is who attacked last, before these events. */
export function animate(
  scene: TableScene,
  events: ViewEvent[],
  spot: (seat: number) => Spot,
  shooter: number | null,
): number | null {
  let source = shooter;
  let wait = 0;
  const later = (run: () => void) => {
    if (wait === 0) run();
    else setTimeout(run, wait);
    wait += BETWEEN_CARDS_MS;
  };

  for (const event of events) {
    switch (event.type) {
      case 'drew': {
        const from =
          event.from === 'discard' ? 'pile' : event.from === 'draft' ? CENTER : ('deck' as const);
        for (const card of event.cards)
          later(() => {
            scene.fly(event.from === 'deck' ? null : card, from, spot(event.seat));
          });
        break;
      }
      case 'took':
        later(() => {
          scene.fly(event.card, spot(event.from), spot(event.seat));
        });
        break;
      case 'removed':
        later(() => {
          scene.fly(event.card, spot(event.from), 'pile');
        });
        break;
      case 'played':
      case 'answered':
        later(() => {
          scene.fly(event.card, spot(event.seat), 'pile');
        });
        if (event.type === 'answered' && event.safe && source !== null) {
          const from = source;
          later(() => {
            scene.shot(onTable(spot(from)), onTable(spot(event.seat)), false);
          });
        }
        break;
      case 'equipped':
        later(() => {
          scene.fly(event.card, spot(event.seat), spot(event.target));
        });
        break;
      case 'dynamitePassed':
        later(() => {
          scene.fly(event.card, spot(event.from), spot(event.to));
        });
        break;
      case 'fate':
        for (const card of event.cards)
          later(() => {
            scene.fly(card, 'deck', 'pile');
          });
        break;
      case 'mended':
      case 'discarded':
        for (const card of event.cards)
          later(() => {
            scene.fly(card, spot(event.seat), 'pile');
          });
        break;
      case 'inherited':
        later(() => {
          scene.fly(null, spot(event.from), spot(event.seat));
        });
        break;
      case 'attacked':
        source = event.source;
        break;
      case 'hit': {
        const from = event.source === null ? CENTER : spot(event.source);
        later(() => {
          scene.shot(onTable(from), onTable(spot(event.seat)), true);
        });
        break;
      }
      default:
    }
  }
  return source;
}
