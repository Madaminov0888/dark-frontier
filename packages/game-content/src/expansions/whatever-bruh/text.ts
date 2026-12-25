import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

export const characters = {
  punish_dodge: {
    name: 'Raven Cole',
    health: 4,
    text: 'Once a round, when another player in your range plays a Missed! and it is not your turn, you may play a BANG! at them.',
  },
  cornered: {
    name: 'Buck Maddox',
    health: 4,
    text: 'While you have exactly 2 health, every BANG! you play costs 2 health. One Missed! still stops it.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const cards = {
  ricochet_shot: {
    name: 'Ricochet',
    short: 'With Missed!: send it on',
    text: 'Play it together with a Missed! against a BANG!. The shot flies on at any player in range of your weapon, even at whoever fired it.',
  },
  bounty_poster: {
    name: 'Bounty Poster',
    short: 'First hit on them pays 2',
    text: 'Put it in front of another player. The first player to cost them health draws 2 cards, and the poster is gone.',
  },
  misfire: {
    name: 'Misfire',
    short: 'May break their weapon',
    text: 'Put it in front of another player. They check the deck at the start of their turn. On spades they lose their weapon and 1 health, and it stays. On anything else it is discarded.',
  },
  quickdraw_holster: {
    name: 'Quickdraw Holster',
    short: 'Empty hand? Draw 1',
    text: 'Once in each of your turns, when you have no cards in hand, you may draw 1.',
  },
  water_canteen: {
    name: 'Canteen',
    short: 'Once: 1 card for 1 health',
    text: 'In your turn, you may discard it together with a hand card to regain 1 health.',
  },
  sawed_off: {
    name: 'Sawed-Off Shotgun',
    short: 'Range 1, needs 2 Missed!',
    text: 'Weapon, range 1. A BANG! at a player at distance 1 takes 2 Missed! to stop.',
  },
  bulletproof_vest: {
    name: 'Bulletproof Vest',
    short: 'Takes one hit for you',
    text: 'When you are about to be hit, discard it instead of playing a Missed!. It also works against Gatling, Indians! and in a Duel.',
  },
  false_alarm: {
    name: 'False Alarm',
    short: 'Calls off a card on you',
    text: 'When somebody plays Cat Balou, Panic! or Duel on you, you may discard it to call that card off.',
  },
} satisfies Partial<Record<CardEffect, CardText & { short: string }>>;

export const powers: Partial<Record<CardEffect, PowerText>> = {
  quickdraw_holster: { button: 'Draw from the holster', ask: '' },
  water_canteen: { button: 'Drink from the Canteen', ask: 'Choose a card to discard.' },
};
