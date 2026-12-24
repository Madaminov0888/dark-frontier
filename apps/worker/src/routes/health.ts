import type { HealthResponse } from '@dark-frontier/shared-contracts';
import { opensFromLinks } from '../bot/main-app';
import type { Config } from '../config/env';

export async function health(config: Config): Promise<Response> {
  return Response.json({
    status: 'ok',
    environment: config.ENVIRONMENT,
    ...(config.TELEGRAM_BOT_TOKEN && { directLinks: await opensFromLinks(config) }),
  } satisfies HealthResponse);
}
