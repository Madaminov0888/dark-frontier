import type { Card, CardEffect, Suit } from '@dark-frontier/game-domain';

/**
 * Suit and value of all 80 cards, written as value then suit. Fate tests and one character depend
 * on them. Each suit has 20 cards. Worth one check against a physical deck.
 */
const copies: Record<CardEffect, string> = {
  shot: 'AS 2D 3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD QH KH AH 2C 3C 4C 5C 6C 7C 8C 9C',
  dodge: '10C JC QC KC AC 2S 3S 4S 5S 6S 7S 8S',
  heal: '6H 7H 8H 9H 10H JH',
  steal_near: 'JH QH AH 8D',
  force_discard: 'KH 9D 10D JD',
  duel: 'QD JS 8C',
  draw_two: '9S 9S',
  shared_draft: '9C QS',
  mass_shot_discard: 'KD AD',
  draw_three: '3H',
  mass_shot: '10H',
  mass_heal: '5H',
  barrel: 'QS KS',
  mustang: '8H 9H',
  scope: 'AS',
  jail: 'JS 10S 4H',
  dynamite: '2H',
  weapon_rapid: '10S 10C',
  weapon_2: 'JC QC KS',
  weapon_3: 'KC',
  weapon_4: 'AC',
  weapon_5: '8S',
};

const FACES: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };

export const deck: readonly Omit<Card, 'id'>[] = Object.entries(copies).flatMap(([effect, list]) =>
  list.split(' ').map((code) => ({
    effect: effect as CardEffect,
    suit: code.slice(-1) as Suit,
    rank: FACES[code.slice(0, -1)] ?? Number(code.slice(0, -1)),
  })),
);
