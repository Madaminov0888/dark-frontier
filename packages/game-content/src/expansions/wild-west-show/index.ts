import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

export const wildWestShow: Expansion = {
  manifest: {
    id: 'wild-west-show',
    version: '0.1.0',
    displayName: 'Wild West Show',
    description: 'A show with its own rules. Stagecoach and Wells Fargo bring on the next act.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'wild-west-show',
  },
  adds: '8 characters, 10 events',
  deck: [],
  characters: castOf(characters),
  events: {
    when: 'coach',
    cards: [
      'bone_orchard',
      'darling_valentine',
      'dorothy_rage',
      'gag',
      'helena_zontero',
      'lady_rose',
      'miss_susanna',
      'sacagaway',
      'showdown',
    ],
    last: 'wild_west_show',
  },
};
