import { describe, expect, it } from 'vitest';
import type { Card, CardEffect, CharacterEffect, GameRules, Role, Suit } from '../content/effects';
import { applyAction, createGame, type Step } from './engine';
import { RuleError, type GameAction } from './actions';
import { eventFor } from './events';
import { distance } from './rules';
import type { GameState, PlayerState } from './state';
import { timeoutAction, viewFor } from './view';

const first = () => 0;

interface Seat {
  role?: Role;
  character?: CharacterEffect;
  hp?: number;
  hand?: Spec[];
  gear?: Spec[];
  alive?: boolean;
}
type Spec = CardEffect | [CardEffect, Suit, number];

/** Builds a table by hand. The first card of `deck` is drawn first. Seat 0 is the sheriff. */
function table(seats: Seat[], deck: Spec[] = [], extra: Partial<GameState> = {}): GameState {
  const cards: Card[] = [];
  const add = (spec: Spec): number => {
    const [effect, suit, rank] = typeof spec === 'string' ? [spec, 'C' as const, 5] : spec;
    cards.push({ id: cards.length, effect, suit, rank });
    return cards.length - 1;
  };
  const defaults: Role[] = ['sheriff', 'outlaw', 'renegade', 'outlaw', 'deputy'];
  const players = seats.map((p, seat): PlayerState => {
    const role = p.role ?? defaults[seat] ?? 'outlaw';
    return {
      seat,
      role,
      // An ability that stays silent unless its owner is shot by a real shot card.
      character: p.character ?? 'unlimited_shots',
      hp: p.alive === false ? 0 : (p.hp ?? 4),
      maxHp: 4,
      hand: (p.hand ?? []).map(add),
      gear: (p.gear ?? []).map(add),
      alive: p.alive ?? true,
      sheriffAttacks: 0,
      shotsFired: 0,
      drewBlood: false,
      haunted: false,
    };
  });
  return {
    contentId: 'test',
    contentVersion: '1.0.0',
    mode: 'classic',
    packs: [],
    players,
    deck: [...deck, ...Array.from({ length: 12 }, () => 'draw_two' as const)].map(add).reverse(),
    cards,
    discard: [],
    turn: 0,
    first: 0,
    round: 1,
    phase: 'play',
    shotsThisTurn: 0,
    pending: null,
    nextPendingId: 1,
    result: null,
    ...extra,
  };
}

const find = (s: GameState, seat: number, effect: CardEffect, zone: 'hand' | 'gear' = 'hand') => {
  const id = s.players[seat]?.[zone].find((c) => s.cards[c]?.effect === effect);
  if (id === undefined) throw new Error(`Seat ${String(seat)} has no ${effect}`);
  return id;
};
const act = (s: GameState, seat: number, action: GameAction) => applyAction(s, seat, action, first);
const play = (
  s: GameState,
  seat: number,
  effect: CardEffect,
  target?: number,
  pick?: 'hand' | number,
) =>
  act(s, seat, {
    type: 'play',
    card: find(s, seat, effect),
    ...(target !== undefined && { target }),
    ...(pick !== undefined && { pick }),
  });
const pid = (s: GameState) => s.pending?.id ?? -1;
const answer = (s: GameState, seat: number, effect: CardEffect) =>
  act(s, seat, { type: 'answer', pending: pid(s), card: find(s, seat, effect) });
const pass = (s: GameState, seat: number) => act(s, seat, { type: 'pass', pending: pid(s) });
const check = (s: GameState, seat: number) => act(s, seat, { type: 'check', pending: pid(s) });
const hp = (s: GameState) => s.players.map((p) => p.hp);
const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof RuleError) return error.code;
    throw error;
  }
  return 'allowed';
};
const types = (step: Step) => step.events.map((e) => e.type);

