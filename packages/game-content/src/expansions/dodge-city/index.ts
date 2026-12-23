import { deckFrom } from '../../deck-list';
import { castOf } from '../cast';
import type { Expansion } from '../types';
import { characters } from './text';

/** 40 cards. Each suit has one card of every value from 5 to ace. */
const deck = deckFrom({
  barrel: 'AC',
  dynamite: '10C',
  weapon_3: '6D',
  weapon_4: '5S',
  mustang: '5H',
  shot: '8S 5C 6C KC',
  heal: '6H 6S',
  force_discard: '8C',
  shared_draft: 'AS',
  mass_shot_discard: '5D',
  dodge: '8D',
  steal_near: 'JH',
  dodge_draw: '7D KH',
  punch: '10S',
  brawl: 'JS',
  rag_time: '9H',
  springfield: 'KS',
  tequila: '9C',
  whisky: 'QH',
  binoculars: '10D',
  hideout: 'KD',
  bible: '10H',
  buffalo_rifle: 'QC',
  can_can: 'JC',
  canteen: '7H',
  conestoga: '9D',
  derringer: '7S',
  howitzer: '9S',
  iron_plate: 'AD QS',
  knife: '8H',
  pepperbox: 'AH',
  pony_express: 'QD',
  sombrero: '7C',
  ten_gallon_hat: 'JD',
});

export const dodgeCity: Expansion = {
  manifest: {
    id: 'dodge-city',
    version: '0.1.0',
    displayName: 'Dodge City',
    description: 'More of everything: fifteen characters and gear that waits for its moment.',
    category: 'expansion',
    requires: ['base'],
    minPlayers: 3,
    maxPlayers: 8,
    assetNamespace: 'dodge-city',
  },
  adds: '15 characters, 40 cards, tables of 3 to 8',
  deck,
  characters: castOf(characters),
};
