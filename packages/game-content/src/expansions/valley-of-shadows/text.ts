import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

export const characters = {
  clubs_shoot: {
    name: 'Rosa Thorne',
    health: 4,
    text: 'Once a turn, play a card of clubs as BANG!, on top of your usual one.',
  },
  sure_shot: {
    name: 'Clay Dunmore',
    health: 4,
    text: 'Turn over a card for each BANG! you play. On spades nothing can stop the shot.',
  },
  shot_hits_all: {
    name: 'Viktor Rask',
    health: 4,
    text: 'Once a turn, play a BANG! as a Gatling. It is not your one BANG! for the turn.',
  },
  shoot_for_cards: {
    name: 'Ada Quick',
    health: 4,
    text: 'Before you draw, give up a card to shoot a player in range. Up to twice, at different players.',
  },
  shoot_takers: {
    name: 'Enoch Wade',
    health: 4,
    text: 'Whoever takes or discards one of your cards is shot at once.',
  },
  sip_along: {
    name: 'Milo Sweet',
    health: 4,
    text: 'When another player drinks a Beer, you may discard a card to regain 1 health too.',
  },
  dodge_tricks: {
    name: 'Nathan Ward',
    health: 4,
    text: 'Your Missed! also saves you from any brown card that is not a BANG!.',
  },
  draw_bare: {
    name: 'Diego Salazar',
    health: 5,
    text: 'If you have no blue gear in play when you draw, take 2 more cards.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const cards = {
  aim: {
    name: 'Aim',
    short: 'With BANG!: 2 damage',
    text: 'Play it together with a BANG!. If the shot hits, it costs 2 health.',
  },
  backfire: {
    name: 'Backfire',
    short: 'Stops a shot, shoots back',
    text: 'Stop a shot aimed at you. Whoever fired it is shot at.',
  },
  bandidos: {
    name: 'Bandidos',
    short: 'Others pay 2 cards or 1 health',
    text: 'Every other player chooses: discard 2 hand cards, or lose 1 health. A single card is enough if it is the last one.',
  },
  bounty: {
    name: 'Bounty',
    short: 'Hits on them pay a card',
    text: 'Put it in front of another player. Whoever hits them with a BANG! draws a card.',
  },
  escape: {
    name: 'Escape',
    short: 'Slips any brown card',
    text: 'Get out of the way of a brown card that is aimed at you, such as Panic!, Duel or Gatling. It does not stop a BANG!.',
  },
  fanning: {
    name: 'Fanning',
    short: 'Shoots 2 neighbours',
    text: 'Shoot a player in range, and then somebody at distance 1 from them. It is your one BANG! for the turn.',
  },
  ghost: {
    name: 'Ghost',
    short: 'Brings somebody back',
    text: 'Put it in front of a player who is out. They play on without health and cannot be hurt, until the card is gone. They keep no hand cards between turns.',
  },
  last_call: {
    name: 'Last Call',
    short: '+1 health',
    text: 'Regain 1 health. It also works with 2 players left, but only in your own turn.',
  },
  lemat: {
    name: 'LeMat',
    short: 'Range 1, any card shoots',
    text: 'Weapon, range 1. In your turn you can play any hand card as BANG!.',
  },
  poker: {
    name: 'Poker',
    short: 'All discard, you take 2',
    text: 'Every other player discards a card. If none of them is an ace, you take 2 of those cards.',
  },
  rattlesnake: {
    name: 'Rattlesnake',
    short: 'May bite every turn',
    text: 'Put it in front of another player. They check the deck at the start of each turn. On spades they lose 1 health.',
  },
  saved: {
    name: 'Saved!',
    short: 'Keeps anyone from 1 damage',
    text: 'Keep any player from losing 1 health, on anyone’s turn. If they live, take 2 cards from their hand or from the deck.',
  },
  shotgun: {
    name: 'Shotgun',
    short: 'Range 1, hits cost a card',
    text: 'Weapon, range 1. Each time you hit a player, they also discard a hand card.',
  },
  tomahawk: {
    name: 'Tomahawk',
    short: 'Shoots at distance 2',
    text: 'Shoot a player up to distance 2. It is not your one BANG! for the turn.',
  },
  tornado: {
    name: 'Tornado',
    short: 'All trade 1 card for 2',
    text: 'Everyone, you included, discards a hand card and then draws 2.',
  },
} satisfies Partial<Record<CardEffect, CardText & { short: string }>>;

export const powers: Partial<Record<CharacterEffect | CardEffect, PowerText>> = {
  clubs_shoot: { button: 'Shoot with a club', ask: 'Choose a card of clubs.' },
  shot_hits_all: { button: 'Shoot everyone with a BANG!', ask: 'Choose a BANG!.' },
  shoot_for_cards: { button: 'Draw 1 less and shoot', ask: '' },
  lemat: { button: 'Shoot with any card', ask: 'Choose a card to shoot with.' },
};
