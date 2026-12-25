import { describe, expect, it } from 'vitest';
import {
  act,
  answer,
  code,
  find,
  hp,
  pass,
  pid,
  play,
  table,
  types,
  type Seat,
} from '../../test/table';
import type { CardEffect, CharacterEffect } from '../content/effects';
import { modes } from '../modes';
import { distance, handLimit } from './rules';
import type { GameState } from './state';
import { timeoutAction, viewFor } from './view';

const use = (
  s: GameState,
  seat: number,
  effect: CardEffect,
  target?: number,
  pick?: 'hand' | number,
) =>
  act(s, seat, {
    type: 'use',
    card: find(s, seat, effect, 'gear'),
    ...(target !== undefined && { target }),
    ...(pick !== undefined && { pick }),
  });
const playPaying = (s: GameState, effect: CardEffect, cost: CardEffect, target?: number) =>
  act(s, 0, {
    type: 'play',
    card: find(s, 0, effect),
    cost: find(s, 0, cost),
    ...(target !== undefined && { target }),
    ...(effect === 'rag_time' && { pick: 'hand' as const }),
  });
const ability = (
  s: GameState,
  seat: number,
  what: CharacterEffect,
  cards: CardEffect[] = [],
  target?: number,
) => {
  const hand = [...(s.players[seat]?.hand ?? [])];
  const ids = cards.map((effect) => {
    const i = hand.findIndex((id) => s.cards[id]?.effect === effect);
    return hand.splice(i, 1)[0] ?? -1;
  });
  return act(s, seat, {
    type: 'ability',
    ability: what,
    cards: ids,
    ...(target !== undefined && { target }),
  });
};
const hands = (s: GameState) => s.players.map((p) => p.hand.length);
const four = (a: Seat, b: Seat = {}, c: Seat = {}, d: Seat = {}) => [a, b, c, d];

describe('cards paid for with another card', () => {
  it('needs exactly one other card', () => {
    const s = table(four({ hand: ['springfield', 'heal'] }));
    expect(code(() => play(s, 0, 'springfield', 2))).toBe('cannot_play');
    const { state } = playPaying(s, 'springfield', 'heal', 2);
    expect(state.pending).toMatchObject({ kind: 'attack', target: 2 });
    expect(state.discard).toHaveLength(2);
    const alone = table(four({ hand: ['springfield'] }));
    expect(viewFor(alone, 0).moves[0]?.blocked).toBe('no_cost');
  });

  it('lets Tequila heal anybody and Whisky heal 2', () => {
    const s = table(four({ hp: 1, hand: ['tequila', 'whisky', 'shot', 'shot'] }, { hp: 2 }));
    const one = playPaying(s, 'tequila', 'shot', 1).state;
    expect(hp(one)).toEqual([1, 3, 4, 4]);
    expect(hp(playPaying(one, 'whisky', 'shot').state)).toEqual([3, 3, 4, 4]);
  });

  it('takes a card from any distance with Rag Time', () => {
    const s = table(four({ hand: ['rag_time', 'heal'] }, {}, { hand: ['shot'] }));
    expect(hands(playPaying(s, 'rag_time', 'heal', 2).state)).toEqual([1, 0, 0, 0]);
  });

  it('goes round the table with Brawl and asks only about gear', () => {
    const s = table(
      four(
        { hand: ['brawl', 'heal'] },
        { hand: ['shot'] },
        { hand: ['shot'], gear: ['mustang'] },
        { gear: ['barrel'] },
      ),
    );
    let state = playPaying(s, 'brawl', 'heal').state;
    expect(hands(state)).toEqual([0, 0, 1, 0]);
    expect(state.pending).toMatchObject({ kind: 'strip', target: 0, victim: 2 });
    const pick = find(state, 2, 'mustang', 'gear');
    state = act(state, 0, { type: 'strip', pending: pid(state), pick }).state;
    expect(state.players[2]?.gear).toEqual([]);
    expect(state.pending).toMatchObject({ kind: 'strip', victim: 3 });
    const late = timeoutAction(state, () => 0);
    expect(late?.seat).toBe(0);
    if (late) state = act(state, late.seat, late.action).state;
    expect([state.pending, state.players[3]?.gear]).toEqual([null, []]);
  });
});

describe('Punch and Dodge', () => {
  it('hits only next to you, and not as the one shot of the turn', () => {
    const s = table(four({ hand: ['punch', 'shot'], gear: ['weapon_5'] }));
    expect(code(() => play(s, 0, 'punch', 2))).toBe('out_of_range');
    const hit = pass(play(s, 0, 'punch', 1).state, 1).state;
    expect(hp(hit)).toEqual([4, 3, 4, 4]);
    expect(play(hit, 0, 'shot', 2).state.pending?.target).toBe(2);
  });

  it('draws a card after a Dodge', () => {
    const s = play(table(four({ hand: ['shot'] }, { hand: ['dodge_draw'] })), 0, 'shot', 1).state;
    const { state } = answer(s, 1, 'dodge_draw');
    expect([hp(state)[1], hands(state)[1]]).toEqual([4, 1]);
  });
});

