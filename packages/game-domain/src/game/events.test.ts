import { describe, expect, it } from 'vitest';
import {
  act,
  answer,
  check,
  code,
  find,
  hp,
  pass,
  pid,
  play,
  table,
  types,
  type Seat,
  type Spec,
} from '../../test/table';
import type { EventEffect } from '../content/events';
import type { GameAction } from './actions';
import { distance, drawsPerTurn, moveFor, suitOf } from './rules';
import { must, type GameState } from './state';
import { timeoutAction, viewFor } from './view';

const BLANK: Seat[] = [{}, {}, {}, {}];
/** A table where `event` counts. */
const during = (
  event: EventEffect,
  seats: Seat[] = BLANK,
  deck: Spec[] = [],
  extra: Partial<GameState> = {},
) => table(seats, deck, { event, eventRound: 2, round: 2, ...extra });
/** A table where the last player is about to end the round and `event` comes next. */
const before = (event: EventEffect, seats: Seat[] = BLANK, deck: Spec[] = []) =>
  table(seats, deck, { events: [event, 'high_noon'], turn: 3 });
const end = (s: GameState) => act(s, s.turn, { type: 'endTurn' });
const draw = (s: GameState) => act(s, s.turn, { type: 'draw', from: 'deck' });
const seat = (s: GameState, i: number) => must(s.players[i], 'seat');
const hands = (s: GameState) => s.players.map((p) => p.hand.length);
const alive = (s: GameState) => s.players.map((p) => p.alive);

describe('turning events over', () => {
  it('shows a new one when a round starts, and only then', () => {
    const step = end(before('thirst'));
    expect(types(step)).toContain('event');
    expect(step.state).toMatchObject({ event: 'thirst', events: ['high_noon'], round: 2 });
    const later = end({ ...step.state, phase: 'play' });
    expect(later.state.event).toBe('thirst');
  });

  it('has none in the first round', () => {
    const s = table(BLANK, [], { events: ['thirst', 'high_noon'] });
    expect(end(s).state.event).toBeNull();
  });

  it('keeps the last one', () => {
    const s = during('high_noon', BLANK, [], { turn: 3, events: [] });
    expect(end(s).state.event).toBe('high_noon');
  });
});

describe('High Noon', () => {
  it('Blessing and Curse change every suit', () => {
    expect(suitOf(during('blessing', [{ hand: ['shot'] }, {}]), 0)).toBe('H');
    expect(suitOf(during('curse', [{ hand: ['shot'] }, {}]), 0)).toBe('S');
  });

  it('Ghost Town brings players back for one turn, and nothing can hurt them', () => {
    const s = during('ghost_town', [{}, { alive: false }, {}, {}]);
    const back = end(s);
    expect(types(back)).toContain('returned');
    expect(back.state.players[1]).toMatchObject({ alive: true, ghost: true, hp: 0 });
    const drawn = draw(back.state).state;
    expect(hands(drawn)[1]).toBe(3);
    const gone = end(drawn).state;
    expect(gone.turn).toBe(2);
    expect(alive(gone)[1]).toBe(false);
    expect(hands(gone)[1]).toBe(0);
  });

  it('Gold Rush turns the order round', () => {
    expect(end(during('gold_fever')).state.turn).toBe(3);
  });

  it('Hangover takes away every ability', () => {
    const s = during('hangover', [{}, { character: 'built_in_mustang' }, {}, {}]);
    expect(distance(s, 0, 1)).toBe(1);
  });

  it('Shootout allows a second BANG!, not a third', () => {
    const s = during('shootout', [
      { character: 'draw_on_damage', hand: ['shot', 'shot', 'shot'] },
      { hp: 4 },
      {},
      {},
    ]);
    const one = pass(play(s, 0, 'shot', 1).state, 1).state;
    const two = pass(play(one, 0, 'shot', 1).state, 1).state;
    expect(hp(two)[1]).toBe(2);
    expect(code(() => play(two, 0, 'shot', 1))).toBe('cannot_play');
  });

  it('The Daltons cost each owner one blue card of their choice', () => {
    const s = before('daltons', [{ gear: ['barrel', 'scope'] }, { gear: ['bible'] }, {}, {}]);
    const step = end(s);
    expect(step.state.pending).toMatchObject({ kind: 'strip', target: 0, victim: 0 });
    const strip = { type: 'strip', pending: pid(step.state) } as const;
    expect(code(() => act(step.state, 0, { ...strip, pick: 'hand' }))).toBe('bad_target');
    const { state } = act(step.state, 0, {
      ...strip,
      pick: find(step.state, 0, 'barrel', 'gear'),
    });
    // Gear for a later turn is not blue.
    expect(state.pending).toBeNull();
    expect(state.players.map((p) => p.gear.length)).toEqual([1, 1, 0, 0]);
  });

  it('The Doctor heals everybody with the least health', () => {
    expect(hp(end(before('doctor', [{ hp: 3 }, { hp: 1 }, { hp: 1 }, { hp: 4 }])).state)).toEqual([
      3, 2, 2, 4,
    ]);
  });

  it('The Reverend stops Beer, even against the last hit', () => {
    const s = during('reverend', [
      { hp: 1, hand: ['heal', 'shot'] },
      { hp: 1, hand: ['heal'] },
    ]);
    expect(moveFor(s, seat(s, 0), find(s, 0, 'heal')).blocked).toBe('event');
    const shot = play(s, 0, 'shot', 1).state;
    expect(code(() => answer(shot, 1, 'heal'))).toBe('cannot_answer');
  });

  it('The Sermon stops BANG! in one’s own turn only', () => {
    const s = during('sermon', [{ hand: ['shot', 'mass_shot_discard'] }, { hand: ['shot'] }]);
    expect(code(() => play(s, 0, 'shot', 1))).toBe('cannot_play');
    expect(code(() => answer(play(s, 0, 'mass_shot_discard').state, 1, 'shot'))).toBe('allowed');
  });

  it('Thirst draws 1 and Train Arrival draws 3', () => {
    const open = { phase: 'draw' } as const;
    expect(hands(draw(during('thirst', BLANK, [], open)).state)[0]).toBe(1);
    expect(hands(draw(during('train_arrival', BLANK, [], open)).state)[0]).toBe(3);
    const three = during('thirst', [{ character: 'draw_three_cards' }, {}]);
    expect(drawsPerTurn(three, seat(three, 0))).toBe(2);
  });

  it('High Noon costs 1 health each turn and can put a player out', () => {
    expect(hp(end(during('high_noon')).state)[1]).toBe(3);
    const dying = end(during('high_noon', [{}, { hp: 1 }, {}, {}])).state;
    expect(dying.pending).toMatchObject({ kind: 'dying', target: 1 });
    const { state } = pass(dying, 1);
    expect(alive(state)[1]).toBe(false);
    expect(state.turn).toBe(2);
  });
});

