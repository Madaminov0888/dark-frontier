import {
  actingSeat,
  applyAction,
  chooseBotAction,
  modeIds,
  createGame,
  eventFor,
  gameActionSchema,
  gameViewSchema,
  timeoutAction,
  viewEventSchema,
  viewFor,
  type GameAction,
  type GameState,
  type ModeId,
  type PackId,
} from '@dark-frontier/game-domain';
import { describe, expect, it } from 'vitest';
import { expansions, playerLimits, rulesFor } from './index';

/** Small seeded generator, so a failing match can be replayed from its number. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function check(s: GameState): void {
  const w = s.pending;
  const held = w && 'cards' in w ? w.cards : [];
  const all = [
    ...s.deck,
    ...s.discard,
    ...held,
    ...s.players.flatMap((p) => [...p.hand, ...p.gear]),
  ];
  if (all.length !== s.cards.length || new Set(all).size !== all.length)
    throw new Error('Cards were lost or copied');
  for (const p of s.players)
    if (
      p.alive ? p.hp > p.maxHp || (p.hp < 1 && w?.kind !== 'dying') : p.hand.length + p.gear.length
    )
      throw new Error(`Seat ${String(p.seat)} is in an impossible state`);
}

/** Whether a player has an ability, their own or one they borrowed for the turn. */
const able = (s: GameState, seat: number, what: string): boolean => {
  const p = s.players[seat];
  return p !== undefined && [p.character, ...p.borrowed].some((ability) => ability === what);
};

/**
 * The shortest walk round the table, worked out without the engine's own distance code. Gear and
 * characters are read by name, so this also catches a card that has the wrong effect.
 */
function walk(s: GameState, from: number, to: number): number {
  const count = (seat: number, what: string) => {
    const p = s.players[seat];
    const silent = seat !== s.turn && able(s, s.turn, 'silence_gear');
    const kinds = what === 'mustang' ? ['mustang', 'hideout'] : ['scope', 'binoculars'];
    const worn = p?.gear.filter((id) => kinds.includes(s.cards[id]?.effect ?? '')).length ?? 0;
    return (silent ? 0 : worn) + (able(s, seat, `built_in_${what}`) ? 1 : 0);
  };
  const steps = [1, -1].map((way) => {
    let seat = from;
    let taken = 0;
    do {
      seat = (seat + way + s.players.length) % s.players.length;
      if (s.players[seat]?.alive) taken++;
    } while (seat !== to);
    return taken;
  });
  return Math.max(1, Math.min(...steps) + count(to, 'mustang') - count(from, 'scope'));
}

/** How far the weapon in front of a player shoots. Without one it is 1. */
function weapon(s: GameState, seat: number): number {
  const ranges: Record<string, number> = { weapon_2: 2, weapon_3: 3, weapon_4: 4, weapon_5: 5 };
  return Math.max(
    1,
    ...(s.players[seat]?.gear ?? []).map((id) => ranges[s.cards[id]?.effect ?? ''] ?? 1),
  );
}

/** Every card and started ability seen in the matches. */
const used = new Set<string>();
const shots = { all: 0, atMustang: 0, byMustang: 0 };
function checkShot(s: GameState, seat: number, action: GameAction): void {
  if (action.type !== 'play' || action.target === undefined) return;
  const effect = s.cards[action.card]?.effect;
  if (effect !== 'shot' && effect !== 'dodge') return;
  const wears = (who: number) =>
    s.players[who]?.gear.some((id) => s.cards[id]?.effect === 'mustang') ?? false;
  shots.all++;
  if (wears(action.target)) shots.atMustang++;
  if (wears(seat)) shots.byMustang++;
  if (walk(s, seat, action.target) > weapon(s, seat)) throw new Error('A shot went too far');
}

