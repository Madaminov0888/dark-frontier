import { packIdSchema, type GameRules, type PackId } from '@dark-frontier/game-domain';
import { basePack } from './base/pack';
import { expansions, type Expansion } from './expansions';

/** The same expansions always come in the same order, each once. */
export const inOrder = (packs: readonly PackId[]): PackId[] =>
  packIdSchema.options.filter((id) => packs.includes(id));

const chosen = (packs: readonly PackId[]): Expansion[] =>
  expansions.filter((e) => packs.includes(e.manifest.id));

/** How few and how many can play with these expansions. A mode may narrow or widen this. */
export function playerLimits(packs: readonly PackId[]): { min: number; max: number } {
  const all = [basePack, ...chosen(packs)].map(({ manifest }) => manifest);
  return {
    min: Math.min(...all.map(({ minPlayers }) => minPlayers ?? Infinity)),
    max: Math.max(...all.map(({ maxPlayers }) => maxPlayers ?? 0)),
  };
}

/** The base set with the chosen expansions mixed in. */
export function rulesFor(packs: readonly PackId[]): GameRules {
  const added = chosen(packs);
  const { min, max } = playerLimits(packs);
  return {
    ...basePack.rules,
    packs: inOrder(added.map(({ manifest }) => manifest.id)),
    minPlayers: min,
    maxPlayers: max,
    characters: [...basePack.rules.characters, ...added.flatMap((e) => e.characters)],
    deck: [...basePack.rules.deck, ...added.flatMap((e) => e.deck)],
  };
}
