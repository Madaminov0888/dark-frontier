import {
  actingSeat,
  applyAction,
  createGame,
  modeIds,
  RuleError,
  viewFor,
  type CardEffect,
  type GameAction,
  type GameState,
  type ModeId,
} from '@dark-frontier/game-domain';
import { describe, expect, it } from 'vitest';
import { modeTexts, rulesFor } from '../index';

const first = () => 0;

/**
 * A real deal with empty hands, plain abilities and the first turn at seat 0, so a test only sees
 * the mode's own rules. `hands` puts cards back by name.
 */
function deal(
  mode: ModeId,
  count: number,
  hands: Partial<Record<number, CardEffect[]>> = {},
  change: (s: GameState) => void = () => undefined,
): GameState {
  const { state: s } = createGame(rulesFor([], mode), count, Math.random);
  for (const p of s.players) {
    s.deck.unshift(...p.hand);
    p.hand = [];
    // Silent unless somebody steps into jail or turns over a card.
    p.character = 'double_fate';
    p.hp = p.maxHp = 4;
  }
  // A quiet top of the deck: no dodge, no healing.
  s.deck.sort((a, b) => Number(isAnswer(s, a)) - Number(isAnswer(s, b))).reverse();
  for (const [seat, effects] of Object.entries(hands))
    for (const effect of effects ?? []) {
      const id = s.deck.find((c) => s.cards[c]?.effect === effect);
      if (id === undefined) throw new Error(`No ${effect} left`);
      s.deck = s.deck.filter((c) => c !== id);
      s.players[Number(seat)]?.hand.push(id);
    }
  s.turn = s.first = 0;
  s.phase = 'play';
  change(s);
  return s;
}
const isAnswer = (s: GameState, id: number) =>
  ['dodge', 'heal'].includes(s.cards[id]?.effect ?? '');

const act = (s: GameState, seat: number, action: GameAction) => applyAction(s, seat, action, first);
const play = (s: GameState, seat: number, effect: CardEffect, target?: number) => {
  const card = s.players[seat]?.hand.find((id) => s.cards[id]?.effect === effect) ?? -1;
  return act(s, seat, { type: 'play', card, ...(target !== undefined && { target }) }).state;
};
const pass = (s: GameState) =>
  act(s, actingSeat(s) ?? -1, { type: 'pass', pending: s.pending?.id ?? -1 }).state;
const end = (s: GameState) => act(s, s.turn, { type: 'endTurn' }).state;
const draw = (s: GameState) => act(s, s.turn, { type: 'draw', from: 'deck' }).state;
const held = (s: GameState) => s.players.map((p) => p.hand.length);
const roles = (s: GameState) => s.players.map((p) => p.role);
const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof RuleError) return error.code;
    throw error;
  }
  return 'allowed';
};
const fall = (s: GameState, ...seats: number[]) => {
  for (const p of s.players) if (seats.includes(p.seat)) Object.assign(p, { alive: false, hp: 0 });
};

it('has words for every mode', () => {
  for (const id of modeIds) expect(modeTexts[id].rules.length).toBeGreaterThan(0);
});

describe('Blood Feud', () => {
  it('seats the gangs in turn and hides nothing', () => {
    const s = deal('blood_feud', 6);
    expect(roles(s)).toEqual(['red', 'blue', 'red', 'blue', 'red', 'blue']);
    expect(viewFor(s, 0).players.map((p) => p.role)).toEqual(roles(s));
  });

  it('makes up for a missing player with health and cards', () => {
    const { state } = createGame(rulesFor([], 'blood_feud'), 5, Math.random);
    const health = Object.fromEntries(
      rulesFor([], 'blood_feud').characters.map((c) => [c.effect, c.health]),
    );
    for (const p of state.players)
      expect(p.maxHp - (health[p.character] ?? 0)).toBe(p.role === 'blue' ? 1 : 0);
    let s = deal('blood_feud', 5);
    s = draw(end(s));
    expect(s.players[1]?.role).toBe('blue');
    expect(held(s)[1]).toBe(3);
  });

  it('gives 2 cards to each friend of the fallen, and none to the shooter', () => {
    const s = deal('blood_feud', 6, { 0: ['shot'] }, (t) => {
      Object.assign(t.players[1] ?? {}, { hp: 1 });
    });
    const after = pass(play(s, 0, 'shot', 1));
    expect(after.players[1]?.alive).toBe(false);
    expect(held(after)).toEqual([0, 0, 0, 2, 0, 2]);
  });

  it('ends when one gang is gone, and its winners include the fallen', () => {
    const s = deal('blood_feud', 4, { 0: ['shot'] }, (t) => {
      fall(t, 2, 3);
      Object.assign(t.players[1] ?? {}, { hp: 1 });
    });
    expect(pass(play(s, 0, 'shot', 1)).result).toEqual({ side: 'red', winners: [0, 2] });
  });
});

