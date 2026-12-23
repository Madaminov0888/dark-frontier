import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

const LATER = 'Lay it down, then use it up on a later turn: ';

export const characters = {
  ignore_diamonds: {
    name: 'Caleb Ash',
    health: 3,
    text: "Other players' diamond cards do nothing to you, except during a Duel.",
  },
  silence_gear: {
    name: 'Delia Frost',
    health: 4,
    text: "On your turn, the gear in front of the other players doesn't work.",
  },
  draw_by_wounds: {
    name: 'Hollis Rook',
    health: 4,
    text: 'When you draw, take 1 card, and 1 more for each health you have lost.',
  },
  bleed_to_draw: {
    name: 'Ransom Keel',
    health: 4,
    text: 'On your turn, lose 1 health to draw 2 cards, as often as you like. Never your last health.',
  },
  two_for_shot: {
    name: 'Father Lorne',
    health: 4,
    text: 'Once a turn, discard 2 cards to shoot a player in range. It is not your one BANG! for the turn.',
  },
  anything_dodges: {
    name: 'Sabine Locke',
    health: 3,
    text: 'Any card in your hand can be played as Missed!.',
  },
  heal_when_out: {
    name: 'Ephraim Stone',
    health: 4,
    text: 'Each time another player goes out, regain 2 health.',
  },
  draw_when_out: {
    name: 'Cyrus Vale',
    health: 4,
    text: 'Each time another player goes out, draw 2 cards.',
  },
  gear_for_cards: {
    name: 'Mateo Reyes',
    health: 4,
    text: 'Twice a turn, discard a blue gear card from your hand to draw 2 cards.',
  },
  draw_off_turn: {
    name: 'June Calloway',
    health: 4,
    text: "Draw a card each time you play one from your hand on another player's turn.",
  },
  draw_from_gear: {
    name: 'Desmond Tull',
    health: 4,
    text: "Instead of drawing 2 cards, you may take 1 card of any player's gear.",
  },
  draw_three_cards: {
    name: 'Tam Kettle',
    health: 3,
    text: 'Draw 3 cards at the start of your turn instead of 2.',
  },
  hold_ten: {
    name: 'Barrow Finch',
    health: 3,
    text: 'You can keep up to 10 cards at the end of your turn.',
  },
  strong_heal: {
    name: 'Otis Bram',
    health: 4,
    text: 'Each Beer gives you 2 health instead of 1.',
  },
  copy_character: {
    name: 'Sibyl Crane',
    health: 3,
    text: 'At the start of your turn, choose another player. You have their ability until your next turn.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const cards = {
  dodge_draw: {
    name: 'Dodge',
    short: 'Stops a shot, draw 1',
    text: 'Stop a shot aimed at you, then draw a card.',
  },
  punch: {
    name: 'Punch',
    short: 'Shoots at distance 1',
    text: 'Shoot a player at distance 1. It is not your one BANG! for the turn.',
  },
  brawl: {
    name: 'Brawl',
    short: 'All others lose a card',
    text: 'Discard another card with it. Every other player loses a card: a random hand card, or gear you choose.',
  },
  rag_time: {
    name: 'Rag Time',
    short: 'Take 1 card, anywhere',
    text: 'Discard another card with it. Take a card from any player.',
  },
  springfield: {
    name: 'Springfield',
    short: 'Shoots anyone',
    text: 'Discard another card with it. Shoot any player, however far away.',
  },
  tequila: {
    name: 'Tequila',
    short: 'Anyone gets +1',
    text: 'Discard another card with it. Any player you choose regains 1 health, you included.',
  },
  whisky: {
    name: 'Whisky',
    short: '+2 health',
    text: 'Discard another card with it. Regain 2 health.',
  },
  binoculars: {
    name: 'Binoculars',
    short: '−1 distance',
    text: 'You see other players at 1 less distance. Works together with a Scope.',
  },
  hideout: {
    name: 'Hideout',
    short: '+1 distance',
    text: 'Other players see you at 1 more distance. Works together with a Mustang.',
  },
  bible: {
    name: 'Bible',
    short: 'Later: stops, draw 1',
    text: `${LATER}stop a shot and draw a card.`,
  },
  buffalo_rifle: {
    name: 'Buffalo Rifle',
    short: 'Later: shoots anyone',
    text: `${LATER}shoot any player, however far away.`,
  },
  can_can: {
    name: 'Can Can',
    short: 'Later: discard 1 card',
    text: `${LATER}make any player discard a card.`,
  },
  canteen: {
    name: 'Canteen',
    short: 'Later: +1 health',
    text: `${LATER}regain 1 health.`,
  },
  conestoga: {
    name: 'Conestoga',
    short: 'Later: take 1 card',
    text: `${LATER}take a card from any player.`,
  },
  derringer: {
    name: 'Derringer',
    short: 'Later: shoots, draw 1',
    text: `${LATER}shoot a player at distance 1 and draw a card.`,
  },
  howitzer: {
    name: 'Howitzer',
    short: 'Later: shoots everyone',
    text: `${LATER}shoot every other player.`,
  },
  iron_plate: {
    name: 'Iron Plate',
    short: 'Later: stops a shot',
    text: `${LATER}stop a shot.`,
  },
  knife: {
    name: 'Knife',
    short: 'Later: shoots at 1',
    text: `${LATER}shoot a player at distance 1.`,
  },
  pepperbox: {
    name: 'Pepperbox',
    short: 'Later: shoots in range',
    text: `${LATER}shoot a player in range of your weapon.`,
  },
  pony_express: {
    name: 'Pony Express',
    short: 'Later: draw 3 cards',
    text: `${LATER}draw 3 cards.`,
  },
  sombrero: {
    name: 'Sombrero',
    short: 'Later: stops a shot',
    text: `${LATER}stop a shot.`,
  },
  ten_gallon_hat: {
    name: 'Ten Gallon Hat',
    short: 'Later: stops a shot',
    text: `${LATER}stop a shot.`,
  },
} satisfies Partial<Record<CardEffect, CardText & { short: string }>>;

export const powers: Partial<Record<CharacterEffect, PowerText>> = {
  bleed_to_draw: { button: 'Lose 1 health, draw 2', ask: '' },
  two_for_shot: { button: 'Discard 2 cards to shoot', ask: 'Choose 2 cards to discard.' },
  gear_for_cards: { button: 'Discard gear, draw 2', ask: 'Choose a blue gear card to discard.' },
};
