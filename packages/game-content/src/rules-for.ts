import {
  modes,
  packIdSchema,
  type GameRules,
  type ModeId,
  type PackId,
} from '@dark-frontier/game-domain';
import { basePack } from './base/pack';
import { expansions, type Expansion } from './expansions';

/** The same expansions always come in the same order, each once. */
export const inOrder = (packs: readonly PackId[]): PackId[] =>
  packIdSchema.options.filter((id) => packs.includes(id));

const chosen = (packs: readonly PackId[]): Expansion[] =>
  expansions.filter((e) => packs.includes(e.manifest.id));

/**
 * How few and how many can play. The expansions set the limits of the classic roles. Our own modes
 * know their smallest table, and the cards still set the largest.
 */
export function playerLimits(packs: readonly PackId[], mode: ModeId): { min: number; max: number } {
  const all = [basePack, ...chosen(packs)].map(({ manifest }) => manifest);
  const { players } = modes[mode];
  return {
    min:
      mode === 'classic'
        ? Math.min(...all.map(({ minPlayers }) => minPlayers ?? Infinity))
        : Math.min(...players),
    max: Math.min(Math.max(...all.map(({ maxPlayers }) => maxPlayers ?? 0)), Math.max(...players)),
  };
}

/** The base set with the chosen expansions mixed in. */
export function rulesFor(packs: readonly PackId[], mode: ModeId = 'classic'): GameRules {
  const added = chosen(packs);
  const { min, max } = playerLimits(packs, mode);
  return {
    ...basePack.rules,
    mode,
    packs: inOrder(added.map(({ manifest }) => manifest.id)),
    minPlayers: min,
    maxPlayers: max,
    characters: [...basePack.rules.characters, ...added.flatMap((e) => e.characters)],
    deck: [...basePack.rules.deck, ...added.flatMap((e) => e.deck)],
  };
}
