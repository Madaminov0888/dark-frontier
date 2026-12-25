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
import type { CardEffect } from '../content/effects';
import { CARS, railcars, type Station } from '../content/train';
import { distance, faresFor, mayShootAgain } from './rules';
import { cardOf, must, playerAt, type GameState, type TrainState } from './state';
import { timeoutAction, viewFor } from './view';

const LINE: Station[] = ['boom_town', 'san_tafe', 'tombrock', 'virginia_town'];
/** A table with a train. `cars` are the railcars behind the locomotive, the nearest first. */
function rail(
  seats: Seat[],
  cars: CardEffect[] = ['prisoner_car', 'private_car', 'caboose'],
  deck: Spec[] = [],
  train: Partial<TrainState> = {},
  extra: Partial<GameState> = {},
): GameState {
  const s = table(seats, deck, { packs: ['train-robbery'], ...extra });
  const worn = s.players.flatMap((p) => p.gear.map((id) => cardOf(s, id).effect));
  const list = [...cars, ...railcars.filter((c) => !cars.includes(c))].filter(
    (c) => !worn.includes(c),
  );
  const ids = list.map((effect) => {
    s.cards.push({ id: s.cards.length, effect, suit: 'S', rank: 2 });
    return s.cards.length - 1;
  });
  s.train = {
    stations: [...LINE],
    at: 1,
    engine: 'ironhorse',
    cars: ids.slice(0, CARS),
    yard: ids.slice(CARS),
    round: 1,
    moved: false,
    owes: false,
    taken: 0,
    free: false,
    ...train,
  };
  return s;
}
const effects = (s: GameState, ids: number[]) => ids.map((id) => cardOf(s, id).effect);
const gear = (s: GameState, seat: number) => effects(s, playerAt(s, seat).gear);
const hand = (s: GameState, seat: number) => effects(s, playerAt(s, seat).hand);
const board = (s: GameState, car: number, cards: number[] = [], target?: number) =>
  act(s, s.turn, { type: 'board', car, cards, ...(target !== undefined && { target }) });
const use = (s: GameState, effect: CardEffect, more: object = {}) =>
  act(s, s.turn, { type: 'use', card: find(s, s.turn, effect, 'gear'), ...more });
const end = (s: GameState) => act(s, s.turn, { type: 'endTurn' });
const train = (s: GameState) => must(s.train);

describe('the train', () => {
  it('moves by itself at the start of each round', () => {
    const s = rail([{}, {}, {}], undefined, [], {}, { turn: 2 });
    expect(train(end({ ...s, turn: 0 }).state).at).toBe(1);
    expect(train(end(s).state).at).toBe(2);
  });
  it('sells the railcar at a station for what it asks', () => {
    const s = rail([{ hand: ['shot', 'dodge'] }, {}]);
    expect(faresFor(s, playerAt(s, 0)).map((f) => f.blocked)).toEqual([
      null,
      'no_target',
      'no_target',
    ]);
    expect(code(() => board(s, 0, [find(s, 0, 'dodge')]))).toBe('not_your_card');
    const next = board(s, 0, [find(s, 0, 'shot')]).state;
    expect([gear(next, 0), hand(next, 0)]).toEqual([['prisoner_car'], ['dodge']]);
    expect(effects(next, train(next).cars).slice(0, 2)).toEqual(['private_car', 'caboose']);
    expect(train(next).cars).toHaveLength(3);
  });
  it('sells one a turn, and costs health in Tombrock', () => {
    const s = rail([{ hp: 2 }, {}], undefined, [], { at: 3 });
    const next = board(s, 0).state;
    expect([hp(next)[0], gear(next, 0)]).toEqual([1, ['prisoner_car']]);
    expect(faresFor(next, playerAt(next, 0))[0]?.blocked).toBe('used_up');
    expect(code(() => board(rail([{ hp: 1 }, {}], undefined, [], { at: 3 }), 0))).toBe(
      'cannot_play',
    );
  });
  it('takes gear as payment, but no burden', () => {
    const s = rail([{ gear: ['barrel', 'jail'] }, {}], undefined, [], {
      stations: ['deathwood', ...LINE],
    });
    const [barrel, jail] = playerAt(s, 0).gear;
    expect(faresFor(s, playerAt(s, 0))[0]?.from).toEqual([barrel]);
    expect(code(() => board(s, 0, [must(jail)]))).toBe('not_your_card');
    expect(gear(board(s, 0, [must(barrel)]).state, 0)).toEqual(['jail', 'prisoner_car']);
  });
  it('can be moved once a turn, and then a railcar has to be taken', () => {
    const s = rail([{ hand: [['shot', 'H', 5]] }, {}]);
    expect(viewFor(s, 0).canAdvance).toBe(true);
    const moved = act(s, 0, { type: 'advance' }).state;
    expect([train(moved).at, train(moved).owes]).toEqual([2, true]);
    expect(code(() => end(moved))).toBe('must_board');
    expect(timeoutAction(moved, () => 0)?.action.type).toBe('board');
    const next = board(moved, 0, [find(moved, 0, 'shot')]).state;
    expect(code(() => act(next, 0, { type: 'advance' }))).toBe('cannot_play');
    expect(code(() => end(next))).toBe('allowed');
  });
  it('cannot be moved to where nothing can be paid', () => {
    const s = rail([{ hand: [['dodge', 'C', 5]] }, {}]);
    expect(code(() => act(s, 0, { type: 'advance' }))).toBe('cannot_play');
  });
  it('puts a discarded railcar behind the others, never on the pile', () => {
    const s = rail(
      [{ hand: ['force_discard'] }, { gear: ['caboose'] }],
      ['prisoner_car', 'private_car'],
    );
    const next = play(s, 0, 'force_discard', 1, find(s, 1, 'caboose', 'gear')).state;
    expect(effects(next, next.discard)).toEqual(['force_discard']);
    expect(effects(next, train(next).yard).at(-1)).toBe('caboose');
  });
  it('lays a stolen railcar in front of the thief', () => {
    const s = rail([{ hand: ['steal_near'] }, { gear: ['caboose'] }]);
    const next = play(s, 0, 'steal_near', 1, find(s, 1, 'caboose', 'gear')).state;
    expect([hand(next, 0), gear(next, 0)]).toEqual([[], ['caboose']]);
  });
});

