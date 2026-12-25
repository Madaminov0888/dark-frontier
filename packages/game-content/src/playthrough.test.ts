import { describe, expect, it } from 'vitest';
import { match, shots } from '../test/match';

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
