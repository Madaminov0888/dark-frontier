import { describe, expect, it } from 'vitest';
import { act, answer, code, find, hp, pass, pid, play, table, types } from '../../test/table';
import type { GameAction } from './actions';
import { applyAction, createGame } from './engine';
import { eventFor } from './events';
import { distance, handLimit, moveFor, powersFor } from './rules';
import { cardOf, playerAt, type GameState } from './state';
import { viewFor } from './view';

const end = (s: GameState, seat = s.turn) => act(s, seat, { type: 'endTurn' });
const hand = (s: GameState, seat: number) =>
  playerAt(s, seat).hand.map((id) => cardOf(s, id).effect);
const ability = (
  s: GameState,
  seat: number,
  name: Extract<GameAction, { type: 'ability' }>['ability'],
  more: Partial<Extract<GameAction, { type: 'ability' }>> = {},
) => act(s, seat, { type: 'ability', ability: name, cards: [], ...more });

describe('the show', () => {
  it('moves on when somebody plays a Stagecoach or Wells Fargo', () => {
    const s = table([{ hand: ['draw_two', 'draw_three'] }, {}], [], { shows: ['gag', 'showdown'] });
    const one = play(s, 0, 'draw_two').state;
    expect([one.show, one.shows]).toEqual(['gag', ['showdown']]);
    expect(play(one, 0, 'draw_three').state.show).toBe('showdown');
  });

  it('keeps its last act until the end', () => {
    const s = table([{ hand: ['draw_two'] }, {}], [], { show: 'wild_west_show' });
    expect(play(s, 0, 'draw_two').state.show).toBe('wild_west_show');
  });

  it('counts next to an event of another expansion', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['shot'] }], [], {
      show: 'showdown',
      event: 'curse',
    });
    const shot = play(s, 0, 'shot', 1).state;
    expect(answer(shot, 1, 'shot').state.pending).toBeNull();
  });
});

describe('Bone Orchard', () => {
  const s = table([{}, { alive: false }, {}, {}], [], { show: 'bone_orchard' });
  it('brings a player back for good with 1 health', () => {
    const next = end(s).state;
    expect([next.turn, playerAt(next, 1).hp, playerAt(next, 1).alive]).toEqual([1, 1, true]);
    expect(playerAt(end(act(next, 1, { type: 'draw', from: 'deck' }).state).state, 1).alive).toBe(
      true,
    );
  });
  it('hides the new role', () => {
    expect(viewFor(end(s).state, 0).players[1]?.role).toBeNull();
  });
});

describe('Darling Valentine', () => {
  it('swaps the whole hand before drawing', () => {
    const s = table([{}, { hand: ['shot', 'shot', 'heal'] }], ['dodge', 'dodge', 'dodge'], {
      show: 'darling_valentine',
    });
    expect(hand(end(s).state, 1)).toEqual(['dodge', 'dodge', 'dodge']);
  });
});

describe('Dorothy Rage', () => {
  const s = table([{}, { hand: ['shot', 'heal'], hp: 3 }, {}, {}], [], { show: 'dorothy_rage' });
  it('makes a player shoot whom the other one says', () => {
    const asked = ability(s, 0, 'dorothy_rage', { target: 1, name: 'shot' }).state;
    expect(asked.pending).toMatchObject({ kind: 'choose', target: 0, seats: [0, 2] });
    const shot = act(asked, 0, { type: 'choose', pending: pid(asked), seat: 2 }).state;
    expect(hp(pass(shot, 2).state)).toEqual([4, 3, 3, 4]);
    expect(shot.shotsThisTurn).toBe(0);
  });
  it('plays a card without a target at once', () => {
    const { state } = ability(s, 0, 'dorothy_rage', { target: 1, name: 'heal' });
    expect(hp(state)[1]).toBe(4);
  });
  it('shows the hand of a player without the card, once a turn', () => {
    const step = ability(s, 0, 'dorothy_rage', { target: 1, name: 'duel' });
    expect(types(step)).toEqual(['ability', 'showed']);
    expect(code(() => ability(step.state, 0, 'dorothy_rage', { target: 1, name: 'shot' }))).toBe(
      'cannot_play',
    );
  });
  it('needs a name', () => {
    expect(code(() => ability(s, 0, 'dorothy_rage', { target: 1 }))).toBe('cannot_play');
  });
});

describe('Gag', () => {
  it('stops a third card', () => {
    let s = table([{ hand: ['mustang', 'barrel', 'scope'] }, {}], [], { show: 'gag' });
    s = play(s, 0, 'mustang').state;
    s = play(s, 0, 'barrel').state;
    expect(moveFor(s, playerAt(s, 0), find(s, 0, 'scope')).blocked).toBe('event');
  });
});