describe('the end of the line', () => {
  it('shoots at everybody with Ironhorse, for which nobody is to blame', () => {
    const s = rail([{ hand: ['next_stop'] }, { hp: 1 }, {}], undefined, [], { at: 3 });
    const shot = play(s, 0, 'next_stop').state;
    expect(shot.pending).toMatchObject({ kind: 'attack', attack: 'train', target: 0 });
    const out = pass(pass(shot, 0).state, 1);
    const next = pass(out.state, 2).state;
    expect(hp(next)).toEqual([3, 0, 3]);
    // No reward for the outlaw.
    expect(hand(next, 0)).toHaveLength(1);
    expect(train(next)).toMatchObject({ engine: 'leland', at: 0 });
  });
  it('opens a store with Leland', () => {
    const s = rail([{ hand: ['next_stop'] }, {}], undefined, [], { at: 3, engine: 'leland' });
    expect(play(s, 0, 'next_stop').state.pending).toMatchObject({ kind: 'draft', target: 0 });
  });
  it('comes before the turn goes on', () => {
    const s = rail([{}, { gear: ['jail'] }], undefined, [], { at: 3 }, { first: 1 });
    let next = end(s).state;
    expect(next.pending).toMatchObject({ attack: 'train', target: 1 });
    next = pass(pass(next, 1).state, 0).state;
    expect(next.pending).toMatchObject({ kind: 'check', test: 'jail' });
  });
  it('happens twice or not at all with Full Steam', () => {
    const s = rail([{ hand: ['full_steam'] }, {}]);
    const asks = play(s, 0, 'full_steam').state;
    const none = pass(asks, 0).state;
    expect([none.pending, train(none).engine]).toEqual([null, 'leland']);
    let twice = act(asks, 0, { type: 'toss', pending: pid(asks), cards: [] }).state;
    for (const seat of [0, 1, 0, 1]) twice = pass(twice, seat).state;
    expect([hp(twice), twice.pending]).toEqual([[2, 2], null]);
  });
});

