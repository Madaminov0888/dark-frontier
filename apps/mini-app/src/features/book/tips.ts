import type { CardEffect, CharacterEffect, Role } from '@dark-frontier/game-domain';

/** Advice for the info book, from the prototype. A name in braces becomes the card, character or role. */
export const tips: Partial<Record<CardEffect | CharacterEffect | Role, string[]>> = {
  shot: [
    'You can play one {shot} each turn, unless a card or ability says otherwise.',
    'Your weapon sets how far you can shoot. Everyone starts with range 1.',
    'The number on the table arrows is your distance. It lights up when your weapon reaches.',
  ],
  dodge: [
    'Play it only when someone shoots at you. You cannot play it on your own turn.',
    'If you hold one, you have as long to answer as for a whole turn. With nothing to stop the shot you have 5 seconds.',
    'It also stops {mass_shot}.',
  ],
  heal: [
    'You can never go above your starting health.',
    'On your last health you can play it at once to survive a hit.',
    'It does nothing when only 2 players are left.',
  ],
  steal_near: [
    'The distance must be 1, whatever weapon you hold.',
    'You choose which gear to take, but a hand card is picked at random.',
    '{scope} helps you reach further. The other player’s {mustang} makes it harder.',
  ],
  draw_two: [
    'You can play as many of these in a turn as you hold.',
    'Remember the hand limit: at the end of your turn you keep only as many cards as you have health.',
  ],
  mass_heal: [
    'It heals everyone still in, your enemies too.',
    'You cannot use it to survive a final hit. Only {heal} does that.',
  ],
  weapon_4: [
    'A new weapon replaces the one in front of you.',
    'Range counts for {shot} only. It does not help {steal_near}.',
  ],
  weapon_2: [
    'A new weapon replaces the one in front of you.',
    'Range counts for {shot} only. It does not help {steal_near}.',
  ],
  mustang: [
    'It stays in front of you until someone takes or destroys it.',
    'You still see the others at their normal distance.',
    'You can have only one of each gear card in play.',
  ],
  scope: [
    'It helps both {shot} and {steal_near}.',
    'It cancels out one player’s {mustang}.',
    'You can have only one of each gear card in play.',
  ],
  barrel: [
    'Each time you are shot, tap the deck to check it.',
    'If it fails, you can still play {dodge}.',
    'You can have only one of each gear card in play.',
  ],
  force_discard: ['Distance does not matter.', 'Good against a strong weapon or a {barrel}.'],
  duel: [
    'It works at any distance, and {dodge} does not stop it.',
    'It does not count as your one {shot} for the turn.',
    'You can lose your own {duel}, so count your {shot} cards first.',
  ],
  shared_draft: [
    'You choose first, so look for the card you need most.',
    'The cards are open, so everyone sees what everyone takes.',
  ],
  mass_shot_discard: [
    '{dodge} does not help here. Only a {shot} does.',
    'It hits your friends too.',
  ],
  mass_shot: [
    'Each player can answer with {dodge}.',
    'You can still play your one {shot} in the same turn.',
  ],
  draw_three: [
    'You can play as many of these in a turn as you hold.',
    'Remember the hand limit at the end of your turn.',
  ],
  jail: [
    'It can never be put on the {sheriff}.',
    'The player can still answer shots while waiting.',
  ],
  dynamite: [
    'It moves from player to player until it goes off, and it can come back to you.',
    'It goes off about one time in eight.',
  ],
  weapon_rapid: [
    'The range is short, but the one {shot} limit is gone.',
    'A new weapon replaces the one in front of you.',
  ],
  weapon_3: [
    'A new weapon replaces the one in front of you.',
    'Range counts for {shot} only. It does not help {steal_near}.',
  ],
  weapon_5: [
    'It reaches everyone at most tables.',
    'A new weapon replaces the one in front of you.',
  ],
  reveal_second_draw: ['The table sees your second card, but not the extra one.'],
  swap_shot_and_dodge: ['Every {shot} in your hand can also save you, so you are hard to finish.'],
  built_in_barrel: ['You start with this protection, so put your gear cards to other uses.'],
  double_fate: ['It helps with {barrel}, {jail} and {dynamite}.'],
  built_in_scope: ['It adds to a {scope}, so with both you see everyone 2 closer.'],
  draw_from_player: ['Take from a player with a full hand to find better cards.'],
  draw_when_empty: ['Play your last card, and you draw a new one at once.'],
  double_dodge_needed: ['Most players hold fewer than 2 {dodge}, so your shots usually land.'],
  sheriff: [
    'Everyone knows who you are, so expect the first shots.',
    'If you take out your own {deputy}, you lose all your cards.',
  ],
  deputy: ['Only you know your role. Help the {sheriff} without giving it away too soon.'],
  outlaw: [
    'You win together with every other {outlaw}, even if you are out.',
    'Whoever takes out a {outlaw} draws 3 cards.',
  ],
  renegade: ['Help the weaker side until only you and the {sheriff} are left.'],
};

export const rulesOfPlay: readonly (readonly [string, string])[] = [
  ['A turn', 'Draw 2 cards, play as many cards as you like, then discard down to your health.'],
  [
    'Distance',
    'Count seats around the table, the shorter way. Players who are out do not count. {mustang} and {scope} change it.',
  ],
  ['Range', 'Your weapon’s range must be at least the distance to the player you shoot.'],
  [
    'Test fate',
    'Tap the deck when it says Check. The suit and number of the top card decide what happens.',
  ],
  [
    'Gear',
    'Gear stays in front of you, where everyone can see it. You can have one weapon and one of each other gear card.',
  ],
  [
    'Duel',
    'Two players with open roles. Nobody has extra health, and whoever goes second starts with 1 more card. {heal}, {jail} and {inherit_cards} stay out.',
  ],
  ['Out of the game', 'At 0 health you are out, and your role is shown.'],
];
