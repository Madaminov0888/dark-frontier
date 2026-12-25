import {
  DUEL_PLAYERS,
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

/** Whether 2 people can play this mode against each other. */
export const canDuel = (mode: ModeId): boolean => modes[mode].players.includes(DUEL_PLAYERS);

/**
 * How few and how many can play. The expansions set the limits of the classic roles. Our own modes
 * know their smallest table, and the cards still set the largest. With 2 `seats` the room is for a
 * duel, which holds exactly 2, as long as the mode can be played that way.
 */
export function playerLimits(
  packs: readonly PackId[],
  mode: ModeId,
  seats?: number,
): { min: number; max: number } {
  if (seats === DUEL_PLAYERS && canDuel(mode)) return { min: DUEL_PLAYERS, max: DUEL_PLAYERS };
  const all = [basePack, ...chosen(packs)].map(({ manifest }) => manifest);
  const { players } = modes[mode];
  return {
    min:
      mode === 'classic'
        ? Math.min(...all.map(({ minPlayers }) => minPlayers ?? Infinity))
        : Math.min(...players.filter((n) => n > DUEL_PLAYERS)),
    max: Math.min(Math.max(...all.map(({ maxPlayers }) => maxPlayers ?? 0)), Math.max(...players)),
  };
}

/** The base set with the chosen expansions mixed in. */
export function rulesFor(
  packs: readonly PackId[],
  mode: ModeId = 'classic',
  seats?: number,
): GameRules {
  const added = chosen(packs);
  const { min, max } = playerLimits(packs, mode, seats);
  return {
    ...basePack.rules,
    mode,
    packs: inOrder(added.map(({ manifest }) => manifest.id)),
    minPlayers: min,
    maxPlayers: max,
    characters: [...basePack.rules.characters, ...added.flatMap((e) => e.characters)],
    railcars: added.flatMap((e) => e.railcars ?? []),
    events: added.flatMap((e) => e.events ?? []),
    deck: [...basePack.rules.deck, ...added.flatMap((e) => e.deck)],
  };
}