describe('gear for a later turn', () => {
  it('waits for the next turn', () => {
    let s = table(four({ hand: ['knife'] }));
    s = play(s, 0, 'knife').state;
    expect(code(() => use(s, 0, 'knife', 1))).toBe('cannot_play');
    s.players.forEach((p) => (p.fresh = []));
    s = use(s, 0, 'knife', 1).state;
    expect(s.pending).toMatchObject({ kind: 'attack', target: 1 });
    expect(s.players[0]?.gear).toEqual([]);
  });

  it.each([
    ['sombrero', 0],
    ['iron_plate', 0],
    ['ten_gallon_hat', 0],
    ['bible', 1],
  ] as const)('stops a shot with %s and draws %i', (effect, drawn) => {
    const s = play(table(four({ hand: ['shot'] }, { gear: [effect] })), 0, 'shot', 1).state;
    const { state } = act(s, 1, {
      type: 'answer',
      pending: pid(s),
      card: find(s, 1, effect, 'gear'),
    });
    expect([hp(state)[1], hands(state)[1], state.players[1]?.gear]).toEqual([4, drawn, []]);
  });

  it.each([
    ['derringer', 1, 1],
    ['pepperbox', 1, 0],
    ['buffalo_rifle', 2, 0],
  ] as const)('shoots with %s', (effect, target, drawn) => {
    const { state } = use(table(four({ gear: [effect] })), 0, effect, target);
    expect(state.pending).toMatchObject({ kind: 'attack', target });
    expect([hands(state)[0], state.shotsThisTurn]).toEqual([drawn, 0]);
  });

  it('shoots everybody with a Howitzer', () => {
    let s = use(table(four({ gear: ['howitzer'] })), 0, 'howitzer').state;
    for (const seat of [1, 2, 3]) s = pass(s, seat).state;
    expect(hp(s)).toEqual([4, 3, 3, 3]);
  });

  it('draws, heals, takes and removes', () => {
    const gear: CardEffect[] = ['pony_express', 'canteen', 'conestoga', 'can_can'];
    let s = table(four({ hp: 2, gear }, {}, { hand: ['shot', 'shot'] }));
    s = use(s, 0, 'pony_express').state;
    s = use(s, 0, 'canteen').state;
    s = use(s, 0, 'conestoga', 2, 'hand').state;
    s = use(s, 0, 'can_can', 2, 'hand').state;
    expect([hp(s)[0], hands(s)]).toEqual([3, [4, 0, 0, 0]]);
    expect(s.players[0]?.gear).toEqual([]);
  });
});

it('adds up both horses and both glasses', () => {
  const s = table(four({ gear: ['scope'] }, {}, { gear: ['mustang', 'hideout'] }));
  expect(distance(s, 0, 2)).toBe(3);
  const t = table(four({ gear: ['scope', 'binoculars'] }, {}, { gear: ['mustang', 'hideout'] }));
  expect(distance(t, 0, 2)).toBe(2);
});

