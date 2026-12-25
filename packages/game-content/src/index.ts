import type { ContentPackManifest, PackId } from '@dark-frontier/game-domain';
import { baseManifest } from './base/manifest';
import { expansions } from './expansions';

export type { BasePack } from './base/pack';
export { basePack } from './base/pack';
export { expansions, type Expansion } from './expansions';
export { library } from './library';
export { endings, modeTexts, type ModeText } from './modes/text';
export { canDuel, inOrder, playerLimits, rulesFor } from './rules-for';

export const contentPacks: readonly ContentPackManifest[] = [
  baseManifest,
  ...expansions.map(({ manifest }) => manifest),
];

/** Whether an expansion can be switched on. Its ID may be reserved before it is finished. */
export const isReady = (id: PackId): boolean => expansions.some((e) => e.manifest.id === id);
