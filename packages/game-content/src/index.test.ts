import { contentPackManifestSchema } from '@dark-frontier/game-domain';
import { describe, expect, it } from 'vitest';
import { basePack, contentPacks } from './index';

describe('contentPacks', () => {
  it.each(contentPacks)('$id has a valid manifest', (pack) => {
    expect(contentPackManifestSchema.parse(pack)).toEqual(pack);
  });

  it('has unique IDs', () => {
    expect(new Set(contentPacks.map(({ id }) => id)).size).toBe(contentPacks.length);
  });
});

describe('base deck', () => {
  const { deck } = basePack.rules;

  it('has 80 cards, 20 in each suit', () => {
    expect(deck).toHaveLength(80);
    for (const suit of ['S', 'H', 'D', 'C'])
      expect(deck.filter((card) => card.suit === suit)).toHaveLength(20);
  });

  it('gives every card a value from 2 to ace', () => {
    expect(deck.every(({ rank }) => Number.isInteger(rank) && rank >= 2 && rank <= 14)).toBe(true);
  });
});
