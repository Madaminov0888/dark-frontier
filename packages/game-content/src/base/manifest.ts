import type { ContentPackManifest } from '@dark-frontier/game-domain';

/**
 * Player limits are the current plan, not yet confirmed by the owner.
 */
export const baseManifest: ContentPackManifest = {
  id: 'base',
  version: '0.1.0',
  displayName: 'First Light',
  description:
    'The whole fight in one deck: hidden roles, sixteen gunslingers, one Sheriff in the open.',
  category: 'base',
  enabledByDefault: true,
  minPlayers: 4,
  maxPlayers: 7,
  assetNamespace: 'base',
};
