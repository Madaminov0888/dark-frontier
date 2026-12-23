import type { CharacterEffect, GameRules } from '@dark-frontier/game-domain';

export const castOf = (
  characters: Partial<Record<CharacterEffect, { health: number }>>,
): GameRules['characters'] =>
  Object.entries(characters).map(([effect, { health }]) => ({
    effect: effect as CharacterEffect,
    health,
  }));
