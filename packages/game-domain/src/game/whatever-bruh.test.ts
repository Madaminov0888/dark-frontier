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
  type Spec,
} from '../../test/table';
import type { CardEffect } from '../content/effects';
import { cardOf, playerAt, type GameState } from './state';
import { viewFor } from './view';

const hand = (s: GameState, seat: number) =>
  playerAt(s, seat).hand.map((id) => cardOf(s, id).effect);
const gear = (s: GameState, seat: number) =>
  playerAt(s, seat).gear.map((id) => cardOf(s, id).effect);
const worn = (s: GameState, seat: number, effect: CardEffect) =>
  act(s, seat, { type: 'answer', pending: pid(s), card: find(s, seat, effect, 'gear') });
const button = (
  s: GameState,
  ability: 'quickdraw_holster' | 'water_canteen',
  cards: number[] = [],
) => act(s, s.turn, { type: 'ability', ability, cards });

describe('Ricochet', () => {
  it('uses a Missed! with it and sends the shot on', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['ricochet_shot', 'dodge'] }, {}, {}]);
    const shot = play(s, 0, 'shot', 1).state;
    const flown = answer(shot, 1, 'ricochet_shot').state;
    expect([hand(flown, 1), flown.pending]).toMatchObject([
      [],
      { kind: 'choose', target: 1, seats: [0, 2] },
    ]);
    const onward = act(flown, 1, { type: 'choose', pending: pid(flown), seat: 2 }).state;
    expect(onward.pending).toMatchObject({ kind: 'attack', source: 1, target: 2 });
    expect(hp(pass(onward, 2).state)).toEqual([4, 4, 3, 4]);
  });
  it('hits the shooter without a question when nobody else is in range', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['ricochet_shot', 'dodge'] }]);
    const flown = answer(play(s, 0, 'shot', 1).state, 1, 'ricochet_shot').state;
    expect(hp(pass(flown, 0).state)).toEqual([3, 4]);
  });
  it('does nothing without a Missed!, against Gatling or on its own', () => {
    const bare = play(table([{ hand: ['shot'] }, { hand: ['ricochet_shot'] }]), 0, 'shot', 1).state;
    expect(code(() => answer(bare, 1, 'ricochet_shot'))).not.toBe('allowed');
    const mass = table([{ hand: ['mass_shot'] }, { hand: ['ricochet_shot', 'dodge'] }]);
    expect(code(() => answer(play(mass, 0, 'mass_shot').state, 1, 'ricochet_shot'))).not.toBe(
      'allowed',
    );
    const alone = table([{ hand: ['ricochet_shot'] }, {}]);
    expect(viewFor(alone, 0).moves).toMatchObject([{ blocked: 'response_only' }]);
  });
  it('keeps the damage of the shot', () => {
    const s = table([
      { hand: ['shot'], character: 'cornered', hp: 2 },
      { hand: ['ricochet_shot', 'dodge'] },
    ]);
    const flown = answer(play(s, 0, 'shot', 1).state, 1, 'ricochet_shot').state;
    expect(flown.pending).toMatchObject({ kind: 'attack', target: 0, damage: 2 });
  });
});

describe('Bounty Poster', () => {
  it('pays 2 cards to the first player who does damage', () => {
    const s = table([{ hand: ['bounty_poster', 'shot'] }, {}, {}, {}]);
    const up = play(s, 0, 'bounty_poster', 1).state;
    expect(gear(up, 1)).toEqual(['bounty_poster']);
    const hit = pass(play(up, 0, 'shot', 1).state, 1).state;
    expect([hand(hit, 0).length, gear(hit, 1), hp(hit)[1]]).toEqual([2, [], 3]);
  });
  it('stays when the shot is dodged', () => {
    const s = table([{ hand: ['shot'] }, { gear: ['bounty_poster'], hand: ['dodge'] }]);
    const next = answer(play(s, 0, 'shot', 1).state, 1, 'dodge').state;
    expect([hand(next, 0), gear(next, 1)]).toEqual([[], ['bounty_poster']]);
  });
  it('goes on any other player, once', () => {
    const s = table([{ hand: ['bounty_poster'] }, {}, { gear: ['bounty_poster'] }, {}, {}]);
    const move = viewFor(s, 0).moves.find((m) => m.card === find(s, 0, 'bounty_poster'));
    expect(move?.targets).toEqual([1, 3, 4]);
  });
});

