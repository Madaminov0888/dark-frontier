import type {
  Card,
  ContentPackManifest,
  EventDeck,
  GameRules,
  PackId,
} from '@dark-frontier/game-domain';

/** What one expansion adds. A room mixes any number of them into the base set. */
export interface Expansion {
  manifest: ContentPackManifest & { id: PackId };
  /** What the lobby says it adds, in a few words. */
  adds: string;
  deck: readonly Omit<Card, 'id'>[];
  /** Railcars, if the expansion has a train. */
  railcars?: GameRules['railcars'];
  characters: GameRules['characters'];
  /** Event cards, if the expansion has a deck of them. */
  events?: EventDeck;
}
