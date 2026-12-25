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
  type Spec,
} from '../../test/table';
import type { PowerId } from './actions';
import type { GameState } from './state';
import { timeoutAction, viewFor } from './view';

const valley = (seats: Seat[], deck: Spec[] = [], extra: Partial<GameState> = {}) =>
  table(seats, deck, { packs: ['valley-of-shadows'], ...extra });
const hands = (s: GameState) => s.players.map((p) => p.hand.length);
const gear = (s: GameState) => s.players.map((p) => p.gear.length);
const toss = (s: GameState, seat: number, count = 1) =>
  act(s, seat, {
    type: 'toss',
    pending: pid(s),
    cards: s.players[seat]?.hand.slice(0, count) ?? [],
  });
const ability = (s: GameState, what: PowerId, cards: number[], target?: number) =>
  act(s, s.turn, {
    type: 'ability',
    ability: what,
    cards,
    ...(target !== undefined && { target }),
  });
const save = (s: GameState, seat: number, from: 'deck' | 'hand' = 'deck') =>
  act(s, seat, { type: 'save', pending: pid(s), card: find(s, seat, 'saved'), from });
const aim = (s: GameState, target = 1) =>
  act(s, 0, { type: 'play', card: find(s, 0, 'aim'), cost: find(s, 0, 'shot'), target });

describe('cards that shoot', () => {
  it('Aim costs 2 health, needs a BANG! and is the shot of the turn', () => {
    const quiet = { character: 'draw_on_damage' } as const;
    const s = valley([{ ...quiet, hand: ['aim', 'shot', 'shot'] }, {}, {}, {}]);
    const { state } = pass(aim(s).state, 1);
    expect(hp(state)[1]).toBe(2);
    expect(code(() => play(state, 0, 'shot', 1))).toBe('cannot_play');
    const bare = valley([{ hand: ['aim', 'dodge'] }, {}, {}, {}]);
    expect(viewFor(bare, 0).moves[0]?.blocked).toBe('no_cost');
  });

  it('Aim can be outlived with Beer, one for each health missing', () => {
    const s = valley([{ hand: ['aim', 'shot'] }, { hp: 1, hand: ['heal', 'heal'] }, {}, {}]);
    const hit = pass(aim(s).state, 1).state;
    expect(hit.pending?.kind).toBe('dying');
    const one = answer(hit, 1, 'heal').state;
    expect(one.pending?.kind).toBe('dying');
    const { state } = answer(one, 1, 'heal');
    expect([state.pending, hp(state)[1]]).toEqual([null, 1]);
    const out = pass(hit, 1);
    expect(out.events).toContainEqual(expect.objectContaining({ type: 'out', killer: 0 }));
  });

  it('Fanning shoots a neighbour of the first target too', () => {
    const s = valley([{ hand: ['fanning'] }, {}, {}, {}, {}]);
    const asked = play(s, 0, 'fanning', 1).state;
    // Seat 1 sits between 0 and 2, so there is nothing to choose.
    expect(asked.pending).toMatchObject({ kind: 'attack', target: 1 });
    const second = pass(asked, 1).state;
    expect(second.pending).toMatchObject({ kind: 'attack', target: 2 });
    expect(hp(pass(second, 2).state)).toEqual([4, 3, 3, 4, 4]);

    const far = valley([{ hand: ['fanning'], gear: ['weapon_2'] }, {}, {}, {}, {}]);
    const choice = play(far, 0, 'fanning', 2).state;
    expect(choice.pending).toMatchObject({ kind: 'choose', seats: [1, 3] });
    const first = act(choice, 0, { type: 'choose', pending: pid(choice), seat: 3 }).state;
    expect(pass(first, 2).state.pending).toMatchObject({ target: 3 });
  });

  it('Tomahawk reaches 2', () => {
    const s = valley([{ hand: ['tomahawk'] }, {}, {}, {}, {}, {}]);
    expect(viewFor(s, 0).moves[0]?.targets).toEqual([1, 2, 4, 5]);
  });

  it('LeMat shoots with any card, once a turn', () => {
    const quiet = { character: 'draw_on_damage' } as const;
    const s = valley([{ ...quiet, gear: ['lemat'], hand: ['duel', 'heal'] }, {}, {}, {}]);
    const { state } = pass(ability(s, 'lemat', [find(s, 0, 'duel')], 1).state, 1);
    expect(hp(state)[1]).toBe(3);
    expect(code(() => ability(state, 'lemat', [find(state, 0, 'heal')], 1))).toBe('cannot_play');
  });

  it('Shotgun also costs a hand card', () => {
    const s = valley([{ gear: ['shotgun'], hand: ['shot'] }, { hand: ['duel', 'heal'] }, {}, {}]);
    const hit = pass(play(s, 0, 'shot', 1).state, 1).state;
    expect(hit.pending).toMatchObject({ kind: 'toss', target: 1, count: 1 });
    expect(hands(toss(hit, 1).state)[1]).toBe(1);
  });
});