describe('Last One Standing', () => {
  const night = (hands = {}, change: (s: GameState) => void = () => undefined) =>
    deal('last_standing', 4, hands, (s) => {
      s.round = 6;
      change(s);
    });

  it('costs health after dark, unless the player hurt somebody', () => {
    expect(end(night()).players[1]?.hp).toBe(3);
    const s = night({}, (t) => {
      Object.assign(t.players[1] ?? {}, { drewBlood: true });
    });
    expect(end(s).players[1]).toMatchObject({ hp: 4, drewBlood: false });
  });

  it('costs nothing by day, and night falls after round 5', () => {
    const s = deal('last_standing', 4, {}, (t) => {
      t.round = 5;
      t.turn = 2;
    });
    const third = end(s);
    expect([third.round, third.players[3]?.hp]).toEqual([5, 4]);
    third.phase = 'play';
    const fourth = end(third);
    expect([fourth.round, fourth.players[0]?.hp]).toEqual([6, 3]);
  });

  it('counts a hit, not a miss', () => {
    const s = deal('last_standing', 4, { 0: ['shot'], 1: ['dodge'] });
    expect(pass(play(s, 0, 'shot', 1)).players[0]?.drewBlood).toBe(true);
    const shot = play(s, 0, 'shot', 1);
    const card = shot.players[1]?.hand[0] ?? -1;
    const missed = act(shot, 1, { type: 'answer', pending: shot.pending?.id ?? -1, card }).state;
    expect(missed.players[0]?.drewBlood).toBe(false);
  });

  it('lets a last beer survive the night, and the turn goes on', () => {
    const s = night({ 1: ['heal'] }, (t) => {
      Object.assign(t.players[1] ?? {}, { hp: 1 });
    });
    const dying = end(s);
    expect(dying.pending).toMatchObject({ kind: 'dying', target: 1 });
    const card = dying.players[1]?.hand[0] ?? -1;
    const alive = act(dying, 1, { type: 'answer', pending: dying.pending?.id ?? -1, card }).state;
    expect([alive.turn, alive.phase, alive.pending]).toEqual([1, 'draw', null]);
    expect(pass(dying).turn).toBe(2);
  });

  it('pays 3 cards for taking somebody out, and one player wins alone', () => {
    const weak = (t: GameState) => {
      Object.assign(t.players[1] ?? {}, { hp: 1 });
    };
    const s = pass(play(deal('last_standing', 4, { 0: ['shot'] }, weak), 0, 'shot', 1));
    expect(held(s)[0]).toBe(3);
    const last = deal('last_standing', 4, { 0: ['shot'] }, (t) => {
      weak(t);
      fall(t, 2, 3);
    });
    expect(pass(play(last, 0, 'shot', 1)).result).toEqual({ side: 'loner', winners: [0] });
  });
});

describe('Most Wanted', () => {
  const at0 = (s: GameState) => {
    for (const p of s.players) p.role = p.seat ? 'posse' : 'legend';
  };

  it('deals one Legend, who goes first with extra health', () => {
    const { state } = createGame(rulesFor([], 'most_wanted'), 7, Math.random);
    const legend = state.players.find((p) => p.role === 'legend');
    expect(roles(state).filter((r) => r === 'posse')).toHaveLength(6);
    expect(state.first).toBe(legend?.seat);
    expect(legend?.maxHp).toBeGreaterThanOrEqual(11);
  });

  it('never deals or leaves the Legend more than 8 cards', () => {
    const { state } = createGame(rulesFor([], 'most_wanted'), 7, Math.random);
    const legend = state.players.find((p) => p.role === 'legend');
    expect(legend?.hand).toHaveLength(8);
    expect(viewFor(state, legend?.seat ?? 0).handLimit).toBe(8);
  });

  it('lets the Legend shoot again and again, but nobody else', () => {
    const s = deal('most_wanted', 4, { 0: ['shot', 'shot'], 1: ['shot', 'shot'] }, at0);
    const once = pass(play(s, 0, 'shot', 1));
    expect(code(() => play(once, 0, 'shot', 1))).toBe('allowed');
    s.turn = 1;
    const other = pass(play(s, 1, 'shot', 2));
    expect(code(() => play(other, 1, 'shot', 2))).toBe('cannot_play');
  });

  it('draws the Legend more cards in a bigger table, and keeps them out of jail', () => {
    for (const [count, cards] of [
      [4, 3],
      [7, 5],
    ] as const) {
      const s = deal('most_wanted', count, { 1: ['jail'] }, at0);
      s.phase = 'draw';
      expect(viewFor(s, 0).draws).toBe(cards);
      expect(held(draw(s))[0]).toBe(cards);
      s.phase = 'play';
      s.turn = 1;
      expect(code(() => play(s, 1, 'jail', 0))).toBe('out_of_range');
    }
  });

  it('is won by the whole posse, or by the Legend alone', () => {
    const s = deal('most_wanted', 4, { 1: ['shot'] }, (t) => {
      at0(t);
      fall(t, 2);
      Object.assign(t.players[0] ?? {}, { hp: 1 });
      t.turn = 1;
    });
    expect(pass(play(s, 1, 'shot', 0)).result).toEqual({ side: 'posse', winners: [1, 2, 3] });
    const alone = deal('most_wanted', 4, { 0: ['shot'] }, (t) => {
      at0(t);
      fall(t, 2, 3);
      Object.assign(t.players[1] ?? {}, { hp: 1 });
    });
    expect(pass(play(alone, 0, 'shot', 1)).result).toEqual({ side: 'legend', winners: [0] });
  });
});

