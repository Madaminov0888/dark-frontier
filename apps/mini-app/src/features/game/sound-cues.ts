import type { GameView, ViewEvent } from '@dark-frontier/game-domain';

/** Seconds. The same length as `turn-over` in beta.css. */
const TURN_OVER = 0.9;

/**
 * Plays what everyone at the table hears during one beat. It works only from events that all players see, so a sound
 * never tells who holds which card.
 */
export function playSounds(events: ViewEvent[], view: GameView): void {
  const { Sound } = window;
  let cold = false;

  for (const event of events) {
    switch (event.type) {
      case 'turn':
        if (event.seat === view.you) Sound.fx('turn');
        break;
      case 'started':
      case 'reshuffled':
        Sound.fx('shuffle');
        break;
      case 'drew':
        Sound.fx('draw');
        break;
      case 'took':
      case 'removed':
        Sound.fx('steal');
        break;
      case 'played':
        if (event.card.effect === 'draw_two' || event.card.effect === 'draw_three')
          Sound.fx('supply');
        else if (event.card.effect === 'mass_heal') Sound.fx('fire');
        else Sound.fx('card');
        break;
      case 'equipped':
        Sound.fx('card');
        Sound.fx(event.card.effect === 'dynamite' ? 'fuse' : 'gear', 0.2);
        break;
      case 'dynamitePassed':
        Sound.fx('fuse');
        break;
      case 'attacked':
        if (event.attack === 'duel') Sound.fx('duel');
        break;
      case 'fate':
        Sound.fx('draw');
        // Heard once the card has turned over.
        if (event.test === 'barrel' && event.good) Sound.fx('miss', TURN_OVER);
        break;
      case 'answered':
        if (event.safe) {
          Sound.fx('miss');
          Sound.fx('dodge', 0.05);
        }
        break;
      case 'haunted':
        if (event.card) Sound.fx('steal');
        break;
      case 'boarded':
      case 'traded':
        Sound.fx('gear', 0.2);
        break;
      case 'terminus':
        Sound.fx('bell', 0.3);
        break;
      case 'spent':
        Sound.fx('gear');
        break;
      case 'bombPassed':
        Sound.fx('fuse');
        break;
      case 'kept':
        Sound.fx('card', 0.3);
        break;
      case 'bought':
      case 'found':
        Sound.fx('gear');
        break;
      case 'cracked':
        Sound.fx('steal');
        break;
      case 'gave':
      case 'moved':
        Sound.fx('card');
        break;
      case 'roles':
        Sound.fx('shuffle', 1);
        break;
      case 'saved':
        Sound.fx('dodge');
        break;
      case 'faded':
        Sound.fx('out');
        break;
      case 'event':
        Sound.fx('bell');
        break;
      case 'guessed':
        Sound.fx('draw');
        break;
      case 'swapped':
        Sound.fx('shuffle');
        break;
      case 'night':
        cold = true;
        break;
      case 'hit':
        // Nobody fires when the night costs health.
        if (!cold) Sound.fx('shot');
        Sound.fx('hit', 0.12);
        cold = false;
        break;
      case 'healed':
        Sound.fx('heal', 0.2);
        break;
      case 'out':
        Sound.fx('out', 0.3);
        break;
      case 'ended': {
        const winners = view.result?.winners ?? [];
        Sound.fx(view.you === null || winners.includes(view.you) ? 'win' : 'lose', 0.6);
        break;
      }
      default:
    }
  }
}