describe('Misfire', () => {
  const start = (top: Spec) =>
    act(table([{}, { gear: ['misfire', 'weapon_3'] }, {}], [top]), 0, { type: 'endTurn' }).state;
  it('costs the weapon and 1 health on spades, and stays', () => {
    const s = start(['draw_two', 'S', 5]);
    expect(s.pending).toMatchObject({ kind: 'check', test: 'misfire', target: 1 });
    const next = check(s, 1).state;
    expect([gear(next, 1), hp(next)[1], next.phase]).toEqual([['misfire'], 3, 'draw']);
  });
  it('is discarded on anything else', () => {
    const next = check(start(['draw_two', 'H', 5]), 1).state;
    expect([gear(next, 1), hp(next)[1], next.phase]).toEqual([['weapon_3'], 4, 'draw']);
  });
});

describe('the buttons of our gear', () => {
  it('draw 1 from the holster with an empty hand, once a turn', () => {
    const s = table([{ gear: ['quickdraw_holster'] }, {}]);
    const next = button(s, 'quickdraw_holster').state;
    expect(hand(next, 0)).toHaveLength(1);
    expect(code(() => button(next, 'quickdraw_holster'))).not.toBe('allowed');
    const full = table([{ gear: ['quickdraw_holster'], hand: ['shot'] }, {}]);
    expect(code(() => button(full, 'quickdraw_holster'))).not.toBe('allowed');
  });
  it('trade a card and the canteen itself for health, never above the limit', () => {
    const s = table([{ gear: ['water_canteen'], hand: ['shot', 'dodge'], hp: 2 }, {}]);
    const card = find(s, 0, 'water_canteen', 'gear');
    const step = button(s, 'water_canteen', [find(s, 0, 'shot')]);
    const next = step.state;
    expect([hp(next)[0], hand(next, 0), gear(next, 0)]).toEqual([3, ['dodge'], []]);
    expect(next.discard).toContain(card);
    expect(types(step)).toContain('spent');
    expect(code(() => button(next, 'water_canteen', [find(next, 0, 'dodge')]))).not.toBe('allowed');
    const well = table([{ gear: ['water_canteen'], hand: ['shot'] }, {}]);
    expect(code(() => button(well, 'water_canteen', [find(well, 0, 'shot')]))).not.toBe('allowed');
  });
});

describe('Sawed-Off Shotgun', () => {
  it('takes 2 Missed! at distance 1', () => {
    const s = table([{ hand: ['shot'], gear: ['sawed_off'] }, { hand: ['dodge', 'dodge'] }, {}]);
    const one = answer(play(s, 0, 'shot', 1).state, 1, 'dodge').state;
    expect(one.pending).toMatchObject({ kind: 'attack', target: 1, needed: 1 });
    expect(hp(answer(one, 1, 'dodge').state)[1]).toBe(4);
  });
});

describe('Bulletproof Vest', () => {
  it.each(['shot', 'mass_shot', 'mass_shot_discard'] as const)('takes a %s', (effect) => {
    const s = table([{ hand: [effect] }, { gear: ['bulletproof_vest'] }]);
    const aimed = play(s, 0, effect, effect === 'shot' ? 1 : undefined).state;
    const next = worn(aimed, 1, 'bulletproof_vest').state;
    expect([hp(next), gear(next, 1), next.pending]).toEqual([[4, 4], [], null]);
  });
  it('ends a duel without a loser', () => {
    const s = table([{ hand: ['duel', 'shot'] }, { gear: ['bulletproof_vest'] }]);
    const next = worn(play(s, 0, 'duel', 1).state, 1, 'bulletproof_vest').state;
    expect([hp(next), next.pending]).toEqual([[4, 4], null]);
  });
});