describe('dealing', () => {
  const rules: GameRules = {
    contentId: 'test',
    contentVersion: '1.0.0',
    mode: 'classic',
    packs: [],
    minPlayers: 4,
    maxPlayers: 7,
    characters: Array.from({ length: 7 }, (_, i) => ({
      effect: 'unlimited_shots' as const,
      health: i % 2 ? 3 : 4,
    })),
    deck: Array.from({ length: 80 }, () => ({
      effect: 'shot' as const,
      suit: 'C' as const,
      rank: 5,
    })),
  };

  it.each([
    [4, 0],
    [5, 1],
    [6, 1],
    [7, 2],
  ])('gives %i players one sheriff, one renegade and %i deputies', (count, deputies) => {
    const { state } = createGame(rules, count, Math.random);
    const roles = state.players.map((p) => p.role);
    expect(roles.filter((r) => r === 'sheriff')).toHaveLength(1);
    expect(roles.filter((r) => r === 'renegade')).toHaveLength(1);
    expect(roles.filter((r) => r === 'deputy')).toHaveLength(deputies);
    expect(state.players[state.turn]?.role).toBe('sheriff');
    for (const p of state.players) expect(p.hand).toHaveLength(p.hp);
  });

  it('refuses 3 or 8 players', () => {
    expect(code(() => createGame(rules, 3, first))).toBe('bad_player_count');
    expect(code(() => createGame(rules, 8, first))).toBe('bad_player_count');
  });
});

describe('turns', () => {
  it('draws two, then discards down to health at the end', () => {
    let s = table([{ hp: 2, hand: ['shot', 'dodge'] }, {}, {}, {}], [], { phase: 'draw' });
    expect(code(() => play(s, 0, 'shot', 1))).toBe('wrong_phase');
    s = act(s, 0, { type: 'draw', from: 'deck' }).state;
    expect(s.players[0]?.hand).toHaveLength(4);
    s = act(s, 0, { type: 'endTurn' }).state;
    expect(s.phase).toBe('discard');
    s = act(s, 0, { type: 'discard', card: find(s, 0, 'shot') }).state;
    expect(s.turn).toBe(0);
    s = act(s, 0, { type: 'discard', card: find(s, 0, 'dodge') }).state;
    expect([s.turn, s.phase]).toEqual([1, 'draw']);
  });

  it('refuses a player whose turn it is not', () => {
    const s = table([{}, { hand: ['shot'] }, {}, {}]);
    expect(code(() => play(s, 1, 'shot', 0))).toBe('not_your_turn');
  });

  it('reshuffles the discard pile when the deck runs out', () => {
    const s = table([{ hand: ['draw_two'] }, {}, {}, {}]);
    s.discard = s.deck;
    s.deck = [];
    const step = play(s, 0, 'draw_two');
    expect(types(step)).toContain('reshuffled');
    expect(step.state.players[0]?.hand).toHaveLength(2);
  });
});

describe('distance', () => {
  it('goes the shorter way round and skips players who are out', () => {
    const s = table([{}, {}, {}, {}, {}]);
    expect([1, 2, 3, 4].map((seat) => distance(s, 0, seat))).toEqual([1, 2, 2, 1]);
    const smaller = table([{}, { alive: false }, {}, {}, {}]);
    expect(distance(smaller, 0, 2)).toBe(1);
  });

  it('counts gear and characters, and never goes below 1', () => {
    const s = table([
      { gear: ['scope'] },
      { gear: ['mustang'] },
      { character: 'built_in_mustang', gear: ['mustang'] },
      { character: 'built_in_scope' },
    ]);
    expect(distance(s, 0, 1)).toBe(1);
    expect(distance(s, 0, 2)).toBe(3);
    expect(distance(s, 2, 0)).toBe(2);
    expect(distance(s, 0, 3)).toBe(1);
    expect(distance(s, 3, 1)).toBe(2);
  });

  it('protects a player with a mustang, who still shoots at the normal distance', () => {
    const s = table([{ hand: ['shot'] }, { gear: ['mustang'], hand: ['shot'] }, {}, {}]);
    expect(code(() => play(s, 0, 'shot', 1))).toBe('out_of_range');
    const theirs = { ...s, turn: 1 };
    expect(code(() => play(theirs, 1, 'shot', 0))).toBe('allowed');
    expect(code(() => play(theirs, 1, 'shot', 3))).toBe('out_of_range');
    expect(viewFor(s, 0).players[1]).toMatchObject({
      distance: 2,
      inReach: false,
      back: 1,
      reachesYou: true,
      parts: { seats: 1, further: ['mustang'], closer: [] },
    });
  });

  it('lets a shot reach as far as the weapon', () => {
    const s = table([{ hand: ['shot', 'weapon_2'] }, {}, {}, {}]);
    expect(code(() => play(s, 0, 'shot', 2))).toBe('out_of_range');
    const armed = play(s, 0, 'weapon_2').state;
    expect(play(armed, 0, 'shot', 2).state.pending?.target).toBe(2);
  });
});

