import { deckFrom } from '../../deck-list';
import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

const deck = deckFrom({
  ricochet_shot: '8C JD',
  bounty_poster: '6H QS',
  misfire: '4S 10C',
  quickdraw_holster: '9D',
  water_canteen: '7H',
  sawed_off: 'KC',
  bulletproof_vest: '5S AH',
  false_alarm: '3D 8S',
});

/** Cards and characters that the owner of this game made up. */
export const whateverBruh: Expansion = {
  manifest: {
    id: 'whatever-bruh',
    version: '1.0.0',
    displayName: 'Whatever bruh..',
    description: 'Ricochets, bounty posters and false alarms, made up for this game.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'whatever-bruh',
  },
  adds: '2 characters, 13 cards of our own',
  deck,
  characters: castOf(characters),
};
