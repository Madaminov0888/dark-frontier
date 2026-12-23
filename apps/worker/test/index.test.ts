import { healthResponseSchema } from '@dark-frontier/shared-contracts';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

describe('worker', () => {
  it('reports health using the shared contract', async () => {
    const response = await exports.default.fetch('https://example.com/api/health');
    expect(response.status).toBe(200);
    expect(healthResponseSchema.parse(await response.json())).toEqual({
      status: 'ok',
      environment: 'local',
    });
  });

  it('answers unknown API routes with JSON, not the app page', async () => {
    const response = await exports.default.fetch('https://example.com/api/nope');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});
