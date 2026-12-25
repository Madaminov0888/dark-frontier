import { deckFrom } from '../../deck-list';
import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

const deck = deckFrom({
  shot: 'QS 9D 4C',
  dodge: '3S JC',
  heal: '9H',
  little_nip: '5H',
  arrow: '6C',
  caravan: '2S',
  duck: '8D',
  flintlock: 'AS',
  quick_shot: '6S',
  reloading: '4H',
  rust: '10C',
  scout: 'KC',
  ace_up_sleeve: 'AH',
  bandolier: '2H',
  beer_keg: 'JH',
  bell_tower: '7C',
  bomb: '7D',
  crate: '5C',
  lock_pick: 'KS',
  tumbleweed: '4D',
  whip: 'JS',
  big_fifty: 'QC',
  buntline: '10D',
  double_barrel: '6D',
  thunderer: '3C',
});

export const armedDangerous: Expansion = {
  manifest: {
    id: 'armed-dangerous',
    version: '0.1.0',
    displayName: 'Armed & Dangerous',
    description: 'Load tokens make cards stronger, and gear works for as long as it is loaded.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'armed-dangerous',
  },
  adds: '8 characters, 28 cards, load tokens',
  deck,
  characters: castOf(characters),
};
