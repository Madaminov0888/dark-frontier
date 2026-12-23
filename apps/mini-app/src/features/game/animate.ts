import type { ViewEvent } from '@dark-frontier/game-domain';
import type { Spot, TableScene } from '../../game-renderer/table-scene';

const CENTER: Spot = [0.5, 0.5];
const BETWEEN_CARDS_MS = 130;
/** Long enough to read a checked card before anything comes of it. */
export const REVEAL_MS = 1_000;
/** The viewer sits below the table, so shots at them land on its edge. */
const EDGE = { phone: 0.93, wide: 0.68 };

/** Turns events into card flights and shots. `shooter` is who attacked last, before these events. */
export function animate(
  scene: TableScene,
  events: ViewEvent[],
  spot: (seat: number) => Spot,
  shooter: number | null,
  wide: boolean,
): number | null {
  const onTable = ([x, y]: Spot): Spot => [x, Math.min(y, wide ? EDGE.wide : EDGE.phone)];
  let source = shooter;
  let wait = 0;
  let cold = false;
  const later = (run: () => void, gap = BETWEEN_CARDS_MS) => {
    if (wait === 0) run();
    else setTimeout(run, wait);
    wait += gap;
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
      case 'gave':
        later(() => {
          scene.fly(event.card, spot(event.seat), spot(event.to));
        });
        break;
      case 'removed':
        later(() => {
          scene.fly(event.card, spot(event.from), 'pile');
        });
        break;
      case 'played':
      case 'saved':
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
      case 'boarded':
        later(() => {
          scene.fly(event.card, 'deck', spot(event.target));
        });
        break;
      case 'traded':
        later(() => {
          scene.fly(event.gave, spot(event.seat), spot(event.other));
        });
        later(() => {
          scene.fly(event.got, spot(event.other), spot(event.seat));
        });
        break;
      case 'bombPassed':
      case 'dynamitePassed':
        later(() => {
          scene.fly(event.card, spot(event.from), spot(event.to));
        });
        break;
      case 'fate':
        // The table shows the cards large while they turn over.
        wait += REVEAL_MS;
        for (const card of event.cards)
          later(() => {
            scene.lay(card);
          }, 0);
        break;
      case 'mended':
      case 'discarded':
        for (const card of event.cards)
          later(() => {
            scene.fly(card, spot(event.seat), 'pile');
          });
        break;
      case 'guessed':
        later(() => {
          scene.fly(event.card, 'deck', event.good ? spot(event.seat) : 'pile');
        }, 600);
        break;
      case 'swapped':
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
      case 'haunted':
        if (event.card) {
          const lost = event.card;
          later(() => {
            scene.fly(lost, spot(event.target), 'pile');
          });
        }
        break;
      case 'night':
        cold = true;
        break;
      case 'hit': {
        if (cold) {
          cold = false;
          break;
        }
        const from =
          event.source === null || event.source === event.seat ? CENTER : spot(event.source);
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
