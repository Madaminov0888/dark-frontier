import type { Card, CardEffect, Suit } from '@dark-frontier/game-domain';

const FACES: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };

/** Turns lists such as `10H KS`, value then suit, into cards. */
export const deckFrom = (
  copies: Partial<Record<CardEffect, string>>,
): readonly Omit<Card, 'id'>[] =>
  Object.entries(copies).flatMap(([effect, list]) =>
    list.split(' ').map((code) => ({
      effect: effect as CardEffect,
      suit: code.slice(-1) as Suit,
      rank: FACES[code.slice(0, -1)] ?? Number(code.slice(0, -1)),
    })),
  );
