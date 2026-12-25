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
import type { GoodsEffect } from '../content/goods';
import type { GameAction } from './actions';
import { handLimit, offersFor } from './rules';
import { cardOf, playerAt, type GameState } from './state';
import { viewFor } from './view';

const PILE: GoodsEffect[] = ['shot_glass', 'pickaxe', 'bottle', 'rhum', 'wanted'];
interface Rich {
  nuggets?: number;
  goods?: GoodsEffect[];
}
function shop(
  seats: (Seat & Rich)[],
  market: GoodsEffect[] = PILE,
  deck: Spec[] = [],
  extra: Partial<GameState> = {},
): GameState {
  const s = table(seats, deck, { packs: ['gold-rush'], market: [...market], ...extra });
  seats.forEach(({ nuggets = 0, goods = [] }, seat) => {
    Object.assign(playerAt(s, seat), { nuggets, goods: [...goods] });
  });
  return s;
}
const buy = (
  s: GameState,
  slot: number,
  more: Partial<Extract<GameAction, { type: 'buy' }>> = {},
) => act(s, s.turn, { type: 'buy', slot, ...more });
const gold = (s: GameState) => s.players.map((p) => p.nuggets);
const hand = (s: GameState, seat: number) =>
  playerAt(s, seat).hand.map((id) => cardOf(s, id).effect);
const draw = (s: GameState) => act(s, s.turn, { type: 'draw', from: 'deck' });
const end = (s: GameState) => act(s, s.turn, { type: 'endTurn' });
const start = { phase: 'draw' } as const;

describe('nuggets', () => {
  it('come from health that a player costs somebody else', () => {
    const s = shop([{ hand: ['shot'] }, {}]);
    expect(gold(pass(play(s, 0, 'shot', 1).state, 1).state)).toEqual([1, 0]);
  });
  it('do not exist without the expansion', () => {
    const s = table([{ hand: ['shot'] }, {}]);
    expect(gold(pass(play(s, 0, 'shot', 1).state, 1).state)).toEqual([0, 0]);
  });
  it('do not come from losing your own duel', () => {
    const s = shop([{ hand: ['duel'] }, { hand: ['shot'] }]);
    const back = answer(play(s, 0, 'duel', 1).state, 1, 'shot').state;
    expect(gold(pass(back, 0).state)).toEqual([0, 0]);
  });
  it('are paid for a Beer, even at full health', () => {
    const s = shop([{ hand: ['heal', 'shot'] }, {}]);
    const sold = act(s, 0, { type: 'sell', card: find(s, 0, 'heal') }).state;
    expect([gold(sold)[0], hp(sold)[0]]).toEqual([1, 4]);
    expect(code(() => act(s, 0, { type: 'sell', card: find(s, 0, 'shot') }))).toBe('cannot_play');
  });
  it('run out', () => {
    const s = shop([{ hand: ['shot'], nuggets: 20 }, { nuggets: 10 }]);
    expect(gold(pass(play(s, 0, 'shot', 1).state, 1).state)).toEqual([20, 10]);
  });
});

describe('the counter', () => {
  it('fills an empty place from the pile, and used goods go under it', () => {
    const s = shop([{ hp: 3, nuggets: 1 }, {}]);
    const next = buy(s, 0, { target: 0 }).state;
    expect(next.market).toEqual(['rhum', 'pickaxe', 'bottle', 'wanted', 'shot_glass']);
    expect([hp(next)[0], gold(next)[0]]).toEqual([4, 0]);
  });
  it('sells nothing that is too expensive or already owned', () => {
    const s = shop([{ nuggets: 3, goods: ['pickaxe'] }, {}]);
    expect(offersFor(s, playerAt(s, 0)).map((o) => o.blocked)).toEqual([
      'no_target',
      'no_nuggets',
      null,
    ]);
    expect(code(() => buy(s, 1))).toBe('cannot_play');
  });
  it('shows everybody what is on offer, but only the one in turn can buy', () => {
    const s = shop([{ nuggets: 3 }, { nuggets: 3 }]);
    expect(viewFor(s, 1)).toMatchObject({ market: PILE.slice(0, 3), offers: [] });
    expect(code(() => act(s, 1, { type: 'buy', slot: 2, as: 'shot', target: 0 }))).toBe(
      'not_your_turn',
    );
  });
  it('lets others pay 1 more to discard what somebody bought', () => {
    const s = shop([{ nuggets: 5 }, { goods: ['pickaxe'] }]);
    const next = act(s, 0, { type: 'crack', seat: 1, goods: 'pickaxe' }).state;
    expect([gold(next)[0], playerAt(next, 1).goods, next.market.at(-1)]).toEqual([
      0,
      [],
      'pickaxe',
    ]);
  });
  it('gets the goods of a player who is out', () => {
    const s = shop([{ hand: ['shot'] }, { hp: 1, goods: ['boots'], nuggets: 4 }, {}, {}]);
    const next = pass(play(s, 0, 'shot', 1).state, 1).state;
    expect([next.market.at(-1), playerAt(next, 1).nuggets]).toEqual(['boots', 0]);
  });
});

