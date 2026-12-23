import type { ContentPackManifest, Role } from '@dark-frontier/game-domain';
import { baseManifest } from './base/manifest';
import { basePack, type BasePack } from './base/pack';
import type { CardText } from './base/text';
import { modeRoles } from './modes/text';

export type { BasePack } from './base/pack';
export { basePack } from './base/pack';
export { endings, modeTexts, type ModeText } from './modes/text';

/** Every role of every mode. */
export const roleTexts: Record<Role, CardText> = { ...basePack.roles, ...modeRoles };

export const contentPacks: readonly ContentPackManifest[] = [baseManifest];

/** Base sets a room can play. A second edition is added here. */
export const basePacks: ReadonlyMap<string, BasePack> = new Map([[baseManifest.id, basePack]]);