describe('Helena Zontero', () => {
  const start = (suit: 'H' | 'S') =>
    table([{ hand: ['draw_two'] }, {}, {}, {}], ['shot', 'shot', ['heal', suit, 5]], {
      shows: ['helena_zontero'],
    });
  it('deals hidden roles again on a red card', () => {
    const { state, events } = play(start('H'), 0, 'draw_two');
    expect(events.some((e) => e.type === 'roles')).toBe(true);
    expect(playerAt(state, 0).role).toBe('sheriff');
    expect(state.players.map((p) => p.role).sort()).toEqual([
      'outlaw',
      'outlaw',
      'renegade',
      'sheriff',
    ]);
  });
  it('leaves them alone on a black one', () => {
    expect(types(play(start('S'), 0, 'draw_two'))).not.toContain('roles');
  });
});

describe('Lady Rose of Texas', () => {
  const s = table([{}, {}, {}, {}], [], { show: 'lady_rose', phase: 'draw' });
  const moved = ability(s, 0, 'lady_rose', { target: 3 }).state;
  it('swaps the player with the one on the right', () => {
    expect(moved.order).toEqual([3, 1, 2, 0]);
    expect([1, 2, 3].map((seat) => distance(moved, 0, seat))).toEqual([2, 1, 1]);
  });
  it('makes that player miss a turn, once', () => {
    const next = end(act(moved, 0, { type: 'draw', from: 'deck' }).state).state;
    expect(next.turn).toBe(1);
    // Nobody can do it to them again before they had a turn.
    expect(powersFor(next, playerAt(next, 1))[0]?.blocked).toBe('no_target');
  });
});

describe('Miss Susanna', () => {
  it('costs 1 health after fewer than 3 cards', () => {
    const s = table([{ hand: ['mustang'] }, {}], [], { show: 'miss_susanna' });
    const next = end(play(s, 0, 'mustang').state).state;
    expect([hp(next)[0], next.turn]).toEqual([3, 1]);
  });
  it('costs nothing after 3', () => {
    let s = table([{ hand: ['mustang', 'scope', 'barrel'] }, {}], [], { show: 'miss_susanna' });
    for (const effect of ['mustang', 'scope', 'barrel'] as const) s = play(s, 0, effect).state;
    expect(hp(end(s).state)[0]).toBe(4);
  });
  it('can take somebody out, and the game goes on', () => {
    const s = table([{}, { hp: 1 }, {}, {}], [], { show: 'miss_susanna', turn: 1 });
    const dying = end(s).state;
    const next = pass(dying, 1).state;
    expect([playerAt(next, 1).alive, next.turn, next.phase]).toEqual([false, 2, 'draw']);
  });
  it('ends the turn after a last Beer', () => {
    const s = table([{}, { hp: 1, hand: ['heal'] }, {}, {}], [], {
      show: 'miss_susanna',
      turn: 1,
    });
    const next = answer(end(s).state, 1, 'heal').state;
    expect([hp(next)[1], next.turn]).toEqual([1, 2]);
  });
});

describe('Sacagaway', () => {
  it('opens every hand', () => {
    const s = table([{ hand: ['shot'] }, { hand: ['heal'] }], [], { show: 'sacagaway' });
    expect(viewFor(s, 0).players[1]?.open?.map((c) => c.effect)).toEqual(['heal']);
    expect(viewFor({ ...s, show: null }, 0).players[1]?.open).toBeNull();
  });
});

describe('Showdown', () => {
  const s = table(
    [{ character: 'draw_on_damage', hand: ['heal', 'shot'] }, { hand: ['shot'] }],
    [],
    { show: 'showdown' },
  );
  it('lets any card shoot, as the one BANG! of the turn', () => {
    const shot = ability(s, 0, 'showdown', { target: 1, cards: [find(s, 0, 'heal')] }).state;
    const saved = answer(shot, 1, 'shot').state;
    expect(hp(saved)).toEqual([4, 4]);
    expect(code(() => play(saved, 0, 'shot', 1))).toBe('cannot_play');
  });
  it('leaves the other cards their own use', () => {
    const hurt = { ...s, players: s.players.map((p) => ({ ...p, hp: 3 })) };
    expect(moveFor(hurt, playerAt(hurt, 0), find(hurt, 0, 'heal')).targets).toBeNull();
  });
});

describe('Wild West Show', () => {
  it('goes on after the Sheriff, until one is left', () => {
    const s = table([{ hp: 1 }, { hand: ['mass_shot'] }, { hp: 1 }], [], {
      show: 'wild_west_show',
      turn: 1,
    });
    let now = play(s, 1, 'mass_shot').state;
    now = pass(now, 2).state;
    expect(now.result).toBeNull();
    expect(pass(now, 0).state.result).toEqual({ side: 'last', winners: [1] });
  });
});