describe('characters', () => {
  it('ignores diamonds, but not in a duel', () => {
    const s = table(
      four(
        { hand: [['shot', 'D', 5], ['duel', 'D', 5], 'shot'] },
        { character: 'ignore_diamonds' },
      ),
    );
    expect(viewFor(s, 0).moves.map((m) => m.targets?.includes(1))).toEqual([false, false, true]);
    const all = table(four({ hand: [['mass_shot', 'D', 5]] }, { character: 'ignore_diamonds' }));
    expect(play(all, 0, 'mass_shot').state.pending?.target).toBe(2);
  });

  it('switches off the gear of the others on her turn', () => {
    const seats = four(
      { hand: ['shot'], character: 'silence_gear' },
      { gear: ['barrel', 'sombrero', 'mustang'] },
    );
    const s = play(table(seats), 0, 'shot', 1).state;
    expect(s.pending?.kind).toBe('attack');
    expect(viewFor(s, 1).answers).toEqual([]);
    expect(distance(table(seats, [], { turn: 2 }), 0, 1)).toBe(2);
  });

  it.each([
    ['draw_by_wounds', 4, 1],
    ['draw_by_wounds', 1, 4],
    ['draw_three_cards', 4, 3],
  ] as const)('draws with %s at %i health', (character, health, drawn) => {
    const s = table(four({ character, hp: health }), [], { phase: 'draw' });
    expect(hands(act(s, 0, { type: 'draw', from: 'deck' }).state)[0]).toBe(drawn);
  });

  it('trades health for cards, down to 1', () => {
    let s = table(four({ character: 'bleed_to_draw', hp: 2 }));
    s = ability(s, 0, 'bleed_to_draw').state;
    expect([hp(s)[0], hands(s)[0]]).toEqual([1, 2]);
    expect(code(() => ability(s, 0, 'bleed_to_draw'))).toBe('cannot_play');
  });

  it('shoots once a turn for 2 cards', () => {
    const hand: CardEffect[] = ['heal', 'heal', 'shot', 'heal', 'heal'];
    let s = table(four({ character: 'two_for_shot', hand }));
    s = pass(ability(s, 0, 'two_for_shot', ['heal', 'heal'], 1).state, 1).state;
    expect(hp(s)[1]).toBe(3);
    expect(code(() => ability(s, 0, 'two_for_shot', ['heal', 'heal'], 1))).toBe('cannot_play');
    expect(play(s, 0, 'shot', 1).state.pending?.kind).toBe('attack');
  });

  it('stops a shot with any card, but not the Indians', () => {
    const seats = (card: CardEffect) =>
      four({ hand: [card] }, { character: 'anything_dodges', hand: ['heal'] });
    const s = play(table(seats('shot')), 0, 'shot', 1).state;
    expect(hp(answer(s, 1, 'heal').state)[1]).toBe(4);
    const t = play(table(seats('mass_shot_discard')), 0, 'mass_shot_discard').state;
    expect(viewFor(t, 1).answers).toEqual([]);
  });

  it('heals and draws when somebody goes out', () => {
    const s = table(
      four(
        { hand: ['shot'] },
        { hp: 1 },
        { character: 'heal_when_out', hp: 1 },
        { character: 'draw_when_out' },
      ),
    );
    const { state } = pass(play(s, 0, 'shot', 1).state, 1);
    expect([hp(state)[2], hands(state)[3]]).toEqual([3, 2]);
  });

  it('trades blue cards for cards, twice', () => {
    let s = table(
      four({ character: 'gear_for_cards', hand: ['barrel', 'scope', 'jail', 'knife'] }),
    );
    expect(code(() => ability(s, 0, 'gear_for_cards', ['knife']))).toBe('not_your_card');
    s = ability(s, 0, 'gear_for_cards', ['barrel']).state;
    s = ability(s, 0, 'gear_for_cards', ['jail']).state;
    expect(hands(s)[0]).toBe(6);
    expect(code(() => ability(s, 0, 'gear_for_cards', ['scope']))).toBe('cannot_play');
  });

  it('draws for cards used on somebody else’s turn, once the duel is over', () => {
    const s = table(
      four({ hand: ['duel', 'shot'] }, { character: 'draw_off_turn', hand: ['shot', 'shot'] }),
    );
    let t = answer(play(s, 0, 'duel', 1).state, 1, 'shot').state;
    expect(hands(t)[1]).toBe(1);
    t = answer(answer(t, 0, 'shot').state, 1, 'shot').state;
    expect(hands(t)[1]).toBe(0);
    expect(hands(pass(t, 0).state)[1]).toBe(2);
  });

  it('takes gear instead of drawing', () => {
    const seats = four({ character: 'draw_from_gear' }, {}, { gear: ['barrel'] });
    const s = table(seats, [], { phase: 'draw' });
    const card = find(s, 2, 'barrel', 'gear');
    const { state } = act(s, 0, { type: 'draw', from: 'gear', seat: 2, card });
    expect([state.players[0]?.hand, state.players[2]?.gear, state.phase]).toEqual([
      [card],
      [],
      'play',
    ]);
  });

  it('keeps 10 cards, and gets 2 health from Beer', () => {
    const s = table(four({ character: 'hold_ten' }, {}, {}, {}));
    expect(s.players[0] && handLimit(s, s.players[0])).toBe(10);
    const t = table(four({ character: 'strong_heal', hp: 1, hand: ['heal'] }));
    expect(hp(play(t, 0, 'heal').state)[0]).toBe(3);
  });

  it('borrows an ability until her next turn', () => {
    const seats = four({}, { character: 'copy_character' }, { character: 'draw_three_cards' });
    let s = act(table(seats), 0, { type: 'endTurn' }).state;
    expect(s.pending).toMatchObject({ kind: 'choose', target: 1, seats: [0, 2, 3] });
    s = act(s, 1, { type: 'choose', pending: pid(s), seat: 2 }).state;
    s = act(s, 1, { type: 'draw', from: 'deck' }).state;
    expect(hands(s)[1]).toBe(3);
    s = act(s, 1, { type: 'endTurn' }).state;
    expect(s.players[1]?.borrowed).toEqual(['draw_three_cards']);
  });
});

describe('three players', () => {
  const trio = (extra: Partial<GameState> = {}) =>
    table(
      [
        { role: 'deputy', hand: ['shot'] },
        { role: 'renegade', hp: 1 },
        { role: 'outlaw', hp: 1 },
      ],
      [],
      extra,
    );

  it('shows every role', () => {
    expect(viewFor(trio(), 1).players.map((p) => p.role)).toEqual(['deputy', 'renegade', 'outlaw']);
    expect(modes.classic.openRoles(3)).toBe(true);
  });

  it('is won by shooting your own target', () => {
    const { state } = pass(play(trio(), 0, 'shot', 1).state, 1);
    expect(state.result).toEqual({ side: 'law', winners: [0] });
  });

  it('goes on when somebody else falls, and then the last one wins', () => {
    const step = pass(play(trio(), 0, 'shot', 2).state, 2);
    expect(step.state.result).toBeNull();
    expect(types(step)).toContain('drew');
    expect(hands(step.state)[0]).toBe(3);
  });
});
