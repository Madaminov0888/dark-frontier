import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

export const goldRush: Expansion = {
  manifest: {
    id: 'gold-rush',
    version: '0.1.0',
    displayName: 'Gold Rush',
    description: 'Every hit earns a gold nugget. Spend them at the counter in your turn.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'gold-rush',
  },
  adds: '8 characters, 24 goods to buy',
  deck: [],
  characters: castOf(characters),
};