describe('shots', () => {
  it('waits for the target even when they hold nothing', () => {
    let s = play(table([{ hand: ['shot'] }, {}, {}, {}]), 0, 'shot', 1).state;
    expect(s.pending).toMatchObject({ kind: 'attack', target: 1 });
    expect(hp(s)).toEqual([4, 4, 4, 4]);
    s = pass(s, 1).state;
    expect(hp(s)).toEqual([4, 3, 4, 4]);
    expect(s.pending).toBeNull();
  });

  it('is stopped by a dodge', () => {
    const s = play(table([{ hand: ['shot'] }, { hand: ['dodge'] }, {}, {}]), 0, 'shot', 1).state;
    expect(hp(answer(s, 1, 'dodge').state)).toEqual([4, 4, 4, 4]);
  });

  it('allows one shot per turn without the right gear or character', () => {
    const plain: Seat = { character: 'built_in_scope', hand: ['shot', 'shot'] };
    const again = (seat: Seat) => {
      const s = pass(play(table([seat, {}, {}, {}]), 0, 'shot', 1).state, 1).state;
      return code(() => play(s, 0, 'shot', 1));
    };
    expect(again(plain)).toBe('cannot_play');
    expect(again({ ...plain, gear: ['weapon_rapid'] })).toBe('allowed');
    expect(again({ ...plain, character: 'unlimited_shots' })).toBe('allowed');
  });

  it('waits for the player to check the barrel, before they answer', () => {
    const shot = (flip: Spec, seat: Seat = { gear: ['barrel'] }) =>
      play(table([{ hand: ['shot'] }, seat, {}, {}], [flip]), 0, 'shot', 1).state;
    const waiting = shot(['shot', 'H', 5]);
    expect(waiting.pending).toMatchObject({ kind: 'check', test: 'barrel', target: 1 });
    expect(viewFor(waiting, 0).pending).toMatchObject({ test: 'barrel', source: 0, cards: [] });
    expect(waiting.discard).toHaveLength(1);
    expect(code(() => check(waiting, 0))).toBe('out_of_date');
    expect(code(() => pass(waiting, 1))).toBe('cannot_answer');
    expect(timeoutAction(waiting, first)?.action.type).toBe('check');

    const at = (flip: Spec, seat?: Seat) => check(shot(flip, seat), 1).state.pending;
    expect(at(['shot', 'H', 5])).toBeNull();
    expect(at(['shot', 'S', 5])).toMatchObject({ target: 1, needed: 1 });
    expect(at(['shot', 'H', 5], { character: 'built_in_barrel' })).toBeNull();
  });

  it('needs two dodges against one character, and a barrel counts as one', () => {
    const shooter: Seat = { character: 'double_dodge_needed', hand: ['shot'] };
    let s = play(table([shooter, { hand: ['dodge', 'dodge'] }, {}, {}]), 0, 'shot', 1).state;
    s = answer(s, 1, 'dodge').state;
    expect(s.pending).toMatchObject({ needed: 1 });
    expect(hp(answer(s, 1, 'dodge').state)).toEqual([4, 4, 4, 4]);
    expect(hp(pass(s, 1).state)).toEqual([4, 3, 4, 4]);

    const lucky = table([shooter, { gear: ['barrel'] }, {}, {}], [['shot', 'H', 9]]);
    expect(check(play(lucky, 0, 'shot', 1).state, 1).state.pending).toMatchObject({
      kind: 'attack',
      needed: 1,
    });
  });

  it('checks a barrel twice for the character who also has one built in', () => {
    const both: Seat = { character: 'built_in_barrel', gear: ['barrel'] };
    const shot = (...flips: Spec[]) =>
      check(play(table([{ hand: ['shot'] }, both, {}, {}], flips), 0, 'shot', 1).state, 1).state;
    expect(shot(['shot', 'H', 5]).pending).toBeNull();
    const again = shot(['shot', 'S', 5], ['shot', 'H', 5]);
    expect(again.pending).toMatchObject({ kind: 'check', test: 'barrel' });
    expect(check(again, 1).state.pending).toBeNull();
  });

  it('lets one character swap shots and dodges', () => {
    const swap: Seat = { character: 'swap_shot_and_dodge', hand: ['shot', 'dodge'] };
    let s = play(table([swap, swap, {}, {}]), 0, 'dodge', 1).state;
    s = answer(s, 1, 'shot').state;
    expect(hp(s)).toEqual([4, 4, 4, 4]);
    expect(code(() => play(s, 0, 'shot', 1))).toBe('cannot_play');
  });
});