describe('A Fistful of Cards', () => {
  it('Abandoned Mine draws from the pile and discards onto the deck', () => {
    const s = during('abandoned_mine', [{ hp: 1, hand: ['shot', 'duel'] }, {}, {}, {}], ['scope']);
    seat(s, 0).hp = 1;
    const over = end(s).state;
    const id = find(over, 0, 'duel');
    const { state } = act(over, 0, { type: 'discard', card: id });
    expect(state.deck.at(-1)).toBe(id);
    const pile = during('abandoned_mine', BLANK, [], { phase: 'draw' });
    const top = must(pile.deck.pop());
    pile.discard.push(top);
    expect(draw(pile).state.players[0]?.hand).toContain(top);
  });

  it('Ambush puts everybody next to each other', () => {
    expect(distance(during('ambush'), 0, 2)).toBe(1);
    expect(distance(during('ambush', [{}, {}, { gear: ['mustang'] }, {}]), 0, 2)).toBe(2);
  });

  it('Blood Brothers gives 1 health away, never the last', () => {
    const give: GameAction = {
      type: 'ability',
      ability: 'blood_brothers',
      cards: [],
      target: 1,
    };
    const open = { phase: 'draw' } as const;
    const s = during('blood_brothers', [{ hp: 3 }, { hp: 1 }, {}, {}], [], open);
    const { state } = act(s, 0, give);
    expect(hp(state).slice(0, 2)).toEqual([2, 2]);
    expect(code(() => act(state, 0, give))).toBe('cannot_play');
    const last = during('blood_brothers', [{ hp: 1 }, { hp: 1 }, {}, {}], [], open);
    expect(code(() => act(last, 0, give))).toBe('cannot_play');
  });

  it('Dead Man brings back the first who went out, for good and once', () => {
    const s = during('dead_man', [{}, { alive: false }, { alive: false }, {}], [], {
      fallen: [2, 1],
    });
    const { state } = end(s);
    expect(state.turn).toBe(2);
    expect(state.players[2]).toMatchObject({ alive: true, ghost: false, hp: 2 });
    expect(hands(state)[2]).toBe(2);
    expect(state.returned).toBe(true);
  });

  it('Hard Liquor heals instead of drawing', () => {
    const s = during('hard_liquor', [{ hp: 2 }, {}, {}, {}], [], { phase: 'draw' });
    const { state } = act(s, 0, { type: 'ability', ability: 'hard_liquor', cards: [] });
    expect(state).toMatchObject({ phase: 'play' });
    expect([hp(state)[0], hands(state)[0]]).toEqual([3, 0]);
  });

  it('Lasso switches gear off', () => {
    const s = during('lasso', [{ hand: ['shot'] }, { gear: ['mustang', 'barrel'] }, {}, {}]);
    expect(distance(s, 0, 1)).toBe(1);
    expect(play(s, 0, 'shot', 1).state.pending?.kind).toBe('attack');
  });

  it('Law of the West makes the second card compulsory', () => {
    const s = during('law_of_the_west', BLANK, ['dodge', 'mass_heal'], { phase: 'draw' });
    const step = draw(s);
    expect(types(step)).toContain('ordered');
    // It heals nobody here, but it can be played.
    expect(code(() => end(step.state))).toBe('must_play');
    expect(timeoutAction(step.state, () => 0)?.action.type).toBe('play');
    expect(code(() => end(play(step.state, 0, 'mass_heal').state))).toBe('allowed');
    const useless = during('law_of_the_west', BLANK, ['mass_heal', 'dodge'], { phase: 'draw' });
    expect(code(() => end(draw(useless).state))).toBe('allowed');
  });

  it('Peyote keeps every right guess and ends with a wrong one', () => {
    const s = during(
      'peyote',
      BLANK,
      [
        ['shot', 'H', 5],
        ['shot', 'S', 5],
      ],
      { phase: 'draw' },
    );
    const one = act(s, 0, { type: 'guess', red: true }).state;
    expect([one.phase, hands(one)[0]]).toEqual(['draw', 1]);
    const two = act(one, 0, { type: 'guess', red: true }).state;
    expect([two.phase, hands(two)[0]]).toEqual(['play', 1]);
    expect(code(() => draw(s))).toBe('cannot_play');
  });

  it('Ranch swaps any number of cards once', () => {
    const s = during('ranch', [{ hand: ['duel', 'shot'] }, {}, {}, {}], [], { phase: 'draw' });
    const drawn = draw(s).state;
    expect(drawn.pending).toMatchObject({ kind: 'swap', target: 0 });
    const cards = [find(drawn, 0, 'duel'), find(drawn, 0, 'shot')];
    const { state } = act(drawn, 0, { type: 'swap', pending: pid(drawn), cards });
    expect([state.pending, hands(state)[0]]).toEqual([null, 4]);
    expect(pass(drawn, 0).state.pending).toBeNull();
  });

  it('Ricochet shoots gear at any distance, and a Missed! saves it', () => {
    const s = during('ricochet', [
      { hand: ['shot'] },
      {},
      { gear: ['barrel'], hand: ['dodge'] },
      {},
    ]);
    const shot = act(s, 0, {
      type: 'ability',
      ability: 'ricochet',
      cards: [find(s, 0, 'shot')],
      target: 2,
      pick: find(s, 2, 'barrel', 'gear'),
    }).state;
    expect(viewFor(shot, 1).pending).toMatchObject({
      target: 2,
      gear: find(s, 2, 'barrel', 'gear'),
    });
    expect(answer(shot, 2, 'dodge').state.players[2]?.gear).toHaveLength(1);
    const lost = pass(shot, 2).state;
    expect(lost.players[2]?.gear).toHaveLength(0);
    expect(hp(lost)[2]).toBe(4);
  });

  it('Russian Roulette goes round until somebody has no Missed!', () => {
    const s = before('russian_roulette', [{ hand: ['dodge'] }, {}, {}, {}]);
    const first = end(s).state;
    expect(first.pending).toMatchObject({ kind: 'roulette', target: 0 });
    const second = answer(first, 0, 'dodge').state;
    expect(second.pending).toMatchObject({ kind: 'roulette', target: 1 });
    const { state } = pass(second, 1);
    expect(hp(state)).toEqual([4, 2, 4, 4]);
    expect(state).toMatchObject({ pending: null, turn: 0, phase: 'draw' });
  });

  it('Sniper needs 2 BANG! and 2 Missed!', () => {
    const s = during('sniper', [{ hand: ['shot', 'shot'] }, { hand: ['dodge'] }, {}, {}]);
    const { state } = act(s, 0, {
      type: 'ability',
      ability: 'sniper',
      cards: seat(s, 0).hand,
      target: 1,
    });
    expect(state.pending).toMatchObject({ kind: 'attack', needed: 2 });
    expect(answer(state, 1, 'dodge').state.pending).toMatchObject({ needed: 1 });
  });

  it('The Judge keeps gear in the hand', () => {
    const s = during('judge', [{ hand: ['barrel', 'jail'] }, {}]);
    expect(code(() => play(s, 0, 'barrel'))).toBe('cannot_play');
    expect(code(() => play(s, 0, 'jail', 1))).toBe('cannot_play');
  });

  it('Vendetta gives one more turn on a heart', () => {
    const s = during('vendetta', BLANK, [['shot', 'H', 5]]);
    const asked = end(s).state;
    expect(asked.pending).toMatchObject({ kind: 'check', test: 'vendetta' });
    const again = check(asked, 0).state;
    expect(again).toMatchObject({ turn: 0, encore: true, phase: 'draw' });
    expect(end(draw(again).state).state.turn).toBe(1);
    expect(check(end(during('vendetta', BLANK, [['shot', 'S', 5]])).state, 0).state.turn).toBe(1);
  });

  it('A Fistful of Cards shoots once for every card in hand', () => {
    const s = during('fistful_of_cards', [{}, { hand: ['dodge', 'shot'] }, {}, {}]);
    const one = end(s).state;
    expect(one.pending).toMatchObject({ kind: 'attack', attack: 'barrage', target: 1 });
    const two = answer(one, 1, 'dodge').state;
    const { state } = pass(two, 1);
    expect(hp(state)[1]).toBe(3);
    expect(state).toMatchObject({ pending: null, turn: 1, phase: 'draw' });
  });
});
