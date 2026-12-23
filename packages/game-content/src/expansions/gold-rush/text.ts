import type { CharacterEffect, GoodsEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

export const characters = {
  red_again: {
    name: 'Gus Hollander',
    health: 4,
    text: 'At the end of your turn, check the deck. On hearts or diamonds you get another turn, once.',
  },
  card_for_nugget: {
    name: 'Pieter Vos',
    health: 4,
    text: 'After you draw, discard a hand card and get 1 nugget for it.',
  },
  buy_shot: {
    name: 'Rafael Ortega',
    health: 4,
    text: 'In your turn, pay 2 nuggets to shoot a player in range. As often as you can pay.',
  },
  buy_top: {
    name: 'Tobin Lark',
    health: 4,
    text: 'In your turn, pay 2 nuggets to turn over the next goods from the pile and use them for free.',
  },
  draw_on_beer: {
    name: 'Celeste Moreau',
    health: 4,
    text: 'Draws a card whenever anyone plays a Beer.',
  },
  cheaper_goods: {
    name: 'Lucinda Hart',
    health: 4,
    text: 'The first goods you buy each turn cost 1 nugget less.',
  },
  buy_card: {
    name: 'Saul Venn',
    health: 4,
    text: 'Pay 1 nugget to draw a card, up to twice a turn.',
  },
  nugget_on_damage: {
    name: 'Ike Barlow',
    health: 4,
    text: 'Gets 1 nugget for each health lost.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

/** `short` is what the counter says, and `text` the whole rule. */
export const goodsTexts: Record<GoodsEffect, CardText & { short: string }> = {
  shot_glass: { name: 'Shot Glass', short: 'Heal anyone', text: 'Any player regains 1 health.' },
  bottle: {
    name: 'Bottle',
    short: 'Panic!, Beer or BANG!',
    text: 'Use it as Panic!, as Beer or as BANG!. It is not your one BANG! for the turn.',
  },
  pardner: {
    name: 'Pardner',
    short: 'Store, Duel or Cat Balou',
    text: 'Use it as General Store, as Duel or as Cat Balou.',
  },
  gold_rush: {
    name: 'Gold Rush',
    short: 'Full health, new turn',
    text: 'Your turn ends. Regain all your health and take another turn.',
  },
  rhum: {
    name: 'Rhum',
    short: 'Heal by luck',
    text: 'Turn over 4 cards. Regain 1 health for each different suit.',
  },
  union_pacific: { name: 'Union Pacific', short: 'Draw 4', text: 'Draw 4 cards.' },
  calumet: {
    name: 'Calumet',
    short: 'Safe from diamonds',
    text: 'Cards of diamonds that others play do nothing to you.',
  },
  gun_belt: {
    name: 'Gun Belt',
    short: 'Keep 8 cards',
    text: 'You can keep 8 cards at the end of your turn, whatever your health.',
  },
  horseshoe: {
    name: 'Horseshoe',
    short: '1 more card to check',
    text: 'Whenever you check the deck, turn over 1 more card and use the better one.',
  },
  pickaxe: {
    name: 'Pickaxe',
    short: 'Draw 1 more',
    text: 'Draw 1 more card at the start of your turn.',
  },
  wanted: {
    name: 'Wanted',
    short: 'A price on someone',
    text: 'Put it on any player. Whoever takes them out draws 2 cards and gets 1 nugget.',
  },
  gold_pan: {
    name: 'Gold Pan',
    short: 'Buy cards',
    text: 'Pay 1 nugget to draw a card, up to twice a turn.',
  },
  boots: { name: 'Boots', short: 'Cards for pain', text: 'Draw a card for each health you lose.' },
  lucky_charm: {
    name: 'Lucky Charm',
    short: 'Nuggets for pain',
    text: 'Get 1 nugget for each health you lose.',
  },
  rucksack: {
    name: 'Rucksack',
    short: 'Buy health',
    text: 'Pay 2 nuggets to regain 1 health, at any time. Even to stay in the game.',
  },
};

export const powers: Partial<Record<CharacterEffect | GoodsEffect, PowerText>> = {
  buy_shot: { button: 'Pay 2 to shoot', ask: '' },
  buy_top: { button: 'Pay 2 for the next goods', ask: '' },
  buy_card: { button: 'Pay 1 for a card', ask: '' },
  gold_pan: { button: 'Pan: pay 1 for a card', ask: '' },
};