describe('goods used at once', () => {
  it('Bottle shoots besides the one BANG!, heals or takes a card', () => {
    const s = shop([
      { character: 'draw_on_damage', hp: 3, hand: ['shot'], nuggets: 2 },
      { hand: ['duel'] },
      {},
      {},
    ]);
    const shot = buy(s, 2, { as: 'shot', target: 1 }).state;
    expect(hp(pass(shot, 1).state)[1]).toBe(3);
    expect(shot.shotsThisTurn).toBe(0);
    expect(hp(buy(s, 2, { as: 'heal' }).state)[0]).toBe(4);
    expect(hand(buy(s, 2, { as: 'steal_near', target: 1, pick: 'hand' }).state, 0)).toContain(
      'duel',
    );
    expect(code(() => buy(s, 2, { as: 'shot', target: 2 }))).toBe('bad_target');
  });
  it('Pardner opens a General Store, challenges or discards', () => {
    const s = shop([{ nuggets: 2 }, { gear: ['mustang'] }], ['pardner']);
    expect(buy(s, 0, { as: 'shared_draft' }).state.pending?.kind).toBe('draft');
    const duel = buy(s, 0, { as: 'duel', target: 1 }).state;
    expect(hp(pass(duel, 1).state)).toEqual([4, 3]);
    const pick = find(s, 1, 'mustang', 'gear');
    expect(playerAt(buy(s, 0, { as: 'force_discard', target: 1, pick }).state, 1).gear).toEqual([]);
  });
  it('Rhum heals 1 for each suit', () => {
    const s = shop(
      [{ hp: 1, nuggets: 3 }, {}],
      ['rhum'],
      [
        ['shot', 'H', 2],
        ['shot', 'H', 3],
        ['shot', 'S', 4],
        ['shot', 'C', 5],
      ],
    );
    expect(hp(buy(s, 0).state)[0]).toBe(4);
  });
  it('Union Pacific draws 4 and Gold Rush starts over', () => {
    const s = shop([{ hp: 2, nuggets: 9 }, {}], ['union_pacific', 'gold_rush']);
    const next = buy(s, 0).state;
    expect(hand(next, 0)).toHaveLength(4);
    const again = buy(next, next.market.indexOf('gold_rush')).state;
    expect([again.turn, again.phase, hp(again)[0]]).toEqual([0, 'draw', 4]);
  });
});

describe('goods that stay', () => {
  it('Calumet keeps diamonds away', () => {
    const s = shop([{ hand: [['shot', 'D', 5]] }, { goods: ['calumet'] }]);
    expect(code(() => play(s, 0, 'shot', 1))).not.toBe('allowed');
  });
  it('Gun Belt keeps 8 cards and Pickaxe draws 1 more', () => {
    const s = shop([{ hp: 1, goods: ['gun_belt', 'pickaxe'] }, {}], PILE, [], start);
    expect(handLimit(s, playerAt(s, 0))).toBe(8);
    expect(hand(draw(s).state, 0)).toHaveLength(3);
  });
  it('Horseshoe checks with 1 more card', () => {
    const s = shop([{ hand: ['shot'] }, { gear: ['barrel'], goods: ['horseshoe'] }], PILE, [
      ['shot', 'S', 5],
      ['shot', 'H', 5],
    ]);
    expect(hp(check(play(s, 0, 'shot', 1).state, 1).state)[1]).toBe(4);
  });
  it('Wanted pays whoever takes them out', () => {
    const s = shop(
      [{ hand: ['shot'], nuggets: 2 }, { hp: 1, role: 'renegade' }, {}, {}],
      ['wanted'],
    );
    const hunted = buy(s, 0, { target: 1 }).state;
    const next = pass(play(hunted, 0, 'shot', 1).state, 1).state;
    expect([gold(next)[0], hand(next, 0).length]).toEqual([2, 2]);
  });
  it('Gold Pan sells 2 cards a turn', () => {
    const pan: GameAction = { type: 'ability', ability: 'gold_pan', cards: [] };
    let s = shop([{ nuggets: 3, goods: ['gold_pan'] }, {}]);
    s = act(act(s, 0, pan).state, 0, pan).state;
    expect([hand(s, 0).length, gold(s)[0]]).toEqual([2, 1]);
    expect(code(() => act(s, 0, pan))).toBe('cannot_play');
  });
  it('Boots and Lucky Charm pay for each health lost', () => {
    const s = shop([{ hand: ['shot'] }, { goods: ['boots', 'lucky_charm'] }]);
    const next = pass(play(s, 0, 'shot', 1).state, 1).state;
    expect([hand(next, 1).length, gold(next)[1]]).toEqual([1, 1]);
  });
  it('Rucksack buys health at any time, even the last one', () => {
    const s = shop([{ hand: ['shot'] }, { hp: 1, nuggets: 2, goods: ['rucksack'] }]);
    const shot = play(s, 0, 'shot', 1).state;
    const saved = act(shot, 1, { type: 'patch' }).state;
    expect(hp(pass(saved, 1).state)[1]).toBe(1);
    expect(code(() => act(saved, 1, { type: 'patch' }))).toBe('cannot_play');
  });
});

