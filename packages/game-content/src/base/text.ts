import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';

/** Our own cast and rules text with the original card names. See docs/DECISIONS.md for the condition. */
/** The words around an ability that a player starts with a button. */
export interface PowerText {
  button: string;
  /** What to tap first, or empty when it needs nothing. */
  ask: string;
}

export interface CardText {
  name: string;
  text: string;
}

export const startingWeapon = { name: 'Colt .45', range: 1 };

export const roles: Record<'sheriff' | 'deputy' | 'outlaw' | 'renegade', CardText> = {
  sheriff: {
    name: 'Sheriff',
    text: 'Remove every Outlaw and the Renegade. Your role is public, and you start with 1 extra health.',
  },
  deputy: { name: 'Deputy', text: 'Keep the Sheriff alive and win together.' },
  outlaw: { name: 'Outlaw', text: 'Bring down the Sheriff.' },
  renegade: { name: 'Renegade', text: 'Be the last one standing, with the Sheriff falling last.' },
};

export const characters = {
  draw_on_damage: {
    name: 'Jonah Scarr',
    health: 4,
    text: 'Each time you lose 1 health, draw a card.',
  },
  reveal_second_draw: {
    name: 'Ezra Flint',
    health: 4,
    text: 'Show the second card you draw each turn. If it is a heart or diamond, draw one more.',
  },
  swap_shot_and_dodge: {
    name: 'Nell Harrow',
    health: 4,
    text: 'Play BANG! as Missed!, and Missed! as BANG!. The limit of one BANG! per turn still applies.',
  },
  steal_from_attacker: {
    name: 'Silas Crow',
    health: 3,
    text: "When a player's card costs you health, take a random card from their hand for each point lost.",
  },
  draw_from_player: {
    name: 'Fingers Malloy',
    health: 4,
    text: "You may take your first draw at random from another player's hand.",
  },
  built_in_barrel: {
    name: 'Tobias Graves',
    health: 4,
    text: 'You always count as having a Barrel. A real one gives you a second chance.',
  },
  choose_two_of_three: {
    name: 'Solomon Pryce',
    health: 4,
    text: 'When you draw, look at the top 3 cards. Keep 2 and put 1 back on top.',
  },
  double_fate: {
    name: 'Two-Coin Abel',
    health: 4,
    text: 'When you test fate, turn over 2 cards and choose which one counts.',
  },
  built_in_mustang: {
    name: 'Dust Hanley',
    health: 3,
    text: 'Other players see you at 1 more distance.',
  },
  draw_from_discard: {
    name: 'Joss the Ragpicker',
    health: 4,
    text: 'You may take your first draw from the top of the discard pile.',
  },
  built_in_scope: {
    name: 'Iris Kane',
    health: 4,
    text: 'You see other players at 1 less distance.',
  },
  discard_two_to_heal: {
    name: 'Doc Wren',
    health: 4,
    text: 'At any time, discard 2 cards to regain 1 health.',
  },
  double_dodge_needed: {
    name: 'Gideon Stroud',
    health: 4,
    text: 'Your BANG! cards need 2 Missed! to stop. A Barrel counts as one.',
  },
  draw_when_empty: {
    name: 'Magpie Quill',
    health: 4,
    text: 'Whenever your hand is empty, draw a card.',
  },
  inherit_cards: {
    name: 'Amos Pike',
    health: 4,
    text: 'When a player is out, take their hand and gear.',
  },
  unlimited_shots: {
    name: 'Wick Dalloway',
    health: 4,
    text: 'Play as many BANG! cards as you like on your turn.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

/** `short` is the few words a card shows in the hand. */
export const cards = {
  shot: {
    name: 'BANG!',
    short: '1 damage',
    text: 'Choose a player within range. They lose 1 health unless they play Missed!.',
  },
  dodge: { name: 'Missed!', short: 'Stops a shot', text: 'Stop a shot aimed at you.' },
  heal: {
    name: 'Beer',
    short: '+1 health',
    text: 'Regain 1 health on your turn, or play it at once to survive a final hit. No effect when only 2 players remain.',
  },
  steal_near: {
    name: 'Panic!',
    short: 'Take 1 card',
    text: 'Take a card from a player at distance 1: a random hand card, or gear you choose.',
  },
  force_discard: {
    name: 'Cat Balou',
    short: 'Discard 1 card',
    text: 'Make any player discard a card: a random hand card, or gear you choose.',
  },
  duel: {
    name: 'Duel',
    short: 'Trade shots',
    text: "Challenge any player. Starting with them, take turns discarding a BANG!. The first who can't loses 1 health.",
  },
  draw_two: { name: 'Stagecoach', short: 'Draw 2 cards', text: 'Draw 2 cards.' },
  shared_draft: {
    name: 'General Store',
    short: 'Everyone takes 1',
    text: 'Reveal one card per player still in. Starting with you, each takes one.',
  },
  mass_shot_discard: {
    name: 'Indians!',
    short: 'All play a shot',
    text: 'Every other player discards a BANG! or loses 1 health.',
  },
  draw_three: { name: 'Wells Fargo', short: 'Draw 3 cards', text: 'Draw 3 cards.' },
  mass_shot: {
    name: 'Gatling',
    short: 'Shoots everyone',
    text: 'Shoot every other player at any distance. This is not your one BANG! for the turn.',
  },
  mass_heal: {
    name: 'Saloon',
    short: 'All get +1 health',
    text: 'Everyone still in regains 1 health.',
  },
  barrel: {
    name: 'Barrel',
    short: 'May stop a shot',
    text: 'When you are shot, test fate. A heart stops the shot.',
  },
  mustang: {
    name: 'Mustang',
    short: '+1 distance',
    text: 'Other players see you at 1 more distance.',
  },
  scope: {
    name: 'Scope',
    short: '−1 distance',
    text: 'You see other players at 1 less distance, to a minimum of 1.',
  },
  jail: {
    name: 'Jail',
    short: 'May skip a turn',
    text: 'Put on any player except the Sheriff. At the start of their turn they test fate and discard this. A heart frees them; anything else skips the turn.',
  },
  dynamite: {
    name: 'Dynamite',
    short: 'May deal 3 damage',
    text: 'Test fate at the start of your next turn. A spade from 2 to 9 costs you 3 health and discards this. Otherwise pass it to your left.',
  },
  weapon_rapid: {
    name: 'Volcanic',
    short: 'Range 1, no shot limit',
    text: 'Weapon, range 1. Play any number of BANG! cards.',
  },
  weapon_2: { name: 'Schofield', short: 'Range 2', text: 'Weapon, range 2.' },
  weapon_3: { name: 'Remington', short: 'Range 3', text: 'Weapon, range 3.' },
  weapon_4: { name: 'Rev. Carabine', short: 'Range 4', text: 'Weapon, range 4.' },
  weapon_5: { name: 'Winchester', short: 'Range 5', text: 'Weapon, range 5.' },
} satisfies Partial<Record<CardEffect, CardText & { short: string }>>;
