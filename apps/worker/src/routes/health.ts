import type { HealthResponse } from '@dark-frontier/shared-contracts';
import type { Config } from '../config/env';

export function health(config: Config): Response {
  return Response.json({
    status: 'ok',
    environment: config.ENVIRONMENT,
  } satisfies HealthResponse);
}
