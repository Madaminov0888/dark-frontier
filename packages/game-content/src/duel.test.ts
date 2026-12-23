import {
  actingSeat,
  applyAction,
  chooseBotAction,
  concede,
  createGame,
  DUEL_PLAYERS,
  fitsDuel,
  gameActionSchema,
  gameViewSchema,
  modeIds,
  timeoutAction,
  viewFor,
  type GameState,
  type ModeId,
  type PackId,
} from '@dark-frontier/game-domain';
import { describe, expect, it } from 'vitest';
import { canDuel, expansions, playerLimits, rulesFor } from './index';

/** Small seeded generator, so a failing duel can be replayed from its number. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function checkCards(s: GameState): void {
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
}

/** Plays a whole duel with computer players. */
function duel(mode: ModeId, packs: readonly PackId[], seed: number, sleepy = false) {
  const random = seeded(seed);
  let { state } = createGame(rulesFor(packs, mode, DUEL_PLAYERS), DUEL_PLAYERS, random);
  const { first } = state;
  let steps = 0;
  for (let seat = actingSeat(state); seat !== null; seat = actingSeat(state)) {
    if (++steps > 3000) throw new Error('The duel never ends');
    const view = viewFor(state, seat);
    const late = sleepy && random() < 0.3 ? timeoutAction(state, random)?.action : null;
    const action = late ?? chooseBotAction(view, random);
    if (!action) throw new Error('Nobody can move');
    state = applyAction(state, seat, gameActionSchema.parse(action), random).state;
    checkCards(state);
    if (steps % 25 === 0) gameViewSchema.parse(viewFor(state, seat));
  }
  const winner = state.result?.winners[0];
  if (state.result?.winners.length !== 1 || winner === undefined)
    throw new Error('A duel has one winner');
  return { first: winner === first, rounds: state.round };
}

const MODES = modeIds.filter(canDuel);

describe.each(MODES)('a duel in %s', (mode) => {
  const ids = expansions.map((e) => e.manifest.id);
  const mixes: PackId[][] = [[], ...ids.map((id) => [id]), ...(ids.length > 1 ? [ids] : [])];
  it.each(mixes.map((packs) => [packs.join(' + ') || 'the base game', packs] as const))(
    'ends with one winner, with %s',
    (_name, packs) => {
      for (let i = 0; i < 60; i++) duel(mode, packs, i, i % 4 === 0);
    },
  );

  it('gives whoever goes first no large advantage', () => {
    const results = Array.from({ length: 600 }, (_, i) => duel(mode, [], i + 5000));
    const share = results.filter((r) => r.first).length / results.length;
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.62);
  }, 30_000);
});

describe('dealing a duel', () => {
  const rules = rulesFor([], 'classic', DUEL_PLAYERS);

  it('sets a sheriff against a renegade with open roles and no extra health', () => {
    for (let seed = 0; seed < 40; seed++) {
      const { state } = createGame(rules, DUEL_PLAYERS, seeded(seed));
      expect(state.players.map((p) => p.role).sort()).toEqual(['renegade', 'sheriff']);
      expect(viewFor(state, 0).players.every((p) => p.role !== null)).toBe(true);
      expect(viewFor(state, null).players.every((p) => p.role !== null)).toBe(true);
      for (const p of state.players) {
        const plain = rules.characters.find((c) => c.effect === p.character)?.health;
        expect(p.maxHp).toBe(plain);
        // Magpie Quill and the like only draw later, so the hands are as dealt.
        expect(p.hand).toHaveLength(p.hp + (p.seat === state.first ? 0 : 1));
        expect(fitsDuel(p.character)).toBe(true);
      }
      expect(state.cards.some((c) => c.effect === 'heal' || c.effect === 'jail')).toBe(false);
    }
  });

  it('leaves out events that are pointless or unfair for 2', () => {
    const packs = expansions.map((e) => e.manifest.id);
    const { state } = createGame(rulesFor(packs, 'classic', DUEL_PLAYERS), DUEL_PLAYERS, seeded(2));
    expect(state.events.length).toBeGreaterThan(0);
    expect(state.events).not.toContain('blood_brothers');
    expect(state.events).not.toContain('russian_roulette');
    expect(state.events).not.toContain('ghost_town');
  });

  it.each(MODES)('lets the room choose who starts in %s', (mode) => {
    for (const opener of [0, 1]) {
      const game = createGame(rulesFor([], mode, DUEL_PLAYERS), DUEL_PLAYERS, seeded(3), opener);
      expect(game.state.turn).toBe(opener);
      expect(game.state.first).toBe(opener);
    }
  });

  it.each(MODES)('goes to the other player when one gives up in %s', (mode) => {
    const { state } = createGame(rulesFor([], mode, DUEL_PLAYERS), DUEL_PLAYERS, seeded(4));
    const step = concede(state, 1, seeded(1));
    expect(step.state.result?.winners).toEqual([0]);
    expect(step.events.map((e) => e.type)).toContain('ended');
    expect(state.result).toBeNull();
  });
});

describe('seats', () => {
  it('are exactly 2 for a duel, and at least 3 otherwise', () => {
    for (const mode of modeIds) {
      expect(playerLimits([], mode).min).toBeGreaterThan(DUEL_PLAYERS);
      const { min, max } = playerLimits([], mode, DUEL_PLAYERS);
      if (canDuel(mode)) expect([min, max]).toEqual([DUEL_PLAYERS, DUEL_PLAYERS]);
      else expect(min).toBeGreaterThan(DUEL_PLAYERS);
    }
  });
});
