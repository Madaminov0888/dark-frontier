import { deckFrom } from '../../deck-list';
import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

const deck = deckFrom({
  aim: '6C',
  backfire: 'QC',
  bandidos: 'QD',
  bounty: '9C',
  escape: '3H',
  fanning: '2S',
  ghost: '9S 10S',
  last_call: '8D',
  lemat: '4D',
  poker: 'JH',
  rattlesnake: '7H',
  saved: '5H',
  shotgun: 'KS',
  tomahawk: 'AD',
  tornado: 'AC',
});

export const valleyOfShadows: Expansion = {
  manifest: {
    id: 'valley-of-shadows',
    version: '0.1.0',
    displayName: 'The Valley of Shadows',
    description: 'Ghosts, snakes and tricks that strike back.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'valley-of-shadows',
  },
  adds: '8 characters, 16 cards',
  deck,
  characters: castOf(characters),
};
