import type { GameView, ViewEvent } from '@dark-frontier/game-domain';

/**
 * Plays what everyone at the table hears. It works only from events that all players see, so a sound
 * never tells who holds which card.
 */
export function playSounds(events: ViewEvent[], view: GameView): void {
  const { Sound } = window;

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
        if (event.test === 'barrel' && event.good) Sound.fx('miss', 0.3);
        if (event.test === 'dynamite' && !event.good) Sound.fx('shot', 0.3);
        break;
      case 'answered':
        if (event.safe) {
          Sound.fx('miss');
          Sound.fx('dodge', 0.05);
        }
        break;
      case 'hit':
        Sound.fx('shot');
        Sound.fx('hit', 0.12);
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
