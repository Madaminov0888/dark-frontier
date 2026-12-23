import { railcars } from '@dark-frontier/game-domain';
import { deckFrom } from '../../deck-list';
import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

const deck = deckFrom({
  map: '6H',
  refund: '7H 8S',
  strongbox: '9D',
  dragoon: 'QC',
  cactus: '4H',
  evaded: 'JD',
  full_steam: '10C KC',
  knife_revolver: '5S',
  money_bag: 'KD',
  most_wanted: 'QS',
  next_stop: '3D',
  switch: 'AC',
  train_robbery: 'KS',
  water_tower: '2H',
});

export const trainRobbery: Expansion = {
  manifest: {
    id: 'train-robbery',
    version: '0.1.0',
    displayName: 'The Great Train Robbery',
    description: 'A train rolls past the table. Pay at its station and a railcar is yours.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'train-robbery',
  },
  adds: '8 characters, 16 cards, a train with 16 railcars',
  deck,
  railcars,
  characters: castOf(characters),
};