describe('other cards', () => {
  it('shoots everyone in turn order', () => {
    let s = play(
      table([{ hand: ['mass_shot'] }, {}, { hand: ['dodge'] }, {}]),
      0,
      'mass_shot',
    ).state;
    s = pass(s, 1).state;
    s = answer(s, 2, 'dodge').state;
    s = pass(s, 3).state;
    expect(hp(s)).toEqual([4, 3, 4, 3]);
    expect(s.shotsThisTurn).toBe(0);
  });

  it('makes everyone discard a shot, which a dodge or barrel does not replace', () => {
    const s = play(
      table([
        { hand: ['mass_shot_discard'] },
        { hand: ['shot', 'dodge'], gear: ['barrel'] },
        {},
        {},
      ]),
      0,
      'mass_shot_discard',
    ).state;
    expect(code(() => answer(s, 1, 'dodge'))).toBe('cannot_answer');
    expect(answer(s, 1, 'shot').state.pending?.target).toBe(2);
  });

  it('trades shots in a duel until someone stops', () => {
    let s = play(
      table([{ hand: ['duel', 'shot'] }, { hand: ['shot'] }, {}, {}]),
      0,
      'duel',
      1,
    ).state;
    s = answer(s, 1, 'shot').state;
    s = answer(s, 0, 'shot').state;
    expect(s.pending?.target).toBe(1);
    expect(hp(pass(s, 1).state)).toEqual([4, 3, 4, 4]);
  });

  it('steals only at distance 1 and removes at any distance', () => {
    const s = table([
      { hand: ['steal_near', 'force_discard'] },
      { hand: ['heal'] },
      { gear: ['barrel'] },
      {},
    ]);
    const barrel = find(s, 2, 'barrel', 'gear');
    expect(code(() => play(s, 0, 'steal_near', 2, barrel))).toBe('out_of_range');
    expect(play(s, 0, 'steal_near', 1, 'hand').state.players[0]?.hand).toHaveLength(2);
    expect(play(s, 0, 'force_discard', 2, barrel).state.players[2]?.gear).toEqual([]);
    expect(code(() => play(s, 0, 'force_discard', 2, 'hand'))).toBe('bad_target');
  });

  it('heals up to the maximum, and not when two players are left', () => {
    const s = table([{ hp: 3, hand: ['heal'] }, {}, {}, {}]);
    expect(hp(play(s, 0, 'heal').state)[0]).toBe(4);
    expect(code(() => play(table([{ hand: ['heal'] }, {}, {}, {}]), 0, 'heal'))).toBe(
      'cannot_play',
    );
    const two = table([{ hp: 3, hand: ['heal'] }, {}, { alive: false }, { alive: false }]);
    expect(code(() => play(two, 0, 'heal'))).toBe('cannot_play');
  });

  it('shares one card per player, starting with the one who played it', () => {
    let s = play(
      table([{ hand: ['shared_draft'] }, {}, {}, {}], ['heal', 'dodge', 'shot', 'duel']),
      0,
      'shared_draft',
    ).state;
    for (const [seat, effect] of [
      [0, 'duel'],
      [1, 'dodge'],
      [2, 'shot'],
    ] as const) {
      const w = s.pending;
      if (w?.kind !== 'draft') throw new Error('Expected a draft');
      const card = w.cards.find((c) => s.cards[c]?.effect === effect) ?? -1;
      s = act(s, seat, { type: 'pick', pending: w.id, card }).state;
    }
    expect(s.pending).toBeNull();
    expect(find(s, 3, 'heal')).toBeGreaterThanOrEqual(0);
  });

  it('replaces a weapon and refuses a second copy of other gear', () => {
    let s = table([{ hand: ['weapon_3', 'barrel'], gear: ['weapon_2', 'barrel'] }, {}, {}, {}]);
    expect(code(() => play(s, 0, 'barrel'))).toBe('cannot_play');
    s = play(s, 0, 'weapon_3').state;
    expect(s.players[0]?.gear).toHaveLength(2);
    expect(s.discard).toHaveLength(1);
  });
});

