import { endings, library } from '@dark-frontier/game-content';
import type {
  CardEffect,
  CharacterEffect,
  EventEffect,
  GoodsEffect,
  GameView,
  PlayerView,
  Role,
  ViewEvent,
} from '@dark-frontier/game-domain';
import type { MemberView } from '@dark-frontier/shared-contracts';
import type { PowerId } from '@dark-frontier/game-domain';
import { pipText } from '../../design/design';

export type NameOf = (seat: number) => string;

export const cardName = (effect: CardEffect) => library.cards[effect].name;
export const abilityName = (ability: CharacterEffect) => library.characters[ability].name;
export const goodsName = (effect: GoodsEffect) => library.goods[effect].name;
export const eventName = (event: EventEffect) => library.events[event].name;
const WORDS: Partial<Record<PowerId, { name: string; text: string }>> = {
  ...library.cards,
  ...library.characters,
  ...library.events,
  // The same name in two expansions, so only the one that has a button.
  gold_pan: library.goods.gold_pan,
};
/** The name and words of something a player can start: an ability, or what an event allows. */
export const powerWords = (ability: PowerId): { name: string; text: string } =>
  WORDS[ability] ?? { name: '', text: '' };
/** What the top card is turned over for. */
export const testName = (test: NonNullable<NonNullable<GameView['pending']>['test']>) =>
  powerWords(test).name;
/** Whether a player has an ability now. */
export const can = (p: PlayerView | null | undefined, ability: CharacterEffect): boolean =>
  p?.abilities.includes(ability) ?? false;
export const roleName = (role: Role) => library.roles[role].name;
/** Adds a full stop unless the words already end a sentence. */
const stop = (text: string) => (/[!?]$/.test(text) ? text : `${text}.`);
const cardsText = (n: number) => (n === 1 ? 'a card' : `${String(n)} cards`);

/** Why somebody is as far away as they are, such as "1 seat, +1 Mustang". */
export function distanceWhy({ parts }: PlayerView): string {
  if (!parts) return '';
  const what = (effect: (typeof parts.further)[number]) =>
    effect === 'built_in_mustang' || effect === 'built_in_scope'
      ? `${library.characters[effect].name}’s ability`
      : cardName(effect);
  const least = parts.seats + parts.further.length - parts.closer.length < 1;
  return [
    parts.seats === 1 ? '1 seat' : `${String(parts.seats)} seats`,
    ...parts.further.map((e) => `+1 ${what(e)}`),
    ...parts.closer.map((e) => `−1 ${what(e)}`),
    ...(least ? ['never below 1'] : []),
  ].join(', ');
}

/** Whether the person in a seat is playing it. `undefined` stands for somebody who has left. */
export function presence(m: MemberView | undefined): 'here' | 'away' | 'computer' {
  if (!m || m.covered) return 'computer';
  return m.connected && m.missed === 0 ? 'here' : 'away';
}

export function namesFor(view: GameView, seats: { name: string }[]): NameOf {
  return (seat) => (seat === view.you ? 'You' : (seats[seat]?.name ?? 'Stranger'));
}

export interface Verdict {
  text: string;
  tone: 'good' | 'bad' | 'fuse';
}

/** What came of a checked card. Dynamite and its kind have a colour of their own. */
export function verdict(event: ViewEvent): Verdict | null {
  if (event.type !== 'fate') return null;
  const text = {
    barrel: event.good ? 'The shot is stopped.' : 'It stops nothing.',
    jail: event.good ? 'Free to go.' : 'Still locked up.',
    dynamite: event.good ? 'The fuse burns on.' : 'It blows!',
    rattlesnake: event.good ? 'It does not bite.' : 'It bites!',
    sure_shot: event.good ? 'The shot can be stopped.' : 'Nothing can stop this shot.',
    misfire: event.good ? 'It was only a scare.' : 'The weapon blows up!',
    cheat_death: event.good ? 'Not dead yet.' : 'This is the end.',
    helena_zontero: event.good ? 'All hidden roles are dealt again.' : 'The roles stay.',
    red_again: event.good ? 'Another turn!' : 'The turn is over.',
    rhum: '',
    bomb: event.good ? 'It goes to somebody else.' : 'The fuse gets shorter.',
    dining_car: event.good ? 'A warm meal.' : 'Nothing to eat.',
    shoot_back: event.good ? 'A shot goes back.' : 'No shot goes back.',
    vendetta: event.good ? 'Another turn!' : 'The turn is over.',
  }[event.test];
  if (!text) return null;
  const fuse = event.test === 'dynamite' || event.test === 'bomb';
  return { text, tone: fuse ? 'fuse' : event.good ? 'good' : 'bad' };
}