describe('cards that answer', () => {
  it('Backfire stops the shot and shoots back', () => {
    const s = valley([{ hand: ['shot'] }, { hand: ['backfire'] }, {}, {}]);
    const back = answer(play(s, 0, 'shot', 1).state, 1, 'backfire').state;
    expect(back.pending).toMatchObject({ kind: 'attack', source: 1, target: 0 });
    expect(hp(pass(back, 0).state)).toEqual([3, 4, 4, 4]);
  });

  it('Backfire ends the turn of a shooter it puts out', () => {
    const s = valley([{ hp: 1, role: 'outlaw', hand: ['shot'] }, { hand: ['backfire'] }, {}, {}]);
    s.players.forEach((p) => (p.role = p.seat === 2 ? 'sheriff' : p.role));
    const back = answer(play(s, 0, 'shot', 1).state, 1, 'backfire').state;
    expect(pass(back, 0).state).toMatchObject({ turn: 1, phase: 'draw', pending: null });
  });

  it('Escape works on brown cards but not on BANG!', () => {
    const cards: Spec[] = ['shot', 'duel', 'mass_shot', 'steal_near', 'bandidos'];
    const s = valley([{ hand: cards }, { hand: ['escape', 'heal'] }, {}, {}]);
    expect(code(() => answer(play(s, 0, 'shot', 1).state, 1, 'escape'))).toBe('cannot_answer');
    const duel = answer(play(s, 0, 'duel', 1).state, 1, 'escape').state;
    expect([duel.pending, hp(duel)]).toEqual([null, [4, 4, 4, 4]]);
    const all = answer(play(s, 0, 'mass_shot').state, 1, 'escape').state;
    expect(all.pending).toMatchObject({ target: 2 });
    const kept = answer(play(s, 0, 'steal_near', 1, 'hand').state, 1, 'escape').state;
    expect([kept.pending, hands(kept)[1]]).toEqual([null, 1]);
    const free = answer(play(s, 0, 'bandidos').state, 1, 'escape').state;
    expect([hp(free)[1], hands(free)[1]]).toEqual([4, 1]);
  });

  it('asks everybody with cards about Panic!, whatever they hold', () => {
    const s = valley([{ hand: ['steal_near'] }, { hand: ['shot'] }, {}, {}]);
    const asked = play(s, 0, 'steal_near', 1, 'hand').state;
    expect(asked.pending).toMatchObject({ kind: 'attack', attack: 'trick', target: 1 });
    expect(viewFor(asked, 0).pending).toMatchObject({ by: 'steal_near' });
    expect(timeoutAction(asked, () => 0)?.action.type).toBe('pass');
    expect(hands(pass(asked, 1).state)).toEqual([1, 0, 0, 0]);
  });

  it('Saved! keeps somebody else from losing health and draws', () => {
    const s = valley([{ hand: ['shot'] }, { hp: 1, hand: ['duel', 'duel'] }, { hand: ['saved'] }]);
    const shot = play(s, 0, 'shot', 1).state;
    expect(viewFor(shot, 2).saves).toHaveLength(1);
    expect(viewFor(shot, 0).saves).toHaveLength(0);
    const { state } = save(shot, 2);
    expect([state.pending, hp(state)[1], hands(state)]).toEqual([null, 1, [0, 2, 2]]);
    expect(hands(save(shot, 2, 'hand').state)).toEqual([0, 0, 2]);
  });

  it('Saved! helps against the last health of a duel and of dynamite', () => {
    const s = valley([{ hand: ['duel'] }, { hp: 1, hand: ['saved'] }, {}, {}]);
    const { state } = save(play(s, 0, 'duel', 1).state, 1);
    expect([state.pending, hp(state)[1]]).toEqual([null, 1]);
    const dying = valley([{ hp: 0 }, { hand: ['saved'] }, {}, {}], [], {
      phase: 'draw',
      pending: { kind: 'dying', id: 1, target: 0, lost: 3, next: 'jail', source: null },
      nextPendingId: 2,
    });
    expect(hp(save(dying, 1).state)[0]).toBe(1);
  });
});

