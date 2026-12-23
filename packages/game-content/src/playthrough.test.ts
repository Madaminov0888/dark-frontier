import {
  actingSeat,
  applyAction,
  chooseBotAction,
  createGame,
  eventFor,
  gameActionSchema,
  gameViewSchema,
  timeoutAction,
  viewEventSchema,
  viewFor,
  type GameState,
} from '@dark-frontier/game-domain';
import { describe, expect, it } from 'vitest';
import { basePack } from './index';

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
  const held = w && (w.kind === 'draft' || w.kind === 'keep') ? w.cards : [];
  const all = [
    ...s.deck,
    ...s.discard,
    ...held,
    ...s.players.flatMap((p) => [...p.hand, ...p.gear]),
  ];
  if (new Set(all).size !== 80 || all.length !== 80) throw new Error('Cards were lost or copied');
  for (const p of s.players)
    if (
      p.alive ? p.hp > p.maxHp || (p.hp < 1 && w?.kind !== 'dying') : p.hand.length + p.gear.length
    )
      throw new Error(`Seat ${String(p.seat)} is in an impossible state`);
}

/** Plays a whole match with computer players, checking every step. */
function match(players: number, seed: number, sleepy = false) {
  const random = seeded(seed);
  let { state } = createGame(basePack.rules, players, random);
  let steps = 0;
  for (let seat = actingSeat(state); seat !== null; seat = actingSeat(state)) {
    if (++steps > 4000) throw new Error('The match never ends');
    const view = viewFor(state, seat);
    const late = sleepy && random() < 0.3 ? timeoutAction(state, random)?.action : null;
    const action = late ?? chooseBotAction(view, random);
    if (!action) throw new Error('Nobody can move');
    const step = applyAction(state, seat, gameActionSchema.parse(action), random);
    state = step.state;
    check(state);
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
    for (let i = 0; i < 15; i++) expect(match(players, i, true).side).toBeDefined();
  });
});