describe('the characters', () => {
  const ability = (s: GameState, name: 'buy_shot' | 'buy_top' | 'buy_card', target?: number) =>
    act(s, 0, {
      type: 'ability',
      ability: name,
      cards: [],
      ...(target !== undefined && { target }),
    });
  it('red_again gets another turn on red, once', () => {
    const s = shop([{ character: 'red_again' }, {}], PILE, [['shot', 'D', 5]]);
    const next = check(end(s).state, 0).state;
    expect([next.turn, next.phase]).toEqual([0, 'draw']);
    expect(end(draw(next).state).state.turn).toBe(1);
  });
  it('card_for_nugget trades a card after drawing', () => {
    const s = shop([{ character: 'card_for_nugget', hand: ['jail'] }, {}], PILE, [], start);
    const asked = draw(s).state;
    expect(asked.pending).toMatchObject({ kind: 'toss', why: 'card_for_nugget' });
    const next = act(asked, 0, {
      type: 'toss',
      pending: pid(asked),
      cards: [find(asked, 0, 'jail')],
    }).state;
    expect([gold(next)[0], hand(next, 0).length, next.pending]).toEqual([1, 2, null]);
  });
  it('buy_shot shoots for 2 nuggets, as often as they last', () => {
    let s = shop([{ character: 'buy_shot', nuggets: 4 }, {}]);
    s = pass(ability(s, 'buy_shot', 1).state, 1).state;
    s = pass(ability(s, 'buy_shot', 1).state, 1).state;
    expect([hp(s)[1], gold(s)[0]]).toEqual([2, 2]);
  });
  it('buy_top finds goods to use for free', () => {
    const s = shop([{ character: 'buy_top', nuggets: 2, hp: 1 }, {}]);
    const found = ability(s, 'buy_top').state;
    expect([found.bargain, gold(found)[0], found.market.length]).toEqual(['rhum', 0, 4]);
    expect(types(buy(found, 3))).toContain('fate');
    // Left alone, it goes under the pile.
    expect(end(found).state).toMatchObject({ bargain: null });
    expect(end(found).state.market.at(-1)).toBe('rhum');
  });
  it('draw_on_beer drinks along', () => {
    const s = shop([{ hp: 2, hand: ['heal'] }, { character: 'draw_on_beer' }, {}]);
    expect(hand(play(s, 0, 'heal').state, 1)).toHaveLength(1);
  });
  it('cheaper_goods saves 1 nugget once a turn', () => {
    const s = shop([{ character: 'cheaper_goods', nuggets: 3 }, {}]);
    const next = buy(s, 1).state;
    expect([gold(next)[0], offersFor(next, playerAt(next, 0))[2]?.price]).toEqual([0, 2]);
  });
  it('buy_card draws twice a turn', () => {
    const s = shop([{ character: 'buy_card', nuggets: 3 }, {}]);
    const next = ability(ability(s, 'buy_card').state, 'buy_card').state;
    expect(code(() => ability(next, 'buy_card'))).toBe('cannot_play');
  });
  it('nugget_on_damage is paid for being hit', () => {
    const s = shop([{ hand: ['shot'] }, { character: 'nugget_on_damage' }]);
    expect(gold(pass(play(s, 0, 'shot', 1).state, 1).state)).toEqual([1, 1]);
  });
});