describe('jail and dynamite', () => {
  const end = (s: GameState) => act(s, 0, { type: 'endTurn' }).state;
  /** Seat 1 starts the turn and turns over the first card. */
  const turnOver = (s: GameState) => check(end(s), 1).state;

  it('waits for the player to check, dynamite before jail', () => {
    const s = end(table([{}, { gear: ['jail', 'dynamite'] }, {}, {}], [['shot', 'S', 10]]));
    expect(s.pending).toMatchObject({ kind: 'check', test: 'dynamite', target: 1 });
    expect(code(() => act(s, 1, { type: 'draw', from: 'deck' }))).toBe('waiting');
    expect(check(s, 1).state.pending).toMatchObject({ kind: 'check', test: 'jail', target: 1 });
  });

  it('never locks up the sheriff', () => {
    const s = table([{}, { hand: ['jail'] }, {}, {}], [], { turn: 1 });
    expect(code(() => play(s, 1, 'jail', 0))).toBe('out_of_range');
    expect(play(s, 1, 'jail', 2).state.players[2]?.gear).toHaveLength(1);
  });

  it('skips the turn unless a heart turns up, and is thrown away either way', () => {
    const jailed: Seat[] = [{}, { gear: ['jail'] }, {}, {}];
    const stuck = turnOver(table(jailed, [['shot', 'S', 13]]));
    const free = turnOver(table(jailed, [['shot', 'H', 2]]));
    expect([stuck.turn, free.turn]).toEqual([2, 1]);
    expect(stuck.players[1]?.gear).toEqual([]);
    expect(free.players[1]?.gear).toEqual([]);
  });

  it('passes dynamite on, or takes 3 health on a spade from 2 to 9', () => {
    const armed: Seat[] = [{}, { gear: ['dynamite'] }, {}, {}];
    const passed = turnOver(table(armed, [['shot', 'S', 10]]));
    expect(passed.players[2]?.gear).toHaveLength(1);
    const blown = turnOver(table(armed, [['shot', 'S', 9]]));
    expect(hp(blown)).toEqual([4, 1, 4, 4]);
    expect(blown.phase).toBe('draw');
  });

  it('needs one healing card for every point below 1', () => {
    const seat = (hand: Spec[]): Seat => ({ hp: 2, gear: ['dynamite', 'jail'], hand });
    let s = turnOver(table([{}, seat(['heal', 'heal']), {}, {}], [['shot', 'S', 5]]));
    expect(s.pending?.kind).toBe('dying');
    s = answer(s, 1, 'heal').state;
    expect(s.pending?.kind).toBe('dying');
    s = check(answer(s, 1, 'heal').state, 1).state;
    // Survived, then failed the jail test.
    expect([s.players[1]?.hp, s.turn]).toEqual([1, 2]);

    const dead = pass(turnOver(table([{}, seat([]), {}, {}], [['shot', 'S', 5]])), 1).state;
    expect([dead.players[1]?.alive, dead.turn]).toEqual([false, 2]);
  });

  it('lets one character turn over two cards and use the better one', () => {
    const s = table(
      [{}, { character: 'double_fate', gear: ['jail'] }, {}, {}],
      ['shot', ['shot', 'H', 4]],
    );
    expect(turnOver(s).turn).toBe(1);
  });
});

