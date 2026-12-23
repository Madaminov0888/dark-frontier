import type { EventEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../base/text';
import type { Expansion } from './types';

/** Two expansions made of event cards. A new one is turned over in every round after the first. */
export const eventTexts = {
  blessing: { name: 'Blessing', text: 'Every card counts as hearts.' },
  curse: { name: 'Curse', text: 'Every card counts as spades.' },
  ghost_town: {
    name: 'Ghost Town',
    text: 'Players who are out come back as ghosts for their turn. They draw 3 cards, cannot be hurt, and leave again at the end.',
  },
  gold_fever: { name: 'Gold Rush', text: 'Turns go round the table the other way.' },
  hangover: { name: 'Hangover', text: 'No character has an ability.' },
  shootout: { name: 'Shootout', text: 'You can play a second BANG! in your turn.' },
  daltons: {
    name: 'The Daltons',
    text: 'Everyone with blue gear in play chooses one of those cards and discards it, right now.',
  },
  doctor: {
    name: 'The Doctor',
    text: 'Whoever has the least health regains 1, right now. If several have as little, they all do.',
  },
  reverend: { name: 'The Reverend', text: 'Nobody can play Beer.' },
  sermon: { name: 'The Sermon', text: 'You cannot use BANG! during your own turn.' },
  thirst: { name: 'Thirst', text: 'You draw 1 card less at the start of your turn.' },
  train_arrival: { name: 'Train Arrival', text: 'You draw 1 card more at the start of your turn.' },
  high_noon: {
    name: 'High Noon',
    text: 'Everyone loses 1 health at the start of their turn. This stays until the end.',
  },
  abandoned_mine: {
    name: 'Abandoned Mine',
    text: 'You draw from the discard pile while it has cards. Cards you discard at the end of your turn go on top of the deck.',
  },
  ambush: {
    name: 'Ambush',
    text: 'Everyone sits next to everyone, at distance 1. Gear and abilities still change it.',
  },
  blood_brothers: {
    name: 'Blood Brothers',
    text: 'Before you draw, you may give 1 of your health to another player. Never your last.',
  },
  dead_man: {
    name: 'Dead Man',
    text: 'The first player who went out comes back for good on their turn, with 2 health and 2 cards.',
  },
  hard_liquor: { name: 'Hard Liquor', text: 'You may regain 1 health instead of drawing cards.' },
  lasso: { name: 'Lasso', text: 'Gear in front of the players does nothing.' },
  law_of_the_west: {
    name: 'Law of the West',
    text: 'The second card you draw is shown to everyone. You must play it this turn if you can.',
  },
  peyote: {
    name: 'Peyote',
    text: 'Instead of drawing, guess whether the top card is red or black. If you are right, keep it and guess again.',
  },
  ranch: {
    name: 'Ranch',
    text: 'After you draw, you may once discard as many cards as you like and draw as many new ones.',
  },
  ricochet: {
    name: 'Ricochet',
    text: 'You can discard BANG! cards to shoot at gear, at any distance. A Missed! saves it.',
  },
  russian_roulette: {
    name: 'Russian Roulette',
    text: 'Everyone discards a Missed! in turn, right now. The first who does not loses 2 health.',
  },
  sniper: {
    name: 'Sniper',
    text: 'You can shoot with 2 BANG! cards at once. It takes 2 Missed! to stop that.',
  },
  judge: { name: 'The Judge', text: 'Nobody can put cards in play, in front of anyone.' },
  vendetta: {
    name: 'Vendetta',
    text: 'At the end of your turn, check the deck. On a heart you get another turn, but only once.',
  },
  fistful_of_cards: {
    name: 'A Fistful of Cards',
    text: 'At the start of your turn you are shot at once for every card in your hand. This stays until the end.',
  },
} satisfies Partial<Record<EventEffect, CardText>>;

export const eventPowerTexts: Partial<Record<EventEffect, PowerText>> = {
  blood_brothers: { button: 'Give 1 health', ask: '' },
  hard_liquor: { button: 'Regain 1 health, draw nothing', ask: '' },
  ricochet: { button: 'Shoot at gear', ask: 'Choose a BANG! to shoot with.' },
  sniper: { button: 'Shoot with 2 BANG!', ask: 'Choose 2 BANG! cards.' },
};

export const highNoon: Expansion = {
  manifest: {
    id: 'high-noon',
    version: '0.1.0',
    displayName: 'High Noon',
    description: 'A new event changes the rules for everyone in every round.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'high-noon',
  },
  adds: '13 events, a new one each round',
  deck: [],
  characters: [],
  events: {
    cards: [
      'blessing',
      'curse',
      'ghost_town',
      'gold_fever',
      'hangover',
      'shootout',
      'daltons',
      'doctor',
      'reverend',
      'sermon',
      'thirst',
      'train_arrival',
    ],
    last: 'high_noon',
  },
};

export const fistfulOfCards: Expansion = {
  manifest: {
    id: 'fistful-of-cards',
    version: '0.1.0',
    displayName: 'A Fistful of Cards',
    description: 'More events, and wilder ones. Mixes with High Noon.',
    category: 'expansion',
    requires: ['base'],
    assetNamespace: 'fistful-of-cards',
  },
  adds: '15 events, a new one each round',
  deck: [],
  characters: [],
  events: {
    cards: [
      'abandoned_mine',
      'ambush',
      'blood_brothers',
      'dead_man',
      'hard_liquor',
      'lasso',
      'law_of_the_west',
      'peyote',
      'ranch',
      'ricochet',
      'russian_roulette',
      'sniper',
      'judge',
      'vendetta',
    ],
    last: 'fistful_of_cards',
  },
};