describe('cards for everybody', () => {
  it('Bandidos takes 2 cards or 1 health', () => {
    const s = valley([
      { hand: ['bandidos'] },
      { hand: ['duel', 'duel', 'duel'] },
      { hand: ['duel', 'duel'] },
      {},
    ]);
    const one = play(s, 0, 'bandidos').state;
    expect(one.pending).toMatchObject({ kind: 'toss', target: 1, count: 2 });
    expect(code(() => toss(one, 1, 1))).toBe('cannot_answer');
    const two = toss(one, 1, 2).state;
    const { state } = pass(two, 2);
    expect(hp(state)).toEqual([4, 4, 3, 3]);
    expect([state.pending, hands(state)]).toEqual([null, [0, 1, 2, 0]]);
  });

  it('Bandidos can put players out, and the next one is still asked', () => {
    const s = valley([{ hand: ['bandidos'] }, { hp: 1 }, { hand: ['duel'] }, {}]);
    const dying = play(s, 0, 'bandidos').state;
    expect(dying.pending).toMatchObject({ kind: 'dying', target: 1, source: 0 });
    expect(pass(dying, 1).state.pending).toMatchObject({ kind: 'toss', target: 2, count: 1 });
  });

  it('Poker pays 2 of the cards, unless there is an ace', () => {
    const low: Spec[] = [['duel', 'S', 5]];
    const s = valley([{ hand: ['poker'] }, { hand: low }, { hand: low }, { hand: low }]);
    let { state } = play(s, 0, 'poker');
    for (const seat of [1, 2, 3]) state = toss(state, seat).state;
    expect(state.pending).toMatchObject({ kind: 'draft', target: 0 });
    for (let i = 0; i < 2; i++) {
      const w = state.pending;
      if (w?.kind !== 'draft') throw new Error('No choice');
      state = act(state, 0, { type: 'pick', pending: w.id, card: w.cards[0] ?? -1 }).state;
    }
    expect([state.pending, hands(state), state.discard.length]).toEqual([null, [2, 0, 0, 0], 2]);

    const ace = valley([{ hand: ['poker'] }, { hand: [['duel', 'S', 14]] }, {}, {}]);
    const lost = toss(play(ace, 0, 'poker').state, 1).state;
    expect([lost.pending, hands(lost)[0]]).toEqual([null, 0]);
  });

  it('Tornado trades a card for 2, and no card for 2 as well', () => {
    const s = valley([{ hand: ['tornado', 'duel'] }, {}, { hand: ['duel'] }, {}]);
    const own = play(s, 0, 'tornado').state;
    const { state } = toss(toss(own, 0).state, 2);
    expect([state.pending, hands(state)]).toEqual([null, [2, 2, 2, 2]]);
  });

  it('Last Call heals with 2 players left', () => {
    const s = valley([{ hp: 2, hand: ['last_call'] }, {}]);
    expect(hp(play(s, 0, 'last_call').state)[0]).toBe(3);
  });
});

describe('gear for others', () => {
  it('Bounty pays whoever hits with a BANG!', () => {
    const s = valley([{ hand: ['bounty', 'shot'] }, {}, {}, {}]);
    const placed = play(s, 0, 'bounty', 1).state;
    expect(gear(placed)).toEqual([0, 1, 0, 0]);
    expect(hands(pass(play(placed, 0, 'shot', 1).state, 1).state)[0]).toBe(1);
  });

  it('Rattlesnake bites on spades and stays', () => {
    const bite = (suit: 'S' | 'H') => {
      const s = valley([{}, { gear: ['rattlesnake'] }, {}, {}], [['duel', suit, 5]]);
      const asked = act(s, 0, { type: 'endTurn' }).state;
      expect(asked.pending).toMatchObject({ kind: 'check', test: 'rattlesnake' });
      return act(asked, 1, { type: 'check', pending: pid(asked) }).state;
    };
    expect([hp(bite('S'))[1], gear(bite('S'))[1]]).toEqual([3, 1]);
    expect(hp(bite('H'))[1]).toBe(4);
  });

  it('Ghost brings a player back who cannot be hurt, until the card is gone', () => {
    const s = valley([{ hand: ['ghost', 'force_discard', 'mass_shot'] }, { alive: false }, {}, {}]);
    expect(viewFor(s, 0).moves[0]?.targets).toEqual([1]);
    const back = play(s, 0, 'ghost', 1);
    expect(types(back)).toContain('returned');
    expect(back.state.players[1]).toMatchObject({ alive: true, ghost: true, hp: 0 });
    expect(play(back.state, 0, 'mass_shot').state.pending).toMatchObject({ target: 2 });

    const turn = act(back.state, 0, { type: 'endTurn' }).state;
    const own = act(turn, 1, { type: 'draw', from: 'deck' }).state;
    expect(hands(own)[1]).toBe(2);
    const after = act(own, 1, { type: 'endTurn' }).state;
    expect(after.players[1]).toMatchObject({ alive: true, hand: [] });

    const card = find(back.state, 1, 'ghost', 'gear');
    const gone = play(back.state, 0, 'force_discard', 1, card);
    expect(types(gone)).toContain('faded');
    expect(gone.state.players[1]).toMatchObject({ alive: false, gear: [] });
  });
});

