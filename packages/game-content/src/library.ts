import type { CardEffect, CharacterEffect, Role } from '@dark-frontier/game-domain';
import * as dodgeCity from './expansions/dodge-city/text';
import { cards, characters, roles, startingWeapon, type CardText } from './base/text';
import { regulars } from './expansions/lantern-regulars';
import { modeRoles } from './modes/text';

type HandText = CardText & { short: string };

/**
 * The names and words of every card, character and role, whichever expansion they come from. The app
 * looks everything up here. A missing one is a type error.
 */
export const library: {
  roles: Record<Role, CardText>;
  characters: Record<CharacterEffect, CardText & { health: number }>;
  cards: Record<CardEffect, HandText>;
  startingWeapon: typeof startingWeapon;
} = {
  roles: { ...roles, ...modeRoles },
  characters: { ...characters, ...dodgeCity.characters, ...regulars },
  cards: { ...cards, ...dodgeCity.cards },
  startingWeapon,
};
