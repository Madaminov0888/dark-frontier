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
import type { GameAction } from './actions';
import { MAX_LOAD, TOKENS } from '../content/effects';
import { boostFor, tokensLeft, tokensOf } from './rules';
import { cardOf, playerAt, type GameState } from './state';
import { viewFor } from './view';

interface Loaded {
  tokens?: number;
  /** Tokens on each piece of gear, 3 when left out. */
  loads?: number[];
}
function armed(
  seats: (Seat & Loaded)[],
  deck: Spec[] = [],
  extra: Partial<GameState> = {},
): GameState {
  const s = table(seats, deck, { packs: ['armed-dangerous'], ...extra });
  seats.forEach(({ tokens = 0, loads }, seat) => {
    const p = playerAt(s, seat);
    p.tokens = tokens;
    p.gear.forEach((id, i) => {
      const load = loads?.[i] ?? 0;
      if (load > 0) s.loads[id] = load;
    });
  });
  return s;
}
type Play = Extract<GameAction, { type: 'play' }>;
const boosted = (s: GameState, effect: CardEffect, more: Partial<Play> = {}) =>
  act(s, s.turn, { type: 'play', card: find(s, s.turn, effect), ...more });
const use = (s: GameState, effect: CardEffect, more: object = {}) =>
  act(s, s.turn, { type: 'use', card: find(s, s.turn, effect, 'gear'), ...more });
const load = (s: GameState) => s.players.map((p) => p.tokens);
const on = (s: GameState, seat: number, effect: CardEffect) =>
  s.loads[find(s, seat, effect, 'gear')] ?? 0;
const hand = (s: GameState, seat: number) =>
  playerAt(s, seat).hand.map((id) => cardOf(s, id).effect);
const gear = (s: GameState, seat: number) =>
  playerAt(s, seat).gear.map((id) => cardOf(s, id).effect);

describe('load tokens', () => {
  it('come with loaded gear, and one with each blue card', () => {
    const s = armed([{ hand: ['crate', 'barrel'] }, {}]);
    const crate = play(s, 0, 'crate').state;
    expect([on(crate, 0, 'crate'), load(crate)[0]]).toEqual([3, 0]);
    expect(load(play(crate, 0, 'barrel').state)[0]).toBe(1);
  });
  it('do not exist without the expansion', () => {
    expect(load(play(table([{ hand: ['barrel'] }, {}]), 0, 'barrel').state)).toEqual([0, 0]);
  });
  it('come with every card discarded at the end of a turn', () => {
    const s = armed([{ hp: 1, hand: ['shot', 'shot', 'shot'] }, {}]);
    let next = act(s, 0, { type: 'endTurn' }).state;
    while (next.phase === 'discard')
      next = act(next, 0, { type: 'discard', card: playerAt(next, 0).hand[0] ?? -1 }).state;
    expect(load(next)[0]).toBe(2);
  });
  it('fill the character first, then the gear, and stop at 4 on each', () => {
    const s = armed([{ hand: ['reloading'], gear: ['crate'], tokens: 3 }, {}]);
    const next = play(s, 0, 'reloading').state;
    expect([load(next)[0], on(next, 0, 'crate')]).toEqual([MAX_LOAD, 2]);
  });
  it('run out', () => {
    const s = armed([{ hand: ['reloading'] }, { gear: ['crate', 'whip'], loads: [16, 15] }]);
    expect(tokensLeft(s)).toBe(TOKENS - 31);
    expect(load(play(s, 0, 'reloading').state)[0]).toBe(1);
  });
  it('stay behind when a card leaves the table', () => {
    const s = armed([{ hand: ['steal_near'] }, { gear: ['whip'], loads: [3] }]);
    const next = play(s, 0, 'steal_near', 1, find(s, 1, 'whip', 'gear')).state;
    expect([hand(next, 0), next.loads]).toEqual([['whip'], {}]);
  });
  it('are paid from the character and any loaded gear, but not from a bomb', () => {
    const s = armed([{ gear: ['crate', 'bomb'], loads: [1, 3], tokens: 1, hand: ['caravan'] }, {}]);
    expect(tokensOf(s, playerAt(s, 0))).toBe(2);
    const next = boosted(s, 'caravan', { boost: 1 });
    expect(hand(next.state, 0)).toHaveLength(3);
    expect(gear(next.state, 0)).toEqual(['bomb']);
    expect(types(next)).toContain('spent');
  });
});

