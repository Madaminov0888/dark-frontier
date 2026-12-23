import type { CardEffect, CharacterEffect, EventEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

export const characters = {
  big_body: {
    name: 'Augustus Vane-Holloway',
    health: 9,
    text: 'Starts with 5 cards and can never use a Missed!.',
  },
  swap_hand: {
    name: 'Lucky Dane',
    health: 4,
    text: 'Once a turn, give a player a hand card and take 2 of theirs at random.',
  },
  take_excess: {
    name: 'Emmett Pike',
    health: 5,
    text: 'Takes the cards that others discard at the end of their turn.',
  },
  two_faces: {
    name: 'Zeke Marlow',
    health: 4,
    text: 'Has the abilities of 2 characters of the base game. Can trade both for new ones before drawing.',
  },
  take_fate: {
    name: 'Harlan Shaw',
    health: 4,
    text: 'With fewer than 6 cards in hand, keeps every card that anyone turns over for a check.',
  },
  repeat_card: {
    name: 'Vernon Crow',
    health: 4,
    text: 'Discard a BANG! to repeat the brown card you just played. Not for BANG! itself.',
  },
  cheat_death: {
    name: 'Lazlo Grim',
    health: 3,
    text: 'When about to go out, check the deck. Unless it is spades, stay with 1 health and draw a card.',
  },
  tribute: {
    name: 'Bram Teller',
    health: 4,
    text: 'Before drawing, gets a card from everyone who holds more cards. They choose which.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const events = {
  bone_orchard: {
    name: 'Bone Orchard',
    text: 'Players who are out come back for good on their turn, with 1 health and the role of anyone who is out.',
  },
  darling_valentine: {
    name: 'Darling Valentine',
    text: 'Before you draw, your whole hand is swapped for as many new cards.',
  },
  dorothy_rage: {
    name: 'Dorothy Rage',
    text: 'Once a turn, name a card. Another player has to play it as you say, or shows their hand.',
  },
  gag: { name: 'Gag', text: 'Quiet, please. Nobody plays more than 2 cards in a turn.' },
  helena_zontero: {
    name: 'Helena Zontero',
    text: 'A card is turned over, right now. If it is red, all hidden roles are shuffled and dealt again.',
  },
  lady_rose: {
    name: 'Lady Rose of Texas',
    text: 'Before you draw, you may change places with the player on your right. They miss their next turn.',
  },
  miss_susanna: {
    name: 'Miss Susanna',
    text: 'Play at least 3 cards in your turn, or lose 1 health at the end of it.',
  },
  sacagaway: { name: 'Sacagaway', text: 'Everyone plays with an open hand. Roles stay hidden.' },
  showdown: {
    name: 'Showdown',
    text: 'Any card can be played as BANG!, and BANG! cards also stop shots.',
  },
  wild_west_show: {
    name: 'Wild West Show',
    text: 'Forget the roles. The last one alive wins. This stays until the end.',
  },
} satisfies Partial<Record<EventEffect, CardText>>;

export const powers: Partial<Record<CharacterEffect | EventEffect | CardEffect, PowerText>> = {
  swap_hand: { button: 'Trade 1 card for 2 of theirs', ask: 'Choose a card to give away.' },
  two_faces: { button: 'Get 2 new abilities', ask: '' },
  repeat_card: { button: 'Repeat your last card', ask: 'Choose a BANG! to discard.' },
  dorothy_rage: { button: 'Name a card', ask: '' },
  lady_rose: { button: 'Change places', ask: '' },
  showdown: { button: 'Shoot with any card', ask: 'Choose a card to shoot with.' },
};
