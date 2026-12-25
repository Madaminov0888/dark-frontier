import type { Card, GameEvent, ViewEvent } from '@dark-frontier/game-domain';

/** A checked card: it turns over, everybody reads it, and then its result happens. */
export const REVEAL_MS = 4_000;
/** One card that somebody played, took or lost, shown large with one line of text. */
export const CARD_MS = 2_400;
const MORE_CARDS_MS = 400;
const LINE_MS = 1_300;

/** One thing the table looks at before the next one starts. */
export interface Beat<E> {
  events: E[];
  /** Cards to show large. `null` is a card this player may not see. */
  cards: (Card | null)[];
  /** How long it stays on screen. */
  ms: number;
}

function cardsOf(event: GameEvent | ViewEvent): (Card | null)[] {
  switch (event.type) {
    case 'played':
    case 'equipped':
    case 'answered':
    case 'saved':
    case 'took':
    case 'removed':
    case 'gave':
    case 'revealed':
    case 'boarded':
    case 'guessed':
    case 'ordered':
      return [event.card];
    case 'haunted':
      return event.card ? [event.card] : [];
    case 'traded':
      return [event.gave, event.got];
    case 'fate':
    case 'mended':
    case 'ability':
    case 'discarded':
      return event.cards;
    case 'drew':
      return event.from === 'discard' || event.from === 'draft' ? event.cards : [];
    default:
      return [];
  }
}

function lengthOf(event: GameEvent | ViewEvent, cards: number): number {
  switch (event.type) {
    case 'fate':
      return REVEAL_MS;
    // As long as a new event card covers the table.
    case 'event':
      return 3_200;
    case 'out':
      return 2_400;
    // Their card or the hit says it already.
    case 'draft':
    case 'night':
      return 0;
    case 'attacked':
      return ['mass_shot', 'mass_shot_discard', 'trick'].includes(event.attack) ? 0 : LINE_MS;
    case 'nuggets':
    case 'tokens':
      return 700;
    default:
      return cards > 0 ? CARD_MS + Math.min(cards - 1, 4) * MORE_CARDS_MS : LINE_MS;
  }
}

/**
 * Splits what just happened into beats. The app shows them one after another, and the room makes
 * computer players wait for the same time, so nobody moves before the table has seen the last move.
 */
export function beats<E extends GameEvent | ViewEvent>(events: readonly E[]): Beat<E>[] {
  const all: Beat<E>[] = [];
  let open = false;
  for (const event of events) {
    const cards = cardsOf(event);
    const last = all.at(-1);
    if (open && last && (event.type === 'attacked' || event.type === 'hit')) {
      last.events.push(event);
      last.ms = Math.max(last.ms, lengthOf(event, 0));
    } else all.push({ events: [event], cards, ms: lengthOf(event, cards.length) });
    // "Rex shoots at Ida" belongs to the BANG! card, and the night to the health it costs.
    open =
      event.type === 'night' ||
      (event.type === 'played' && (event.card.effect === 'shot' || event.card.effect === 'duel'));
  }
  return all;
}

/** How long the table needs to see all of it. */
export const watchMs = (events: readonly GameEvent[]): number =>
  beats(events).reduce((sum, beat) => sum + beat.ms, 0);

/** The part of it that keeps everyone in suspense, which is not taken off anybody's clock. */
export const revealMs = (events: readonly GameEvent[]): number =>
  events.filter((e) => e.type === 'fate').length * REVEAL_MS;
