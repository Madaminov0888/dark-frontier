import { lanternRegulars } from './lantern-regulars';
import type { Card, ContentPackManifest, GameRules, PackId } from '@dark-frontier/game-domain';

/** What one expansion adds. A room mixes any number of them into the base set. */
export interface Expansion {
  manifest: ContentPackManifest & { id: PackId };
  /** What the lobby says it adds, in a few words. */
  adds: string;
  deck: readonly Omit<Card, 'id'>[];
  characters: GameRules['characters'];
}

/** Every finished expansion, in the order the lobby shows them. */
export const expansions: readonly Expansion[] = [lanternRegulars];
