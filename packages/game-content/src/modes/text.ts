import type { ModeId, Role, Side } from '@dark-frontier/game-domain';
import { cards, roles, type CardText } from '../base/text';

const { sheriff, deputy, outlaw, renegade } = roles;

/** The words of our own ways to play. The rules are in game-domain/src/modes. */
export interface ModeText {
  name: string;
  /** One line under the name in the lobby. */
  short: string;
  /** The whole difference from the classic game, for the lobby and the info book. */
  rules: readonly string[];
}

export const modeTexts: Record<ModeId, ModeText> = {
  classic: {
    name: 'Classic',
    short: `Hidden roles, one ${sheriff.name} in the open`,
    rules: [
      `Only the ${sheriff.name} is known. Each ${outlaw.name} wants the ${sheriff.name} gone, each ${deputy.name} protects the ${sheriff.name}, and the ${renegade.name} wants to be the last one standing.`,
    ],
  },
  blood_feud: {
    name: 'Blood Feud',
    short: 'Two gangs, no secrets',
    rules: [
      'Red Sashes against Blue Sashes. Everyone sees who is who, and the gangs sit in turn around the table.',
      'The last gang with someone standing wins, together with its fallen.',
      'With an odd number of players the Blue Sashes are one short. Each of them has 1 more health and draws 1 more card a turn.',
      'When someone falls, everyone left in their gang draws 2 cards.',
      `${cards.mass_shot.name} and ${cards.mass_shot_discard.name} hit your own gang too.`,
    ],
  },
  last_standing: {
    name: 'Last One Standing',
    short: 'Everyone for themselves, until dark',
    rules: [
      'No roles and no friends. The last player standing wins.',
      'Take someone out and you draw 3 cards.',
      'After round 5 the sun is down. Start your turn without having cost anyone health since your last one, and you lose 1 health.',
    ],
  },
  most_wanted: {
    name: 'Most Wanted',
    short: 'One legend against the whole table',
    rules: [
      'One player, drawn by lot, is the Legend. Everyone else rides in the Posse.',
      `The Legend has extra health, draws extra cards, plays any number of ${cards.shot.name} cards and can’t be put in ${cards.jail.name}. The bigger the Posse, the stronger the Legend.`,
      'However healthy, the Legend starts with 8 cards at most, and keeps no more than 8.',
      'The Legend draws 2 cards for each rider they take out.',
      'The Posse wins together when the Legend falls. The Legend wins alone.',
    ],
  },
  restless_dead: {
    name: 'Restless Dead',
    short: 'Classic roles, and the fallen come back',
    rules: [
      'The classic game, but nobody sits out. When you fall, you become a ghost and can still win with your side.',
      'Each time the turn passes your seat, choose one living player. They draw a card, or lose a random card from their hand.',
      'Only one ghost can visit a player between two of their turns.',
      'Ghosts can’t be shot, and they don’t count for distance.',
    ],
  },
};

export const modeRoles: Record<
  Exclude<Role, 'sheriff' | 'deputy' | 'outlaw' | 'renegade'>,
  CardText
> = {
  red: { name: 'Red Sash', text: 'Take out every Blue Sash. Your gang wins together.' },
  blue: { name: 'Blue Sash', text: 'Take out every Red Sash. Your gang wins together.' },
  loner: { name: 'Loner', text: 'Be the last one standing.' },
  legend: { name: 'Legend', text: 'Take out the whole Posse.' },
  posse: { name: 'Posse', text: 'Bring down the Legend, together.' },
};

export const endings: Record<Side, { title: string; text: string }> = {
  law: { title: 'The law holds', text: 'The last threat is gone and the town is quiet.' },
  outlaws: { title: `The ${sheriff.name} is down`, text: `The ${outlaw.name}s take the town.` },
  renegade: {
    title: `The ${renegade.name} stands alone`,
    text: 'Nobody is left to tell the story.',
  },
  red: { title: 'The Red Sashes win', text: 'The feud ends, and so do the Blue Sashes.' },
  blue: { title: 'The Blue Sashes win', text: 'The feud ends, and so do the Red Sashes.' },
  loner: { title: 'One left standing', text: 'The street is empty and the sun can rise.' },
  legend: { title: 'The Legend rides on', text: 'Nobody is left in the Posse to follow.' },
  posse: { title: 'The Legend is down', text: 'The Posse rides home with the reward.' },
  last: { title: 'The show is over', text: 'Only one of them is left to take a bow.' },
};