describe('False Alarm', () => {
  it.each(['steal_near', 'force_discard', 'duel'] as const)('calls off a %s', (effect) => {
    const s = table([{ hand: [effect] }, { hand: ['shot'], gear: ['false_alarm'] }]);
    const aimed = play(s, 0, effect, 1, effect === 'duel' ? undefined : 'hand').state;
    const next = worn(aimed, 1, 'false_alarm').state;
    expect([hp(next), hand(next, 0), hand(next, 1), gear(next, 1), next.pending]).toEqual([
      [4, 4],
      [],
      ['shot'],
      [],
      null,
    ]);
  });
  it('can be kept', () => {
    const s = table([{ hand: ['steal_near'] }, { hand: ['shot'], gear: ['false_alarm'] }]);
    const next = pass(play(s, 0, 'steal_near', 1, 'hand').state, 1).state;
    expect([hand(next, 0), gear(next, 1)]).toEqual([['shot'], ['false_alarm']]);
  });
  it('is too late once the duel is being fought', () => {
    const s = table([
      { hand: ['duel', 'shot'], gear: ['false_alarm'] },
      { hand: ['shot', 'shot'] },
    ]);
    const back = answer(play(s, 0, 'duel', 1).state, 1, 'shot').state;
    expect(code(() => worn(back, 0, 'false_alarm'))).not.toBe('allowed');
  });
});

describe('Raven Cole', () => {
  const seats = () =>
    table([
      { hand: ['shot', 'shot'], character: 'unlimited_shots' },
      { hand: ['dodge', 'dodge'] },
      { hand: ['shot', 'shot'], character: 'punish_dodge' },
      {},
    ]);
  it('may shoot at a player who dodged, once a round', () => {
    const dodged = answer(play(seats(), 0, 'shot', 1).state, 1, 'dodge').state;
    expect(dodged.pending).toMatchObject({ kind: 'strike', target: 2, victim: 1 });
    const struck = answer(dodged, 2, 'shot').state;
    expect(struck.pending).toMatchObject({ kind: 'attack', source: 2, target: 1 });
    const hit = pass(struck, 1).state;
    expect([hp(hit)[1], hit.turn, hit.pending]).toEqual([3, 0, null]);
    expect(answer(play(hit, 0, 'shot', 1).state, 1, 'dodge').state.pending).toBeNull();
  });
  it('keeps the chance after letting one go', () => {
    const dodged = answer(play(seats(), 0, 'shot', 1).state, 1, 'dodge').state;
    const again = pass(dodged, 2).state;
    expect(again.pending).toBeNull();
    expect(answer(play(again, 0, 'shot', 1).state, 1, 'dodge').state.pending).toMatchObject({
      kind: 'strike',
    });
  });
  it('is not asked in their own turn, without a shot or out of range', () => {
    const own = table([{ hand: ['shot', 'shot'], character: 'punish_dodge' }, { hand: ['dodge'] }]);
    expect(answer(play(own, 0, 'shot', 1).state, 1, 'dodge').state.pending).toBeNull();
    const empty = table([{ hand: ['shot'] }, { hand: ['dodge'] }, { character: 'punish_dodge' }]);
    expect(answer(play(empty, 0, 'shot', 1).state, 1, 'dodge').state.pending).toBeNull();
    const far = table([
      { hand: ['shot'] },
      { hand: ['dodge'] },
      {},
      { hand: ['shot'], character: 'punish_dodge' },
      {},
    ]);
    expect(answer(play(far, 0, 'shot', 1).state, 1, 'dodge').state.pending).toBeNull();
  });
});

describe('Buck Maddox', () => {
  const shoot = (health: number, more: Spec[] = []) =>
    play(
      table([
        { hand: ['shot'], hp: health, character: 'cornered', gear: more },
        { hand: ['dodge'] },
      ]),
      0,
      'shot',
      1,
    ).state;
  it('hits for 2 at exactly 2 health', () => {
    expect([1, 2, 3].map((n) => hp(pass(shoot(n), 1).state)[1])).toEqual([3, 2, 3]);
  });
  it('is stopped by one Missed!, also with the Sawed-Off', () => {
    const next = answer(shoot(2, ['sawed_off']), 1, 'dodge');
    expect([hp(next.state)[1], next.state.pending]).toEqual([4, null]);
    expect(types(next)).toContain('answered');
  });
});