describe('cards', () => {
  it('lets Map throw one of the next cards away', () => {
    const s = rail([{}, { gear: ['map'] }], undefined, ['shot', 'dodge', 'heal']);
    const asks = end(s).state;
    expect(viewFor(asks, 1).pending?.cards.map((c) => c.effect)).toEqual(['shot', 'dodge']);
    expect(viewFor(asks, 0).pending?.cards).toEqual([]);
    const gone = act(asks, 1, {
      type: 'pick',
      pending: pid(asks),
      card: must(asks.pending && 'cards' in asks.pending ? asks.pending.cards[0] : null),
    }).state;
    expect(hand(act(gone, 1, { type: 'draw', from: 'deck' }).state, 1)).toEqual(['dodge', 'heal']);
    expect(hand(act(pass(asks, 1).state, 1, { type: 'draw', from: 'deck' }).state, 1)).toEqual([
      'shot',
      'dodge',
    ]);
  });
  it('draws for a lost card with Refund, and at the end of a turn with Strongbox', () => {
    const s = rail([
      { hand: ['steal_near'], gear: ['strongbox'] },
      { hand: ['shot'], gear: ['refund'] },
    ]);
    const next = play(s, 0, 'steal_near', 1, 'hand').state;
    expect(hand(next, 1)).toEqual(['draw_two']);
    expect(hand(end(next).state, 0)).toEqual(['shot', 'draw_two']);
  });
  it('allows 2 BANG! with Dragoon', () => {
    const s = rail(
      [{ character: 'draw_on_damage', gear: ['dragoon'] }, {}],
      undefined,
      [],
      {},
      { shotsThisTurn: 1 },
    );
    expect(mayShootAgain(s, playerAt(s, 0))).toBe(true);
    expect(mayShootAgain({ ...s, shotsThisTurn: 2 }, playerAt(s, 0))).toBe(false);
  });
  it('keeps the bullet with Evaded!', () => {
    const s = rail([{ hand: ['shot'] }, { hand: ['evaded'] }]);
    const next = answer(play(s, 0, 'shot', 1).state, 1, 'evaded').state;
    expect([hand(next, 1), hp(next)[1]]).toEqual([['shot'], 4]);
  });
  it('brings Knife Revolver back when it was stopped', () => {
    const s = rail([{ hand: ['knife_revolver'] }, { hand: ['dodge'] }]);
    const shot = play(s, 0, 'knife_revolver', 1).state;
    expect(hand(answer(shot, 1, 'dodge').state, 0)).toEqual(['knife_revolver']);
    expect(hand(pass(shot, 1).state, 0)).toEqual([]);
  });
  it('copies the top of the pile with Money Bag', () => {
    const s = rail([{ hand: ['draw_two', 'money_bag'] }, {}]);
    expect(code(() => play(s, 0, 'money_bag'))).toBe('cannot_play');
    const next = play(play(s, 0, 'draw_two').state, 0, 'money_bag').state;
    expect(hand(next, 0)).toHaveLength(4);
  });
  it('shoots at those with the most health with Most Wanted', () => {
    const s = rail([{ hand: ['most_wanted'] }, { hp: 3 }, { hp: 2 }, { hp: 3 }]);
    const next = play(s, 0, 'most_wanted').state;
    expect(hp(pass(pass(next, 1).state, 3).state)).toEqual([4, 2, 2, 2]);
  });
  it('swaps gear, and discards what is there twice', () => {
    const s = rail([
      { hand: ['switch'], gear: ['weapon_2', 'barrel'] },
      { gear: ['weapon_4', 'mustang'] },
    ]);
    const go = (mine: CardEffect, theirs: CardEffect) =>
      act(s, 0, {
        type: 'play',
        card: find(s, 0, 'switch'),
        target: 1,
        cost: find(s, 0, mine, 'gear'),
        pick: find(s, 1, theirs, 'gear'),
      }).state;
    const plain = go('barrel', 'mustang');
    expect([gear(plain, 0), gear(plain, 1)]).toEqual([
      ['weapon_2', 'mustang'],
      ['weapon_4', 'barrel'],
    ]);
    const armed = go('barrel', 'weapon_4');
    expect([gear(armed, 0), gear(armed, 1)]).toEqual([['weapon_4'], ['mustang', 'barrel']]);
  });
  it('robs card by card', () => {
    const s = rail([{ hand: ['train_robbery'] }, { gear: ['barrel', 'mustang'] }]);
    const asks = play(s, 0, 'train_robbery', 1).state;
    expect(viewFor(asks, 1).pending).toMatchObject({
      by: 'train_robbery',
      gear: find(s, 1, 'barrel', 'gear'),
    });
    const second = act(asks, 1, { type: 'toss', pending: pid(asks), cards: [] }).state;
    const shot = pass(second, 1).state;
    expect(shot.pending).toMatchObject({ kind: 'attack', attack: 'shot' });
    const next = pass(shot, 1).state;
    expect([gear(next, 1), hp(next)[1]]).toEqual([['mustang'], 3]);
  });
  it('gives a free railcar with Water Tower', () => {
    const s = rail([{ hand: ['water_tower', 'shot'] }, {}]);
    const free = board(play(s, 0, 'water_tower').state, 2).state;
    expect(gear(free, 0)).toEqual(['caboose']);
    expect(code(() => board(free, 0, [find(free, 0, 'shot')]))).toBe('allowed');
  });
});