describe('going out', () => {
  const kill = (seats: Seat[]) => pass(play(table(seats), 0, 'shot', 1).state, 1).state;

  it('can be prevented with a healing card at the last moment', () => {
    const s = play(
      table([{ hand: ['shot'] }, { hp: 1, hand: ['heal'] }, {}, {}]),
      0,
      'shot',
      1,
    ).state;
    const saved = answer(s, 1, 'heal').state;
    expect(saved.players[1]).toMatchObject({ alive: true, hp: 1, hand: [] });
  });

  it('does not accept a healing card for a hit that leaves health', () => {
    const s = play(
      table([{ hand: ['shot'] }, { hp: 2, hand: ['heal'] }, {}, {}]),
      0,
      'shot',
      1,
    ).state;
    expect(code(() => answer(s, 1, 'heal'))).toBe('cannot_answer');
  });

  it('pays 3 cards for an outlaw', () => {
    const s = kill([{ hand: ['shot'] }, { hp: 1, hand: ['duel'] }, {}, {}]);
    expect(s.players[0]?.hand).toHaveLength(3);
  });

  it('costs the sheriff everything for a deputy', () => {
    const s = kill([
      { hand: ['shot', 'heal'], gear: ['barrel'] },
      { role: 'deputy', hp: 1 },
      {},
      {},
    ]);
    expect(s.players[0]).toMatchObject({ hand: [], gear: [] });
  });

  it('gives every card to the character who inherits', () => {
    const s = kill([
      { hand: ['shot'] },
      { role: 'renegade', hp: 1, hand: ['duel', 'heal'], gear: ['scope'] },
      { role: 'outlaw', character: 'inherit_cards' },
      {},
    ]);
    expect(s.players[2]?.hand).toHaveLength(3);
  });

  it('gives no reward when an outlaw loses their own duel', () => {
    let s = table([{ hand: ['shot'] }, { hp: 1, hand: ['duel'] }, {}, {}], [], { turn: 1 });
    s = answer(play(s, 1, 'duel', 0).state, 0, 'shot').state;
    s = pass(s, 1).state;
    expect(s.players[1]?.alive).toBe(false);
    expect(s.players[0]?.hand).toEqual([]);
    expect(s.turn).toBe(2);
  });
});

describe('winning', () => {
  const shootSheriff = (others: Seat[]) => {
    const s = table([{ hp: 1 }, { hand: ['shot'] }, ...others], [], { turn: 1 });
    return pass(play(s, 1, 'shot', 0).state, 0).state.result;
  };

  it('goes to the outlaws when the sheriff falls, even if they are all out', () => {
    expect(shootSheriff([{}, {}])).toEqual({ side: 'outlaws', winners: [1, 3] });
    const s = table(
      [
        { hp: 1 },
        { role: 'renegade', hand: ['shot'] },
        { role: 'outlaw', alive: false },
        { role: 'deputy' },
      ],
      [],
      { turn: 1 },
    );
    expect(pass(play(s, 1, 'shot', 0).state, 0).state.result).toEqual({
      side: 'outlaws',
      winners: [2],
    });
  });

  it('goes to the renegade only when they are the last one standing', () => {
    const s = table(
      [
        { hp: 1 },
        { role: 'renegade', hand: ['shot'] },
        { role: 'outlaw', alive: false },
        { alive: false },
      ],
      [],
      { turn: 1 },
    );
    expect(pass(play(s, 1, 'shot', 0).state, 0).state.result?.side).toBe('renegade');
  });

  it('goes to the law, fallen deputies included, when every threat is out', () => {
    const s = table([
      { hand: ['shot'] },
      { hp: 1 },
      { role: 'renegade', alive: false },
      { role: 'deputy', alive: false },
    ]);
    const over = pass(play(s, 0, 'shot', 1).state, 1).state;
    expect(over.result).toEqual({ side: 'law', winners: [0, 3] });
    expect(code(() => act(over, 0, { type: 'endTurn' }))).toBe('game_over');
  });
});

