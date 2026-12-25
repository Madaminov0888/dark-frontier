import type { CharacterEffect, GameRules } from '@dark-frontier/game-domain';
import { deck } from './deck';
import { baseManifest } from './manifest';
import { cards, characters, roles, startingWeapon } from './text';

/** A base set: the rules data the server needs and the words the app shows. */
export interface BasePack {
  manifest: typeof baseManifest;
  rules: GameRules;
  roles: typeof roles;
  characters: typeof characters;
  cards: typeof cards;
  startingWeapon: typeof startingWeapon;
}

export const basePack: BasePack = {
  manifest: baseManifest,
  rules: {
    contentId: baseManifest.id,
    contentVersion: baseManifest.version,
    mode: 'classic',
    packs: [],
    minPlayers: 4,
    maxPlayers: 7,
    characters: Object.entries(characters).map(([effect, { health }]) => ({
      effect: effect as CharacterEffect,
      health,
    })),
    deck,
  },
  roles,
  characters,
  cards,
  startingWeapon,
};
