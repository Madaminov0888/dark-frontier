import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

const LOADED = 'Comes with 3 tokens and goes when they are used up.';

export const characters = {
  tokens_for_card: {
    name: 'Brother Cale',
    health: 4,
    text: 'When another player puts down blue or loaded gear, you may pay 2 tokens to draw a card.',
  },
  card_for_tokens: {
    name: 'Marcus Freeman',
    health: 4,
    text: 'Once a turn, discard a hand card to get 2 tokens.',
  },
  draw_when_dodged: {
    name: 'Scarlet Dunn',
    health: 4,
    text: 'Draws a card each time one of their BANG! cards is stopped.',
  },
  take_token: {
    name: 'Walt Kessel',
    health: 4,
    text: 'Once a turn, take 1 token from any player.',
  },
  shoot_back: {
    name: 'Jo Tanner',
    health: 4,
    text: 'When another player costs you health, check the deck. Red shoots back at them.',
  },
  pay_shot: {
    name: 'Chico Navarro',
    health: 4,
    text: 'Once a turn, pay 2 tokens to shoot a player in range, on top of the usual BANG!.',
  },
  ignore_high: {
    name: 'Abigail Frost',
    health: 4,
    text: 'Brown cards from jack to ace do nothing to you when you are their only target.',
  },
  four_tokens: {
    name: 'Red Callahan',
    health: 4,
    text: 'Starts with 4 tokens, and may move up to 2 a turn onto loaded gear.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const cards = {
  little_nip: {
    name: 'A Little Nip',
    short: 'Regain 1 health',
    text: 'Regain 1 health. Pay 3 tokens for 1 more, as often as you can pay.',
    boost: '1 more health',
  },
  arrow: {
    name: 'Arrow',
    short: 'Shoot back or lose 1',
    text: 'Any player must discard a BANG! or lose 1 health. Pay 1 token for each player you add.',
  },
  caravan: {
    name: 'Caravan',
    short: 'Draw 2 cards',
    text: 'Draw 2 cards. Pay 2 tokens to draw 1 more.',
    boost: 'draw 1 more',
  },
  duck: {
    name: 'Duck!',
    short: 'Stops a shot',
    text: 'Stop a shot aimed at you. Pay 2 tokens to take the card back.',
  },
  flintlock: {
    name: 'Flintlock',
    short: 'Shoot in range',
    text: 'Shoot a player in range, on top of your one BANG!. Pay 2 tokens to get it back if the shot is stopped.',
    boost: 'get it back if it is stopped',
  },
  quick_shot: {
    name: 'Quick Shot',
    short: 'Shoot in range',
    text: 'Shoot a player in range, on top of your one BANG!. Pay 1 token for each player you add.',
  },
  reloading: { name: 'Reloading', short: 'Get 3 tokens', text: 'Get 3 load tokens.' },
  rust: {
    name: 'Rust',
    short: 'Take 1 token from all',
    text: 'Every other player gives you 1 load token.',
  },
  scout: {
    name: 'Scout',
    short: 'Discard a card in play',
    text: 'Discard any card in play in front of another player. Pay 2 tokens to draw a card too.',
    boost: 'draw a card too',
  },
  ace_up_sleeve: {
    name: 'Ace Up the Sleeve',
    short: '2 tokens: draw a card',
    text: `In your turn, pay 2 tokens to draw a card. ${LOADED}`,
  },
  bandolier: {
    name: 'Bandolier',
    short: '1 token: one more BANG!',
    text: `In your turn, pay 1 token to be allowed one more BANG!. ${LOADED}`,
  },
  beer_keg: {
    name: 'Beer Keg',
    short: '3 tokens: 1 health',
    text: `In your turn, pay 3 tokens to regain 1 health. ${LOADED}`,
  },
  bell_tower: {
    name: 'Bell Tower',
    short: '1 token: all are close',
    text: `In your turn, pay 1 token. For your next card or ability everybody is at distance 1. ${LOADED}`,
  },
  bomb: {
    name: 'Bomb',
    short: 'Burns down to 2 damage',
    text: 'Put it in front of any player, with 3 tokens. Each turn starts with a check: red passes it on, black burns 2 tokens. With none left it costs 2 health.',
  },
  crate: {
    name: 'Crate',
    short: '2 tokens: stop a shot',
    text: `Pay 2 tokens to stop a shot aimed at you. ${LOADED}`,
  },
  lock_pick: {
    name: 'Lock Pick',
    short: '3 tokens: take a card',
    text: `In your turn, pay 3 tokens to take a card from any hand. ${LOADED}`,
  },
  tumbleweed: {
    name: 'Tumbleweed',
    short: '1 token: check again',
    text: `When a check goes wrong for you, 1 token is paid and the deck is checked once more. ${LOADED}`,
  },
  whip: {
    name: 'Whip',
    short: '3 tokens: discard gear',
    text: `In your turn, pay 3 tokens to discard any card in play. ${LOADED}`,
  },
  big_fifty: {
    name: 'Big Fifty',
    short: 'Range 5, past all gear',
    text: `Shoots up to distance 5. Pay 1 token with a BANG! and only hand cards help against it, no gear and no ability. ${LOADED}`,
    boost: 'gear and abilities do not help',
  },
  buntline: {
    name: 'Buntline Special',
    short: 'Range 2, sure shots',
    text: `Shoots up to distance 2. Pay 1 token with a BANG! and nothing can stop it. ${LOADED}`,
    boost: 'nothing can stop it',
  },
  double_barrel: {
    name: 'Double Barrel',
    short: 'Range 1, sure diamonds',
    text: `Shoots at distance 1. Pay 1 token with a BANG! of diamonds and nothing can stop it. ${LOADED}`,
    boost: 'nothing can stop it',
  },
  thunderer: {
    name: 'Thunderer',
    short: 'Range 3, shots come back',
    text: `Shoots up to distance 3. Pay 1 token with a BANG! to take that card back into your hand. ${LOADED}`,
    boost: 'take the card back',
  },
} satisfies Partial<Record<CardEffect, CardText & { short: string; boost?: string }>>;

/** What a player reads on the button for paying tokens. */
export const boosts: Partial<Record<CardEffect, string>> = Object.fromEntries(
  Object.entries(cards).flatMap(([effect, words]) =>
    'boost' in words ? [[effect, words.boost]] : [],
  ),
);

export const powers = {
  card_for_tokens: { button: 'Card for 2 tokens', ask: 'Tap the card to discard.' },
  take_token: { button: 'Take a token', ask: '' },
  pay_shot: { button: 'Shoot for 2 tokens', ask: '' },
  four_tokens: { button: 'Load your gear', ask: '' },
} satisfies Partial<Record<CharacterEffect, PowerText>>;
