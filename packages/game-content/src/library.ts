import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';
import { cards, characters, roles, startingWeapon, type CardText } from './base/text';

type HandText = CardText & { short: string };

/**
 * The names and words of every card, character and role, whichever expansion they come from. The app
 * looks everything up here. A missing one is a type error.
 */
export const library: {
  roles: typeof roles;
  characters: Record<CharacterEffect, CardText & { health: number }>;
  cards: Record<CardEffect, HandText>;
  startingWeapon: typeof startingWeapon;
} = {
  roles,
  characters: { ...characters },
  cards: { ...cards },
  startingWeapon,
};
