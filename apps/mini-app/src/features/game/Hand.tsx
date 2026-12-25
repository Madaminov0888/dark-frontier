import type { Card } from '@dark-frontier/game-domain';
import { useEffect, useRef, useState } from 'react';
import { pip } from '../../design/design';
import { useScreen } from '../../ui/screen';
import { cardName } from './words';

const EDGE = 16;
/** Keep equal to `--card` in wide.css. */
const CARD_WIDE = 158;

/** Somebody else's hand, as a watcher sees it. */
export function ClosedHand({ count }: { count: number }) {
  const middle = (count - 1) / 2;
  return (
    <div id="hand" role="img" aria-label={`${String(count)} hidden cards`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="card shut"
          ref={(node) => {
            node?.style.setProperty('--r', `${String((i - middle) * 2.6)}deg`);
            node?.style.setProperty('--y', `${String(Math.abs(i - middle) * 3.4)}px`);
            node?.style.setProperty('--k', String(i - middle));
            node?.style.setProperty('--gap', String(Math.min(1, 3 / count)));
          }}
        >
          <img src={window.Cards.backUrl} alt="" draggable={false} />
        </span>
      ))}
    </div>
  );
}

/** The viewer's cards as a fan of whole cards that always fits the screen. */
export function Hand({
  cards,
  selected,
  answers,
  onCard,
  onInfo,
}: {
  cards: Card[];
  selected: number[];
  /** Cards that answer a shot, or `null` when the viewer is not being asked. */
  answers: number[] | null;
  onCard: (id: number) => void;
  onInfo: (card: Card) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, card: 106 });
  const { wide, unit } = useScreen();
  const cardWidth = wide ? CARD_WIDE * unit : size.card;
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, card: innerHeight <= 700 ? 96 : 106 });
    });
    observer.observe(box.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  const n = cards.length;
  const room = size.width - EDGE * 2;
  const gap = n > 1 ? Math.min(cardWidth + 6, (room - cardWidth) / (n - 1)) : 0;
  const start = EDGE + (room - (cardWidth + gap * (n - 1))) / 2;

  return (
    <div id="hand" ref={box}>
      {size.width > 0 &&
        cards.map((card, i) => {
          const middle = i - (n - 1) / 2;
          const on = selected.includes(card.id);
          const state = answers === null ? '' : answers.includes(card.id) ? 'ans' : 'dim';
          const place = (node: HTMLElement | null) => {
            node?.style.setProperty('--r', `${String(middle * (n > 7 ? 1.4 : 2.6))}deg`);
            node?.style.setProperty('--y', `${String(Math.abs(middle) * (n > 7 ? 1.6 : 3.4))}px`);
          };
          const style = { left: start + i * gap, zIndex: on ? 30 : i + 1 };
          return (
            <span key={card.id}>
              <button
                ref={place}
                type="button"
                className={`card ${on ? 'sel' : ''} ${state}`}
                style={style}
                aria-pressed={on}
                aria-label={cardName(card.effect)}
                onClick={() => {
                  onCard(card.id);
                }}
              >
                <img src={window.Cards.url(card.effect, pip(card))} alt="" draggable={false} />
              </button>
              {answers === null && (on || i === n - 1 || gap >= cardWidth) && (
                <span ref={place} className={`iw ${on ? 'sel' : ''}`} style={style}>
                  <button
                    type="button"
                    className="info"
                    aria-label={`More about ${cardName(card.effect)}`}
                    onClick={() => {
                      onInfo(card);
                    }}
                  >
                    <i>i</i>
                  </button>
                </span>
              )}
            </span>
          );
        })}
    </div>
  );
}