/** Every player who may be shot is close enough, and nobody close enough is left out. */
function checkTargets(s: GameState, seat: number): void {
  for (const move of viewFor(s, seat).moves) {
    if (s.cards[move.card]?.effect !== 'shot' || move.blocked === 'shot_limit') continue;
    const near = s.players
      .filter((p) => p.alive && p.seat !== seat && walk(s, seat, p.seat) <= weapon(s, seat))
      .filter((p) => s.cards[move.card]?.suit !== 'D' || !able(s, p.seat, 'ignore_diamonds'))
      .map((p) => p.seat);
    expect(move.targets).toEqual(near);
  }
}

interface Options {
  sleepy?: boolean;
  packs?: readonly PackId[];
  mode?: ModeId;
}

/** Plays a whole match with computer players, checking every step. */
function match(
  players: number,
  seed: number,
  { sleepy = false, packs = [], mode = 'classic' }: Options = {},
) {
  const random = seeded(seed);
  let { state } = createGame(rulesFor(packs, mode, players), players, random);
  let steps = 0;
  for (let seat = actingSeat(state); seat !== null; seat = actingSeat(state)) {
    if (++steps > 4000) throw new Error('The match never ends');
    const view = viewFor(state, seat);
    const late = sleepy && random() < 0.3 ? timeoutAction(state, random)?.action : null;
    const action = late ?? chooseBotAction(view, random);
    if (!action) throw new Error('Nobody can move');
    checkShot(state, seat, action);
    checkTargets(state, seat);
    const step = applyAction(state, seat, gameActionSchema.parse(action), random);
    state = step.state;
    check(state);
    for (const { type, ...event } of step.events) {
      if ((type === 'played' || type === 'equipped') && 'card' in event && event.card)
        used.add(event.card.effect);
      if (type === 'ability' && 'ability' in event) used.add(event.ability);
    }
    if (steps % 25 === 0) {
      gameViewSchema.parse(viewFor(state, seat));
      gameViewSchema.parse(viewFor(state, null));
      for (const event of step.events) viewEventSchema.parse(eventFor(event, 0));
    }
  }
  return { side: state.result?.side };
}

describe.each([4, 5, 6, 7])('%i computer players', (players) => {
  it('finish 60 full matches without breaking a rule of the table', () => {
    const results = Array.from({ length: 60 }, (_, i) => match(players, i + players * 1000));
    // Not a balance target, only proof that every side can win.
    for (const side of ['law', 'outlaws', 'renegade'] as const)
      expect(results.some((result) => result.side === side)).toBe(true);
  });

  it('finish when players often run out of time', () => {
    for (let i = 0; i < 15; i++) expect(match(players, i, { sleepy: true }).side).toBeDefined();
  });
});

it('shoots only as far as the weapon, at and by players with a horse', () => {
  // The matches above checked each of these shots.
  expect(shots.all).toBeGreaterThan(1000);
  expect(shots.atMustang).toBeGreaterThan(50);
  expect(shots.byMustang).toBeGreaterThan(50);
});

describe.each(modeIds)('expansions in %s', (mode) => {
  const ids = expansions.map((e) => e.manifest.id);
  const mixes: PackId[][] = [...ids.map((id) => [id]), ...(ids.length > 1 ? [ids] : [])];
  it.each(mixes.map((packs) => [packs.join(' + '), packs] as const))(
    'finish with %s',
    (_, packs) => {
      const { min, max } = playerLimits(packs, mode);
      for (let players = min; players <= max; players++)
        for (let i = 0; i < 12; i++)
          expect(match(players, i, { sleepy: i % 4 === 0, packs, mode }).side).toBeDefined();
    },
    30_000,
  );
});

it('sees every card of every expansion used', () => {
  const unseen = expansions
    .flatMap((e) => e.deck.map((card) => card.effect))
    .filter((effect) => !used.has(effect));
  // These two only answer a shot from the hand or from the table.
  const answers = ['dodge', 'dodge_draw'];
  expect([...new Set(unseen)].filter((effect) => !answers.includes(effect))).toEqual([]);
});
