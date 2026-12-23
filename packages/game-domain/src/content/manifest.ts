import { z } from 'zod';

const packId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use kebab-case');

/** Metadata for a base set or expansion (spec section 9.2). */
export const contentPackManifestSchema = z
  .strictObject({
    id: packId,
    version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Use major.minor.patch'),
    displayName: z.string().min(1),
    description: z.string().min(1),
    category: z.enum(['base', 'expansion']),
    enabledByDefault: z.boolean().optional(),
    requires: z.array(packId).optional(),
    incompatibleWith: z.array(packId).optional(),
    minPlayers: z.int().positive().optional(),
    maxPlayers: z.int().positive().optional(),
    assetNamespace: packId,
  })
  .refine(
    ({ minPlayers, maxPlayers }) =>
      minPlayers === undefined || maxPlayers === undefined || minPlayers <= maxPlayers,
    { path: ['maxPlayers'], error: 'maxPlayers must not be below minPlayers' },
  );
export type ContentPackManifest = z.infer<typeof contentPackManifestSchema>;
