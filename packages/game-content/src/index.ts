import type { ContentPackManifest } from '@dark-frontier/game-domain';
import { baseManifest } from './base/manifest';
import { basePack, type BasePack } from './base/pack';

export type { BasePack } from './base/pack';
export { basePack } from './base/pack';

export const contentPacks: readonly ContentPackManifest[] = [baseManifest];

/** Base sets a room can play. A second edition is added here. */
export const basePacks: ReadonlyMap<string, BasePack> = new Map([[baseManifest.id, basePack]]);