describe('Restless Dead', () => {
  const ghosts = (hands = {}) =>
    deal('restless_dead', 5, hands, (s) => {
      s.players.forEach((p, i) => {
        p.role = (['sheriff', 'outlaw', 'renegade', 'outlaw', 'deputy'] as const)[i] ?? 'outlaw';
      });
      fall(s, 1, 2);
    });
  const haunt = (s: GameState, ghost: number, seat: number, gift: boolean) =>
    act(s, ghost, { type: 'haunt', pending: s.pending?.id ?? -1, seat, gift }).state;

  it('asks each ghost between two turns, in seat order', () => {
    let s = end(ghosts({ 3: ['shot', 'duel'] }));
    expect(s.pending).toMatchObject({ kind: 'haunt', target: 1 });
    s = haunt(s, 1, 3, false);
    expect(held(s)[3]).toBe(1);
    expect(s.pending).toMatchObject({ kind: 'haunt', target: 2 });
    // One visit is enough until that player has had a turn.
    expect(code(() => haunt(s, 2, 3, true))).toBe('bad_target');
    s = haunt(s, 2, 4, true);
    expect(held(s)[4]).toBe(1);
    expect([s.turn, s.pending]).toEqual([3, null]);
    expect(s.players[3]?.haunted).toBe(false);
  });

  it('only takes from a hand with cards, and may be skipped', () => {
    const s = end(ghosts());
    expect(viewFor(s, 1).haunt).toEqual({ gift: [0, 3, 4], loss: [] });
    expect(viewFor(s, 0).haunt).toBeNull();
    expect(code(() => haunt(s, 1, 3, false))).toBe('bad_target');
    expect(pass(pass(s)).turn).toBe(3);
  });

  it('gives a ghost nothing else to do', () => {
    const s = end(ghosts());
    expect(code(() => act(s, 1, { type: 'draw', from: 'deck' }))).toBe('not_your_turn');
    expect(code(() => haunt(s, 2, 3, true))).toBe('out_of_date');
    expect(code(() => act(s, 0, { type: 'draw', from: 'deck' }))).toBe('waiting');
  });

  it('keeps ghosts out of the classic game', () => {
    const s = deal('classic', 5, {}, (t) => {
      fall(t, 1);
    });
    expect([end(s).turn, end(s).pending]).toEqual([2, null]);
  });
});

describe('Lantern Regulars', () => {
  it('draws Mercy Holt a card when her shot is stopped, by a card or a barrel', () => {
    const s = deal('last_standing', 4, { 0: ['shot'], 1: ['dodge'] }, (t) => {
      Object.assign(t.players[0] ?? {}, { character: 'draw_when_stopped' });
    });
    const shot = play(s, 0, 'shot', 1);
    expect(held(pass(shot))[0]).toBe(0);
    const card = shot.players[1]?.hand[0] ?? -1;
    const stopped = act(shot, 1, { type: 'answer', pending: shot.pending?.id ?? -1, card }).state;
    expect(held(stopped)[0]).toBe(1);
  });

  it('draws Mother Vane one more card for each player out, up to two', () => {
    for (const [out, cards] of [
      [[], 2],
      [[1], 3],
      [[1, 2, 3], 4],
    ] as const) {
      const s = deal('last_standing', 5, {}, (t) => {
        Object.assign(t.players[0] ?? {}, { character: 'draw_for_fallen' });
        fall(t, ...out);
        t.phase = 'draw';
      });
      expect(held(draw(s))[0]).toBe(cards);
    }
  });
});