describe('characters', () => {
  const draw = (seat: Seat, deck: Spec[] = [], extra: Partial<GameState> = {}) =>
    table([seat, { hand: ['heal'] }, {}, {}], deck, { phase: 'draw', ...extra });
  const deckDraw: GameAction = { type: 'draw', from: 'deck' };

  it('draws a card for each health lost', () => {
    const seat: Seat = { character: 'draw_on_damage', gear: ['dynamite'] };
    const shot = play(table([{ hand: ['shot'] }, seat, {}, {}]), 0, 'shot', 1).state;
    expect(pass(shot, 1).state.players[1]?.hand).toHaveLength(1);
    const lit = act(table([{}, seat, {}, {}], [['shot', 'S', 5]]), 0, { type: 'endTurn' }).state;
    const blown = check(lit, 1).state;
    expect(blown.players[1]?.hand).toHaveLength(3);
  });

  it('takes a card from the player who hurt them, but not in their own duel', () => {
    const seat: Seat = { character: 'steal_from_attacker', hand: ['duel'] };
    const shot = play(table([{ hand: ['shot', 'heal'] }, seat, {}, {}]), 0, 'shot', 1).state;
    expect(pass(shot, 1).state.players[0]?.hand).toHaveLength(0);
    let s = table([{ hand: ['shot', 'heal'] }, seat, {}, {}], [], { turn: 1 });
    s = pass(answer(play(s, 1, 'duel', 0).state, 0, 'shot').state, 1).state;
    expect(s.players[0]?.hand).toHaveLength(1);
  });

  it('shows the second card and draws again on red', () => {
    const seat: Seat = { character: 'reveal_second_draw' };
    const size = (second: Spec) =>
      act(draw(seat, ['shot', second]), 0, deckDraw).state.players[0]?.hand.length;
    expect(size(['shot', 'D', 5])).toBe(3);
    expect(size(['shot', 'S', 5])).toBe(2);
  });

  it('may draw first from a player or the discard pile', () => {
    const thief = draw({ character: 'draw_from_player' });
    const stolen = act(thief, 0, { type: 'draw', from: 'player', seat: 1 }).state;
    expect([stolen.players[0]?.hand.length, stolen.players[1]?.hand.length]).toEqual([2, 0]);
    expect(code(() => act(thief, 0, { type: 'draw', from: 'player', seat: 2 }))).toBe('bad_target');
    expect(code(() => act(draw({}), 0, { type: 'draw', from: 'player', seat: 1 }))).toBe(
      'cannot_play',
    );

    const picker = draw({ character: 'draw_from_discard' });
    picker.discard = [picker.deck.shift() ?? -1];
    const picked = act(picker, 0, { type: 'draw', from: 'discard' }).state;
    expect([picked.discard, picked.players[0]?.hand.length]).toEqual([[], 2]);
  });

  it('keeps two of three and puts one back on top', () => {
    let s = draw({ character: 'choose_two_of_three' }, ['shot', 'dodge', 'heal']);
    s = act(s, 0, deckDraw).state;
    const back = s.pending?.kind === 'keep' ? (s.pending.cards[1] ?? -1) : -1;
    expect(viewFor(s, 1).pending?.cards).toEqual([]);
    s = act(s, 0, { type: 'pick', pending: pid(s), card: back }).state;
    expect([s.players[0]?.hand.length, s.deck.at(-1), s.phase]).toEqual([2, back, 'play']);
  });

  it('may trade two cards for 1 health at any time', () => {
    const s = table([
      {},
      { character: 'discard_two_to_heal', hp: 3, hand: ['shot', 'duel'] },
      {},
      {},
    ]);
    const cards = s.players[1]?.hand as [number, number];
    const healed = act(s, 1, { type: 'mend', cards }).state;
    expect(healed.players[1]).toMatchObject({ hp: 4, hand: [] });
    expect(code(() => act(healed, 1, { type: 'mend', cards }))).toBe('cannot_play');
  });

  it('draws when the hand is empty, but waits for a duel to end', () => {
    const seat: Seat = { character: 'draw_when_empty', hand: ['duel'] };
    let s = play(table([seat, { hand: ['shot'] }, {}, {}]), 0, 'duel', 1).state;
    s = answer(s, 1, 'shot').state;
    expect(s.players[0]?.hand).toHaveLength(0);
    expect(pass(s, 0).state.players[0]?.hand).toHaveLength(1);
  });
});