describe('brown cards with tokens', () => {
  it('heal more for 3 tokens each', () => {
    const s = armed([{ hp: 1, hand: ['little_nip'], tokens: 4 }, {}]);
    expect(hp(play(s, 0, 'little_nip').state)[0]).toBe(2);
    const more = boosted(s, 'little_nip', { boost: 1 }).state;
    expect([hp(more)[0], load(more)[0]]).toEqual([3, 1]);
    expect(code(() => boosted(s, 'little_nip', { boost: 2 }))).toBe('cannot_play');
  });
  it('reach more players for 1 token each', () => {
    const s = armed([{ hand: ['arrow'], tokens: 2 }, { hand: ['shot'] }, {}, {}]);
    const one = boosted(s, 'arrow', { target: 1, also: [2, 3] }).state;
    expect(load(one)[0]).toBe(0);
    const two = answer(one, 1, 'shot').state;
    expect(hp(pass(pass(two, 2).state, 3).state)).toEqual([4, 4, 3, 3]);
  });
  it('need different players who can be chosen', () => {
    const s = armed([{ hand: ['quick_shot'], tokens: 4 }, {}, {}, {}, {}]);
    const go = (also: number[]) => () => boosted(s, 'quick_shot', { target: 1, also });
    expect(code(go([1]))).toBe('bad_target');
    expect(code(go([2]))).toBe('bad_target');
    expect(code(go([4]))).toBe('allowed');
  });
  it('take Duck! back for 2 tokens', () => {
    const s = armed([{ hand: ['shot'] }, { hand: ['duck'], tokens: 2 }]);
    const shot = play(s, 0, 'shot', 1).state;
    expect(viewFor(shot, 1).keeps).toEqual([find(shot, 1, 'duck')]);
    const kept = act(shot, 1, {
      type: 'answer',
      pending: pid(shot),
      card: find(shot, 1, 'duck'),
      boost: 1,
    }).state;
    expect([hp(kept)[1], hand(kept, 1), load(kept)[1]]).toEqual([4, ['duck'], 0]);
    expect(hand(answer(shot, 1, 'duck').state, 1)).toEqual([]);
  });
  it('bring Flintlock back only when it was stopped', () => {
    const s = armed([{ hand: ['flintlock'], tokens: 2 }, { hand: ['dodge'] }]);
    const shot = boosted(s, 'flintlock', { target: 1, boost: 1 }).state;
    const stopped = answer(shot, 1, 'dodge').state;
    expect([hand(stopped, 0), load(stopped)[0]]).toEqual([['flintlock'], 0]);
    const hit = pass(shot, 1).state;
    expect([hand(hit, 0), load(hit)[0], hp(hit)[1]]).toEqual([[], 2, 3]);
  });
  it('take a token from everybody with Rust', () => {
    const s = armed([{ hand: ['rust'] }, { tokens: 1 }, { gear: ['whip'], loads: [2] }, {}]);
    const next = play(s, 0, 'rust').state;
    expect([load(next), on(next, 2, 'whip')]).toEqual([[2, 0, 0, 0], 1]);
  });
  it('discard a card in play with Scout, never from a hand', () => {
    const s = armed([
      { hand: ['scout'], tokens: 2 },
      { gear: ['barrel'], hand: ['shot'] },
    ]);
    const pick = find(s, 1, 'barrel', 'gear');
    expect(code(() => play(s, 0, 'scout', 1, 'hand'))).toBe('bad_target');
    const next = boosted(s, 'scout', { target: 1, pick, boost: 1 }).state;
    expect([gear(next, 1), hand(next, 0)]).toEqual([[], ['draw_two']]);
  });
});

