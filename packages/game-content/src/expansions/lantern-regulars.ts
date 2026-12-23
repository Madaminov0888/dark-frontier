import type { Expansion } from './index';

/** Two people from the saloon with abilities of our own. No new cards. */
export const regulars = {
  draw_when_stopped: {
    name: 'Mercy Holt',
    health: 4,
    text: 'Each time someone stops your BANG!, draw a card.',
  },
  draw_for_fallen: {
    name: 'Mother Vane',
    health: 4,
    text: 'When you draw, draw 1 more card for each player who is out, up to 2 more.',
  },
};

export const lanternRegulars: Expansion = {
  manifest: {
    id: 'lantern-regulars',
    version: '1.0.0',
    displayName: 'Lantern Regulars',
    description: 'Mercy Holt and Mother Vane, two characters made for this game.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'lantern-regulars',
  },
  adds: '2 characters of our own',
  deck: [],
  characters: [
    { effect: 'draw_when_stopped', health: regulars.draw_when_stopped.health },
    { effect: 'draw_for_fallen', health: regulars.draw_for_fallen.health },
  ],
};
