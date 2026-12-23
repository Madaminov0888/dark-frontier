import { describe, expect, it } from 'vitest';
import { contentPackManifestSchema } from './manifest';

const manifest = {
  id: 'test-pack',
  version: '1.0.0',
  displayName: 'Test pack',
  description: 'Used only in tests.',
  category: 'expansion',
  assetNamespace: 'test-pack',
};

describe('contentPackManifestSchema', () => {
  it('accepts a pack whose player limits are not decided yet', () => {
    expect(contentPackManifestSchema.safeParse(manifest).success).toBe(true);
  });

  it.each([
    ['an unpinned version', { version: 'latest' }],
    ['an ID that is not kebab-case', { id: '../Secrets' }],
    ['reversed player limits', { minPlayers: 7, maxPlayers: 4 }],
    ['an unknown field', { requries: ['base'] }],
  ])('rejects %s', (_label, override) => {
    expect(contentPackManifestSchema.safeParse({ ...manifest, ...override }).success).toBe(false);
  });
});