describe('loaded gear', () => {
  it('works as often as it can pay, then it is gone', () => {
    const s = armed([{ gear: ['ace_up_sleeve'], loads: [4] }, {}]);
    const once = use(s, 'ace_up_sleeve').state;
    expect([hand(once, 0).length, on(once, 0, 'ace_up_sleeve')]).toEqual([1, 2]);
    const twice = use(once, 'ace_up_sleeve').state;
    expect([hand(twice, 0).length, gear(twice, 0)]).toEqual([2, []]);
    expect(twice.discard).toHaveLength(1);
  });
  it('allows another BANG! with Bandolier', () => {
    const s = armed([
      { character: 'draw_on_damage', hand: ['shot', 'shot'], gear: ['bandolier'], loads: [3] },
      {},
    ]);
    const shot = pass(play(s, 0, 'shot', 1).state, 1).state;
    expect(code(() => play(shot, 0, 'shot', 1))).toBe('cannot_play');
    expect(code(() => play(use(shot, 'bandolier').state, 0, 'shot', 1))).toBe('allowed');
  });
  it('brings everybody close for one card with Bell Tower', () => {
    const s = armed([
      { hand: ['shot', 'shot'], gear: ['bell_tower'], loads: [3] },
      {},
      { gear: ['mustang'] },
      {},
      {},
    ]);
    expect(code(() => play(s, 0, 'shot', 2))).toBe('out_of_range');
    const up = use(s, 'bell_tower').state;
    const shot = pass(play(up, 0, 'shot', 2).state, 2).state;
    expect(code(() => play(shot, 0, 'shot', 2))).toBe('out_of_range');
  });
  it('stops a shot with Crate', () => {
    const s = armed([{ hand: ['shot'] }, { gear: ['crate'], loads: [3] }]);
    const shot = play(s, 0, 'shot', 1).state;
    const card = find(shot, 1, 'crate', 'gear');
    const next = act(shot, 1, { type: 'answer', pending: pid(shot), card }).state;
    expect([hp(next)[1], on(next, 1, 'crate')]).toEqual([4, 1]);
    s.loads[card] = 1;
    expect(viewFor(play(s, 0, 'shot', 1).state, 1).answers).toEqual([]);
  });
  it('takes a hand card with Lock Pick and discards gear with Whip', () => {
    const s = armed([
      { gear: ['lock_pick', 'whip'], loads: [3, 3] },
      { hand: ['shot'], gear: ['barrel'] },
    ]);
    const picked = use(s, 'lock_pick', { target: 1 }).state;
    expect([hand(picked, 0), gear(picked, 0)]).toEqual([['shot'], ['whip']]);
    const next = use(picked, 'whip', { target: 1, pick: find(picked, 1, 'barrel', 'gear') }).state;
    expect([gear(next, 1), gear(next, 0)]).toEqual([[], []]);
  });
  it('checks once more with Tumbleweed', () => {
    const s = armed(
      [{}, { gear: ['jail', 'tumbleweed'], loads: [0, 3] }],
      [
        ['shot', 'S', 5],
        ['shot', 'H', 5],
      ],
    );
    const waits = act(s, 0, { type: 'endTurn' }).state;
    const next = check(waits, 1).state;
    expect([next.turn, on(next, 1, 'tumbleweed')]).toEqual([1, 2]);
  });
});

describe('Bomb', () => {
  const wait = (card: Spec, loads = 3) => {
    const s = armed([{}, { gear: ['bomb'], loads: [loads] }, {}], [card]);
    return check(act(s, 0, { type: 'endTurn' }).state, 1).state;
  };
  it('moves on with red, tokens and all', () => {
    const s = wait(['shot', 'H', 5]);
    expect([gear(s, 1), gear(s, 2), on(s, 2, 'bomb')]).toEqual([[], ['bomb'], 3]);
  });
  it('burns 2 tokens with black, and goes off without any', () => {
    expect(on(wait(['shot', 'S', 5]), 1, 'bomb')).toBe(1);
    const s = wait(['shot', 'S', 5], 1);
    expect([hp(s)[1], gear(s, 1), s.phase]).toEqual([2, [], 'draw']);
  });
});

describe('loaded weapons', () => {
  const duel = (weapon: CardEffect, shot: Spec, other: Seat = {}) =>
    armed([{ hand: [shot], gear: [weapon], loads: [3] }, other]);
  it.each([
    ['buntline', ['shot', 'S', 5], 3],
    ['double_barrel', ['shot', 'D', 5], 3],
  ] as const)('%s cannot be stopped for a token', (weapon, shot, health) => {
    const s = duel(weapon, [...shot], { hand: ['dodge'], gear: ['barrel'] });
    const next = pass(boosted(s, 'shot', { target: 1, boost: 1 }).state, 1).state;
    expect([hp(next)[1], on(next, 0, weapon)]).toEqual([health, 2]);
  });
  it('lets Double Barrel do it only with diamonds', () => {
    const s = duel('double_barrel', ['shot', 'S', 5]);
    expect(boostFor(s, playerAt(s, 0), find(s, 0, 'shot'))).toBeNull();
  });
  it('takes the BANG! back with Thunderer', () => {
    const s = duel('thunderer', 'shot');
    expect(hand(boosted(s, 'shot', { target: 1, boost: 1 }).state, 0)).toEqual(['shot']);
  });
  it('leaves only hand cards against Big Fifty', () => {
    const s = duel('big_fifty', 'shot', { hand: ['dodge'], gear: ['barrel', 'iron_plate'] });
    const next = boosted(s, 'shot', { target: 1, boost: 1 }).state;
    expect(next.pending?.kind).toBe('attack');
    expect(viewFor(next, 1).answers).toEqual([find(next, 1, 'dodge')]);
  });
  it('still works with its last token', () => {
    const s = duel('buntline', 'shot', { hand: ['dodge'] });
    s.loads[find(s, 0, 'buntline', 'gear')] = 1;
    const next = boosted(s, 'shot', { target: 1, boost: 1 }).state;
    expect([gear(next, 0), viewFor(next, 1).answers]).toEqual([[], []]);
  });
});