describe('secrets', () => {
  it('shows a player their own hand and only counts for others', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['dodge', 'heal'] }, {}, {}]);
    const view = viewFor(s, 0);
    expect(view.hand.map((c) => c.effect)).toEqual(['shot']);
    expect(view.players[1]?.handCount).toBe(2);
    expect(view.players.map((p) => p.role)).toEqual(['sheriff', null, null, null]);
    expect(JSON.stringify(view)).not.toContain('dodge');
  });

  it('shows a watcher the table, but no hand and no hidden role', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['dodge'], gear: ['barrel'] }, {}, {}]);
    const view = viewFor(s, null);
    expect(view.hand).toEqual([]);
    expect(view.moves).toEqual([]);
    expect(view.players.map((p) => p.role)).toEqual(['sheriff', null, null, null]);
    expect(view.players[1]).toMatchObject({ handCount: 1, distance: null });
    expect(view.players[1]?.gear).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain('dodge');
  });

  it('looks the same to others whether or not the target can answer', () => {
    const at = (hand: Spec[]) =>
      viewFor(play(table([{ hand: ['shot'] }, { hand }, {}, {}]), 0, 'shot', 1).state, 0);
    expect(at(['dodge'])).toEqual({ ...at(['duel']), answers: [] });
  });

  it('hides drawn and stolen cards from everyone else', () => {
    const drawn = act(table([{}, {}, {}, {}], [], { phase: 'draw' }), 0, {
      type: 'draw',
      from: 'deck',
    });
    const event = drawn.events.find((e) => e.type === 'drew');
    expect(event && eventFor(event, 1)).toMatchObject({ cards: [null, null] });
    const taken = play(
      table([{ hand: ['steal_near'] }, { hand: ['heal'] }, {}, {}]),
      0,
      'steal_near',
      1,
      'hand',
    );
    const took = taken.events.find((e) => e.type === 'took');
    expect(took && eventFor(took, 1)).toMatchObject({ card: { effect: 'heal' } });
    expect(took && eventFor(took, 2)).toMatchObject({ card: null });
  });
});

describe('running out of time', () => {
  it('takes an ordinary hit but answers one that would put the player out', () => {
    const late = (seat: Seat) => {
      const s = play(table([{ hand: ['shot'] }, seat, {}, {}]), 0, 'shot', 1).state;
      return timeoutAction(s, () => 0)?.action.type;
    };
    expect(late({ hp: 3, hand: ['dodge'] })).toBe('pass');
    expect(late({ hp: 1, hand: ['dodge'] })).toBe('answer');
    expect(late({ hp: 1, hand: ['heal'] })).toBe('answer');
    expect(late({ hp: 1 })).toBe('pass');
  });

  it('discards at random, so nobody can blame the choice', () => {
    const s = table([{ hp: 1, hand: ['dodge', 'jail'] }, {}, {}, {}], [], { phase: 'discard' });
    const pick = (roll: number) => timeoutAction(s, () => roll)?.action;
    expect(pick(0)).toEqual({ type: 'discard', card: s.players[0]?.hand[0] });
    expect(pick(0.99)).toEqual({ type: 'discard', card: s.players[0]?.hand[1] });
  });
});