/** One line for the table and the log, or `null` when another event already says it. `verdict` ends the line of a check. */
export function describe(event: ViewEvent, you: number | null, name: NameOf): string | null {
  /** Picks the verb form for "you" or for a name. */
  const does = (seat: number, own: string, other: string) =>
    seat === you ? `You ${own}` : `${name(seat)} ${other}`;
  const them = (seat: number) => (seat === you ? 'you' : name(seat));
  const whose = (seat: number) => (seat === you ? 'Your' : `${name(seat)}’s`);

  switch (event.type) {
    case 'started':
      return 'The cards are dealt.';
    case 'turn':
      return event.seat === you ? 'Your turn.' : `${name(event.seat)}’s turn.`;
    case 'drew': {
      const shown = event.cards.filter((c) => c !== null).map((c) => cardName(c.effect));
      const what =
        shown.length === event.cards.length ? shown.join(' and ') : cardsText(event.cards.length);
      if (event.from === 'reward')
        return `${does(event.seat, 'draw', 'draws')} ${String(event.cards.length)} cards as a reward.`;
      if (event.from === 'draft') return stop(`${does(event.seat, 'take', 'takes')} ${what}`);
      const tail = event.from === 'discard' ? ' from the discard pile' : '';
      return stop(`${does(event.seat, 'draw', 'draws')} ${what}${tail}`);
    }
    case 'revealed':
      return `${does(event.seat, 'show', 'shows')} ${pipText(event.card)}${event.extra ? ' and may draw again' : ''}.`;
    case 'took':
      return stop(
        `${does(event.seat, 'take', 'takes')} ${event.card ? cardName(event.card.effect) : 'a card'} from ${them(event.from)}`,
      );
    case 'removed':
      return `${does(event.from, 'lose', 'loses')} ${stop(cardName(event.card.effect))}`;
    case 'played': {
      const at = event.target === undefined ? '' : ` on ${them(event.target)}`;
      if (event.card.effect === 'shot' || event.card.effect === 'duel') return null;
      return stop(`${does(event.seat, 'play', 'plays')} ${cardName(event.card.effect)}${at}`);
    }
    case 'equipped':
      return event.target === event.seat
        ? `${does(event.seat, 'put', 'puts')} down ${stop(cardName(event.card.effect))}`
        : `${does(event.seat, 'put', 'puts')} ${cardName(event.card.effect)} on ${them(event.target)}.`;
    case 'fate': {
      const flips = event.cards.map(pipText).join(' and ');
      const what = testName(event.test);
      return what
        ? `${does(event.seat, 'check', 'checks')} ${what}: ${flips}.`
        : `${whose(event.seat)} fate: ${flips}.`;
    }
    case 'dynamitePassed':
      return `${cardName(event.card.effect)} moves on to ${them(event.to)}.`;
    case 'skipped':
      return `${does(event.seat, 'miss', 'misses')} this turn.`;
    case 'attacked':
      switch (event.attack) {
        case 'shot':
          return `${does(event.source, 'shoot', 'shoots')} at ${them(event.target)}.`;
        case 'train':
          return `Bullets fly from the train at ${them(event.target)}.`;
        case 'duel':
          return `${does(event.source, 'challenge', 'challenges')} ${them(event.target)} to a ${cardName('duel')}.`;
        case 'ricochet':
          return `${does(event.source, 'shoot', 'shoots')} at the gear of ${them(event.target)}.`;
        case 'barrage':
          return `Bullets fly at ${them(event.target)}, one for every card in hand.`;
        default:
          return null;
      }
    case 'answered':
      return stop(`${does(event.seat, 'play', 'plays')} ${cardName(event.card.effect)}`);
    case 'hit':
      return `${does(event.seat, 'lose', 'loses')} ${String(event.amount)} health.`;
    case 'healed':
      return `${does(event.seat, 'regain', 'regains')} ${String(event.amount)} health.`;
    case 'mended':
      return `${does(event.seat, 'trade', 'trades')} 2 cards for 1 health.`;
    case 'draft':
      return null;
    case 'discarded':
      return stop(
        `${does(event.seat, 'discard', 'discards')} ${event.cards.map((c) => cardName(c.effect)).join(', ')}`,
      );
    case 'out':
      return `${event.seat === you ? 'You are' : `${name(event.seat)} is`} out${event.role === 'loner' ? '' : `: ${roleName(event.role)}`}.`;
    case 'inherited':
      return `${does(event.seat, 'take', 'takes')} everything ${them(event.from)} had.`;
    case 'penalty':
      return `${does(event.seat, 'lose', 'loses')} every card for shooting a ${roleName('deputy')}.`;
    case 'reshuffled':
      return 'The discard pile is shuffled back in.';
    case 'ended':
      return stop(endings[event.side].title);
    case 'borrowed':
      return `${does(event.seat, 'borrow', 'borrows')} the ability of ${abilityName(event.ability)}.`;
    case 'ability': {
      const gear = Object.entries(library.cards).find(([effect]) => effect === event.ability);
      if (gear) return stop(`${does(event.seat, 'use', 'uses')} ${gear[1].name}`);
      return event.cards.length > 0
        ? stop(
            `${does(event.seat, 'use', 'uses')} an ability and ${event.seat === you ? 'discard' : 'discards'} ${event.cards.map((c) => cardName(c.effect)).join(' and ')}`,
          )
        : `${does(event.seat, 'use', 'uses')} an ability.`;
    }
    case 'event':
      return `New event: ${stop(eventName(event.event))}`;
    case 'guessed':
      return `${does(event.seat, 'turn', 'turns')} over ${pipText(event.card)}. ${event.good ? 'A good guess.' : 'A wrong guess.'}`;
    case 'ordered':
      return `${does(event.seat, 'have', 'has')} to play ${cardName(event.card.effect)} this turn.`;
    case 'swapped':
      return `${does(event.seat, 'swap', 'swaps')} ${cardsText(event.cards.length)}.`;
    case 'returned':
      return event.ghost
        ? `${does(event.seat, 'come', 'comes')} back as a ghost for one turn.`
        : `${does(event.seat, 'climb', 'climbs')} out of the grave.`;
    case 'gave':
      return stop(
        `${does(event.seat, 'give', 'gives')} ${event.card ? cardName(event.card.effect) : 'a card'} to ${them(event.to)}`,
      );
    case 'showed':
      return stop(
        `${does(event.seat, 'show', 'shows')} ${event.cards.map((c) => cardName(c.effect)).join(', ') || 'an empty hand'}`,
      );
    case 'roles':
      return you === null ? 'The roles are new.' : 'Your role may be a new one. Look at it.';
    case 'moved':
      return `${does(event.seat, 'change', 'changes')} places with ${them(event.other)}.`;
    case 'learned':
      return `${does(event.seat, 'have', 'has')} the abilities of ${event.abilities.map(abilityName).join(' and ')}.`;
    case 'nuggets':
      return event.count > 0
        ? `${does(event.seat, 'get', 'gets')} ${event.count === 1 ? 'a nugget' : `${String(event.count)} nuggets`}.`
        : null;
    case 'bought':
      return stop(
        `${does(event.seat, 'buy', 'buys')} ${goodsName(event.goods)}${event.target === null || event.target === event.seat ? '' : ` for ${them(event.target)}`}`,
      );
    case 'cracked':
      return stop(
        `${does(event.seat, 'pay', 'pays')} to discard ${goodsName(event.goods)} of ${them(event.from)}`,
      );
    case 'found':
      return `${does(event.seat, 'find', 'finds')} ${stop(goodsName(event.goods))}`;
    case 'tokens': {
      const n = Math.abs(event.count);
      const what = n === 1 ? '1 token' : `${String(n)} tokens`;
      return event.count > 0
        ? `${does(event.seat, 'get', 'gets')} ${what}.`
        : `${does(event.seat, 'pay', 'pays')} ${what}.`;
    }
    case 'spent':
      return `${whose(event.seat)} ${cardName(event.card.effect)} is used up.`;
    case 'bombPassed':
      return `${cardName(event.card.effect)} moves on to ${them(event.to)}.`;
    case 'kept':
      return `${does(event.seat, 'take', 'takes')} ${cardName(event.card.effect)} back.`;
    case 'train':
      return event.seat === null
        ? 'The train rolls on.'
        : `${does(event.seat, 'move', 'moves')} the train.`;
    case 'terminus':
      return `The end of the line. ${library.engines[event.engine].name} does its work.`;
    case 'boarded':
      return `${does(event.seat, 'take', 'takes')} the ${cardName(event.card.effect)}${event.target === event.seat ? '' : ` for ${them(event.target)}`}.`;
    case 'traded':
      return stop(
        `${does(event.seat, 'swap', 'swaps')} ${cardName(event.gave.effect)} for ${cardName(event.got.effect)} of ${them(event.other)}`,
      );
    case 'faded':
      return `${does(event.seat, 'fade', 'fades')} away.`;
    case 'saved':
      return stop(
        `${does(event.seat, 'play', 'plays')} ${cardName(event.card.effect)}${event.target === event.seat ? '' : ` for ${them(event.target)}`}`,
      );
    case 'night':
      return `${does(event.seat, 'hurt', 'hurt')} nobody, and the night bites.`;
    case 'haunted':
      return event.card
        ? stop(
            `${whose(event.seat)} ghost takes ${cardName(event.card.effect)} from ${them(event.target)}`,
          )
        : `${whose(event.seat)} ghost watches over ${them(event.target)}.`;
  }
}

export const duelEnd = (winner: number, name: NameOf): string =>
  name(winner) === 'You' ? 'You win the duel' : `${name(winner)} wins the duel`;
