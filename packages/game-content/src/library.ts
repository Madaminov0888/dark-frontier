import type {
  CardEffect,
  CharacterEffect,
  EventEffect,
  Engine,
  Station,
  GoodsEffect,
  PowerId,
  Role,
} from '@dark-frontier/game-domain';
import * as dodgeCity from './expansions/dodge-city/text';
import * as valley from './expansions/valley-of-shadows/text';
import * as armed from './expansions/armed-dangerous/text';
import * as train from './expansions/train-robbery/text';
import * as gold from './expansions/gold-rush/text';
import * as show from './expansions/wild-west-show/text';
import {
  cards,
  characters,
  roles,
  startingWeapon,
  type CardText,
  type PowerText,
} from './base/text';
import * as bruh from './expansions/whatever-bruh/text';
import { regulars } from './expansions/lantern-regulars';
import { eventPowerTexts, eventTexts } from './expansions/events';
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
  /** For abilities that a player starts with a button. */
  powers: Partial<Record<PowerId, PowerText>>;
  events: Record<EventEffect, CardText>;
  /** What paying tokens adds to a card. */
  boosts: Partial<Record<CardEffect, string>>;
  stations: Record<Station, { name: string; pay: string }>;
  engines: Record<Engine, CardText>;
  goods: Record<GoodsEffect, HandText>;
  startingWeapon: typeof startingWeapon;
} = {
  roles: { ...roles, ...modeRoles },
  characters: {
    ...characters,
    ...dodgeCity.characters,
    ...valley.characters,
    ...show.characters,
    ...gold.characters,
    ...armed.characters,
    ...train.characters,
    ...regulars,
    ...bruh.characters,
  },
  cards: {
    ...cards,
    ...dodgeCity.cards,
    ...valley.cards,
    ...armed.cards,
    ...train.cards,
    ...bruh.cards,
  },
  powers: {
    ...dodgeCity.powers,
    ...valley.powers,
    ...show.powers,
    ...gold.powers,
    ...armed.powers,
    ...train.powers,
    ...bruh.powers,
    ...eventPowerTexts,
  },
  events: { ...eventTexts, ...show.events },
  boosts: armed.boosts,
  stations: train.stations,
  engines: train.engines,
  goods: gold.goodsTexts,
  startingWeapon,
};