describe('characters', () => {
  it('play a club as an extra BANG!', () => {
    const s = valley([{ character: 'clubs_shoot', hand: ['duel', ['heal', 'H', 5]] }, {}, {}, {}]);
    expect(code(() => ability(s, 'clubs_shoot', [find(s, 0, 'heal')], 1))).toBe('not_your_card');
    const { state } = ability(s, 'clubs_shoot', [find(s, 0, 'duel')], 1);
    expect(state).toMatchObject({ shotsThisTurn: 0, pending: { kind: 'attack', target: 1 } });
  });

  it('turn over spades for a shot that nothing stops', () => {
    const shoot = (suit: 'S' | 'H') =>
      play(
        valley(
          [
            { character: 'sure_shot', hand: ['shot'] },
            { hand: ['dodge'], gear: ['barrel'] },
          ],
          [['duel', suit, 5]],
        ),
        0,
        'shot',
        1,
      ).state;
    expect(shoot('H').pending?.kind).toBe('check');
    expect(viewFor(shoot('S'), 1)).toMatchObject({ pending: { sure: true }, answers: [] });
  });

  it('shoot everybody with one BANG!', () => {
    const s = valley([{ character: 'shot_hits_all', hand: ['shot'] }, {}, {}, {}]);
    const { state } = ability(s, 'shot_hits_all', [find(s, 0, 'shot')]);
    expect(state.pending).toMatchObject({ attack: 'mass_shot', target: 1, queue: [2, 3] });
  });

  it('give up cards to shoot, at different players', () => {
    const s = valley([{ character: 'shoot_for_cards' }, {}, {}, {}], [], { phase: 'draw' });
    const one = pass(ability(s, 'shoot_for_cards', [], 1).state, 1).state;
    expect(viewFor(one, 0).draws).toBe(1);
    expect(code(() => ability(one, 'shoot_for_cards', [], 1))).toBe('bad_target');
    const two = pass(ability(one, 'shoot_for_cards', [], 3).state, 3).state;
    const { state } = act(two, 0, { type: 'draw', from: 'deck' });
    expect([hp(state), hands(state)[0]]).toEqual([[4, 3, 4, 3], 0]);
  });

  it('shoot whoever takes a card', () => {
    const s = valley([
      { hand: ['force_discard'] },
      { character: 'shoot_takers', gear: ['barrel'] },
      {},
      {},
    ]);
    const { state } = play(s, 0, 'force_discard', 1, find(s, 1, 'barrel', 'gear'));
    expect(state.pending).toMatchObject({ kind: 'attack', source: 1, target: 0 });
  });

  it('drink along for a card', () => {
    const s = valley([
      { hp: 2, hand: ['heal'] },
      { character: 'sip_along', hp: 2, hand: ['duel'] },
      {},
      {},
    ]);
    const asked = play(s, 0, 'heal').state;
    expect(asked.pending).toMatchObject({ kind: 'toss', target: 1, why: 'sip_along' });
    expect(hp(toss(asked, 1).state)).toEqual([3, 3, 4, 4]);
    expect(hp(pass(asked, 1).state)).toEqual([3, 2, 4, 4]);
  });

  it('dodge tricks with Missed!', () => {
    const s = valley([{ hand: ['duel'] }, { character: 'dodge_tricks', hand: ['dodge'] }, {}, {}]);
    expect(answer(play(s, 0, 'duel', 1).state, 1, 'dodge').state.pending).toBeNull();
  });

  it('draw 2 more without blue gear', () => {
    const draw = (worn: Spec[]) =>
      hands(
        act(
          valley([{ character: 'draw_bare', gear: worn }, {}, {}, {}], [], { phase: 'draw' }),
          0,
          { type: 'draw', from: 'deck' },
        ).state,
      )[0];
    expect([draw([]), draw(['bible']), draw(['barrel'])]).toEqual([4, 4, 2]);
  });
});