describe('railcars', () => {
  it('stop a shot at the cost of other gear', () => {
    const s = rail([{ hand: ['shot'] }, { gear: ['sleeper_car', 'mustang'] }], undefined, []);
    s.tower = true;
    const shot = play(s, 0, 'shot', 1).state;
    expect(viewFor(shot, 1).answers).toEqual([find(shot, 1, 'mustang', 'gear')]);
    const id = find(shot, 1, 'mustang', 'gear');
    const next = act(shot, 1, { type: 'answer', pending: pid(shot), card: id }).state;
    expect([hp(next)[1], gear(next, 1), next.used.sleeper_car]).toEqual([4, ['sleeper_car'], 1]);
  });
  it('count as a shot in a duel with the Sleeper Car, not with the Caboose', () => {
    const go = (car: CardEffect) => {
      const s = rail([{ hand: ['duel'] }, { gear: [car, 'barrel'] }]);
      return play(s, 0, 'duel', 1).state;
    };
    expect(viewFor(go('caboose'), 1).answers).toEqual([]);
    const s = go('sleeper_car');
    const card = find(s, 1, 'barrel', 'gear');
    expect(act(s, 1, { type: 'answer', pending: pid(s), card }).state.pending).toMatchObject({
      kind: 'duel',
      target: 0,
    });
  });
  it('make the Baggage Car a Beer, a shot or a dodge', () => {
    const s = rail([{ hp: 2, gear: ['baggage_car'] }, {}, {}]);
    expect(hp(use(s, 'baggage_car', { target: 0 }).state)[0]).toBe(3);
    expect(use(s, 'baggage_car', { target: 1 }).state.pending).toMatchObject({ kind: 'attack' });
    const other = rail([{ hand: ['shot'] }, { gear: ['baggage_car'] }]);
    const shot = play(other, 0, 'shot', 1).state;
    expect(viewFor(shot, 1).answers).toHaveLength(1);
  });
  it('keep a player in the game as a ghost', () => {
    const s = rail([{ hand: ['shot'] }, { hp: 1, gear: ['ghost_car', 'barrel'] }, {}, {}]);
    const shot = check(play(s, 0, 'shot', 1).state, 1).state;
    const next = pass(shot, 1).state;
    expect(playerAt(next, 1)).toMatchObject({ alive: true, ghost: true, bound: true, hp: 0 });
    expect(gear(next, 1)).toEqual(['ghost_car']);
  });
  it('never put the Sheriff on the Ghost Car', () => {
    const s = rail([{ hand: ['shot'] }, {}, { alive: false }], ['ghost_car']);
    expect(faresFor(s, playerAt(s, 0))[0]?.targets).toEqual([1, 2]);
    const next = board(s, 0, [find(s, 0, 'shot')], 2).state;
    expect(playerAt(next, 2)).toMatchObject({ alive: true, ghost: true });
  });
  it('change distances', () => {
    const s = rail([{ gear: ['lumber_flatcar'] }, { gear: ['observation_car'] }, {}]);
    expect([distance(s, 0, 1), distance(s, 1, 0), distance(s, 2, 1)]).toEqual([3, 1, 2]);
  });
  it('protect from duels and from shots without a hand', () => {
    const s = rail([
      { hand: ['duel', 'shot', 'mass_shot_discard'] },
      { gear: ['prisoner_car', 'private_car'] },
    ]);
    expect(code(() => play(s, 0, 'duel', 1))).toBe('cannot_play');
    expect(code(() => play(s, 0, 'shot', 1))).toBe('cannot_play');
    expect(play(s, 0, 'mass_shot_discard').state.pending).toBeNull();
  });
  it('give one more turn with the Express Car', () => {
    const s = rail([{ hand: ['shot'], gear: ['express_car'] }, {}]);
    const next = use(s, 'express_car').state;
    expect([next.turn, next.phase, next.encore, hand(next, 0)]).toEqual([0, 'draw', true, []]);
  });
  it('share cards and railcars', () => {
    const s = rail(
      [
        { gear: ['mail_car', 'lounge_car', 'cattle_truck', 'circus_wagon'] },
        { hand: ['shot', 'heal'] },
      ],
      ['prisoner_car', 'private_car', 'caboose', 'lumber_flatcar', 'dining_car'],
    );
    const mail = use(s, 'mail_car', { target: 1 }).state;
    const given = act(mail, 0, {
      type: 'toss',
      pending: pid(mail),
      cards: [must(playerAt(mail, 0).hand[0])],
    }).state;
    expect([hand(given, 0).length, hand(given, 1).length]).toEqual([2, 3]);
    const lounge = use(s, 'lounge_car', { target: 1 }).state;
    expect([gear(lounge, 0).at(-1), gear(lounge, 1)]).toEqual(['dining_car', ['lumber_flatcar']]);
    const circus = use(s, 'circus_wagon').state;
    expect(circus.pending).toMatchObject({ kind: 'toss', target: 1, count: 1 });
  });
  it('take back a discarded card with the Cattle Truck', () => {
    const s = rail([{ hand: ['draw_two', 'heal'], hp: 3, gear: ['cattle_truck'] }, {}, {}]);
    const next = use(play(play(s, 0, 'draw_two').state, 0, 'heal').state, 'cattle_truck').state;
    expect(viewFor(next, 0).pending?.cards.map((c) => c.effect)).toEqual(['heal', 'draw_two']);
  });
  it('heal with a heart in the Dining Car', () => {
    const s = rail([{}, { hp: 2, gear: ['dining_car'] }], undefined, [['shot', 'H', 5]]);
    const next = check(end(s).state, 1).state;
    expect([hp(next)[1], next.phase]).toEqual([3, 'draw']);
  });
});