describe('characters', () => {
  it('pays 2 tokens for a card when others lay down gear', () => {
    const s = armed([
      { hand: ['barrel', 'crate'] },
      { character: 'tokens_for_card', tokens: 3 },
      {},
    ]);
    const asks = play(s, 0, 'barrel').state;
    expect(asks.pending).toMatchObject({ kind: 'toss', target: 1, count: 0 });
    const paid = act(asks, 1, { type: 'toss', pending: pid(asks), cards: [] }).state;
    expect([hand(paid, 1).length, load(paid)[1]]).toEqual([1, 1]);
    expect(play(paid, 0, 'crate').state.pending).toBeNull();
    expect(hand(pass(asks, 1).state, 1)).toEqual([]);
  });
  it('turns a card into 2 tokens', () => {
    const s = armed([{ character: 'card_for_tokens', hand: ['shot'] }, {}]);
    const card = find(s, 0, 'shot');
    const next = act(s, 0, { type: 'ability', ability: 'card_for_tokens', cards: [card] }).state;
    expect(load(next)[0]).toBe(2);
  });
  it('draws when a BANG! is stopped', () => {
    const s = armed([{ character: 'draw_when_dodged', hand: ['shot'] }, { hand: ['dodge'] }]);
    expect(hand(answer(play(s, 0, 'shot', 1).state, 1, 'dodge').state, 0)).toHaveLength(1);
  });
  it('takes a token once a turn', () => {
    const s = armed([{ character: 'take_token' }, { tokens: 2 }]);
    const go = (from: GameState) =>
      act(from, 0, { type: 'ability', ability: 'take_token', cards: [], target: 1 });
    expect(load(go(s).state)).toEqual([1, 1]);
    expect(code(() => go(go(s).state))).toBe('cannot_play');
  });
  it('shoots back with red', () => {
    const seats: Seat[] = [{ hand: ['shot'] }, { character: 'shoot_back' }];
    const back = pass(play(armed(seats, [['shot', 'H', 5]]), 0, 'shot', 1).state, 1).state;
    expect(back.pending).toMatchObject({ kind: 'attack', source: 1, target: 0 });
    const calm = pass(play(armed(seats, [['shot', 'S', 5]]), 0, 'shot', 1).state, 1).state;
    expect(calm.pending).toBeNull();
  });
  it('shoots for 2 tokens', () => {
    const s = armed([{ character: 'pay_shot', tokens: 2 }, {}]);
    const shot = act(s, 0, { type: 'ability', ability: 'pay_shot', cards: [], target: 1 }).state;
    expect([hp(pass(shot, 1).state)[1], load(shot)[0]]).toEqual([3, 0]);
  });
  it('ignores high brown cards meant for them alone', () => {
    const s = armed([
      {
        hand: [
          ['duel', 'S', 12],
          ['mass_shot', 'S', 13],
        ],
      },
      { character: 'ignore_high' },
    ]);
    expect(code(() => play(s, 0, 'duel', 1))).toBe('cannot_play');
    expect(play(s, 0, 'mass_shot').state.pending).toMatchObject({ target: 1 });
  });
  it('moves tokens onto loaded gear, twice a turn', () => {
    const s = armed([{ character: 'four_tokens', tokens: 4, gear: ['whip'], loads: [1] }, {}]);
    const go = (from: GameState) =>
      act(from, 0, { type: 'ability', ability: 'four_tokens', cards: [] }).state;
    const next = go(go(s));
    expect([load(next)[0], on(next, 0, 'whip')]).toEqual([2, 3]);
    expect(code(() => go(next))).toBe('cannot_play');
  });
});