describe('the characters', () => {
  it('big_body starts with 5 cards and cannot use Missed!', () => {
    const { state } = createGame(
      {
        contentId: 't',
        contentVersion: '1',
        mode: 'last_standing',
        packs: [],
        minPlayers: 2,
        maxPlayers: 8,
        characters: [
          { effect: 'big_body', health: 9 },
          { effect: 'draw_on_damage', health: 4 },
          { effect: 'unlimited_shots', health: 4 },
        ],
        deck: Array.from({ length: 40 }, () => ({ effect: 'shot', suit: 'C', rank: 5 }) as const),
      },
      3,
      () => 0.5,
    );
    const big = state.players.find((p) => p.character === 'big_body');
    expect([big?.hp, big?.hand.length]).toEqual([9, 5]);
    const s = table([{ hand: ['shot'] }, { character: 'big_body', hand: ['dodge'] }]);
    expect(code(() => answer(play(s, 0, 'shot', 1).state, 1, 'dodge'))).toBe('cannot_answer');
  });

  it('swap_hand gives a card for 2', () => {
    const s = table([{ character: 'swap_hand', hand: ['jail'] }, { hand: ['shot', 'heal'] }]);
    const step = ability(s, 0, 'swap_hand', { target: 1, cards: [find(s, 0, 'jail')] });
    expect([hand(step.state, 0).sort(), hand(step.state, 1)]).toEqual([['heal', 'shot'], ['jail']]);
    const gave = step.events.find((e) => e.type === 'gave');
    expect(gave && eventFor(gave, 2)).toMatchObject({ card: null });
    expect(gave && eventFor(gave, 1)).not.toMatchObject({ card: null });
  });

  it('take_excess collects what others discard', () => {
    let s = table([{ hp: 1, hand: ['shot', 'jail'] }, { character: 'take_excess' }]);
    s = end(s).state;
    s = act(s, 0, { type: 'discard', card: find(s, 0, 'jail') }).state;
    expect(hand(s, 1)).toEqual(['jail']);
  });

  it('two_faces trades both abilities before drawing', () => {
    const s = table([{ character: 'two_faces' }, {}], [], { phase: 'draw' });
    const next = applyAction(
      s,
      0,
      { type: 'ability', ability: 'two_faces', cards: [] },
      () => 0.9,
    ).state;
    expect(new Set(playerAt(next, 0).borrowed).size).toBe(2);
    expect(code(() => ability(next, 0, 'two_faces'))).toBe('cannot_play');
  });

  it('take_fate keeps checked cards while there is room', () => {
    const s = table([{}, { gear: [['jail', 'S', 10]] }, { character: 'take_fate' }], ['barrel']);
    const asked = end(s).state;
    const next = act(asked, 1, { type: 'check', pending: pid(asked) }).state;
    expect(hand(next, 2)).toEqual(['barrel']);
  });

  it('repeat_card does the last brown card again, once', () => {
    const s = table([
      { character: 'repeat_card', hand: ['steal_near', 'shot', 'shot'] },
      {
        hand: ['heal', 'heal'],
      },
    ]);
    const one = play(s, 0, 'steal_near', 1, 'hand').state;
    const two = ability(one, 0, 'repeat_card', {
      target: 1,
      pick: 'hand',
      cards: [find(one, 0, 'shot')],
    }).state;
    expect(hand(two, 0)).toEqual(['shot', 'heal', 'heal']);
    expect(code(() => ability(two, 0, 'repeat_card', { cards: [find(two, 0, 'shot')] }))).toBe(
      'cannot_play',
    );
  });

  it('cheat_death stays unless the card is a spade', () => {
    const seats = [{ hand: ['shot' as const] }, { character: 'cheat_death' as const, hp: 1 }];
    const live = table(seats, [['heal', 'H', 5]]);
    const saved = pass(play(live, 0, 'shot', 1).state, 1).state;
    expect([hp(saved)[1], hand(saved, 1).length, saved.result]).toEqual([1, 1, null]);
    const dead = table(seats, [['heal', 'S', 5]]);
    expect(pass(play(dead, 0, 'shot', 1).state, 1).state.result).not.toBeNull();
  });

  it('tribute gets a card from everybody who holds more', () => {
    const s = table([
      { hand: ['heal', 'shot'] },
      { character: 'tribute', hand: ['jail'] },
      { hand: ['duel'] },
    ]);
    const asked = end(s).state;
    expect(asked.pending).toMatchObject({ kind: 'toss', why: 'tribute', target: 0, count: 1 });
    const next = act(asked, 0, {
      type: 'toss',
      pending: pid(asked),
      cards: [find(asked, 0, 'heal')],
    }).state;
    expect([hand(next, 1), next.pending, next.phase]).toEqual([['jail', 'heal'], null, 'draw']);
    expect(handLimit(next, playerAt(next, 1))).toBe(4);
  });
});