describe('characters', () => {
  it('takes up to 3 railcars', () => {
    let s = rail([{ character: 'many_cars', hand: ['shot', 'shot', 'shot', 'shot'] }, {}]);
    const pay = () => board(s, 0, [find(s, 0, 'shot')]);
    for (let i = 0; i < 3; i++) s = pay().state;
    expect(code(pay)).not.toBe('allowed');
  });
  it('pays nothing for the first', () => {
    const s = rail([{ character: 'free_ride' }, {}]);
    expect(gear(board(s, 0).state, 0)).toEqual(['prisoner_car']);
  });
  it('sends a shot on with a card of its suit', () => {
    const s = rail([
      { hand: [['shot', 'H', 5]] },
      {
        character: 'pass_shot',
        hand: [
          ['draw_two', 'H', 9],
          ['draw_two', 'S', 9],
        ],
      },
      {},
      {},
    ]);
    const shot = play(s, 0, 'shot', 1).state;
    expect(viewFor(shot, 1).answers).toEqual([playerAt(shot, 1).hand[0]]);
    const next = answer(shot, 1, 'draw_two');
    expect(next.state.pending).toMatchObject({ kind: 'attack', source: 0, target: 2 });
    expect(types(next)).toContain('answered');
  });
  it('draws at the end of a turn', () => {
    expect(hand(end(rail([{ character: 'draw_at_end' }, {}])).state, 0)).toHaveLength(1);
  });
  it('gains at the end of the line', () => {
    const s = rail([
      { hand: ['full_steam'] },
      { character: 'draw_at_terminus' },
      { character: 'swap_at_terminus', hand: ['shot'] },
    ]);
    const next = pass(play(s, 0, 'full_steam').state, 0).state;
    expect(hand(next, 1)).toHaveLength(2);
    expect(next.pending).toMatchObject({ kind: 'swap', target: 2 });
  });
  it('leaves one player out', () => {
    const s = rail([{ character: 'spare_one', hand: ['mass_shot'] }, {}, {}]);
    const shot = act(s, 0, { type: 'play', card: find(s, 0, 'mass_shot'), spare: 1 }).state;
    expect(hp(pass(shot, 2).state)).toEqual([4, 4, 3]);
    const other = rail([{ hand: ['mass_shot'] }, {}, {}]);
    expect(
      code(() => act(other, 0, { type: 'play', card: find(other, 0, 'mass_shot'), spare: 1 })),
    ).toBe('bad_target');
  });
  it('moves the train without taking a railcar', () => {
    const s = rail([{ character: 'double_advance' }, {}]);
    const next = act(s, 0, { type: 'ability', ability: 'double_advance', cards: [] }).state;
    expect([train(next).at, train(next).owes]).toEqual([2, false]);
  });
});
