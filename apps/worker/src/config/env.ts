import { environmentSchema } from '@dark-frontier/shared-contracts';
import { z } from 'zod';

// An unfilled line in .env arrives as an empty string and means "not set".
const unset = z.literal('').transform(() => undefined);
const optional = <T extends z.ZodType>(schema: T) => z.union([unset, schema]).optional();

/** Public, unlike the token. */
const botUsername = z.string().regex(/^\w{5,32}$/);

const localSchema = z.object({
  ENVIRONMENT: z.literal('local'),
  BOT_USERNAME: botUsername,
  TELEGRAM_BOT_TOKEN: optional(z.string()),
  TELEGRAM_WEBHOOK_SECRET: optional(z.string()),
  SESSION_SIGNING_SECRET: optional(z.string()),
  APP_BASE_URL: optional(z.url()),
});

const deployedSchema = z.object({
  ENVIRONMENT: environmentSchema.exclude(['local']),
  BOT_USERNAME: botUsername,
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(32),
  SESSION_SIGNING_SECRET: z.string().min(32),
  APP_BASE_URL: z.url({ protocol: /^https$/ }),
});

const configSchema = z.discriminatedUnion('ENVIRONMENT', [localSchema, deployedSchema]);
export type Config = z.infer<typeof configSchema>;

/** Names the variables at fault and never their values, so it is safe to log. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';

  constructor(readonly variables: string[]) {
    super(`Missing or invalid configuration: ${variables.join(', ')}`);
  }
}

export function parseConfig(env: unknown): Config {
  const result = configSchema.safeParse(env);
  if (result.success) return result.data;
  throw new ConfigError([...new Set(result.error.issues.map((issue) => issue.path.join('.')))]);
}

/** Local sessions may be signed with a well-known value. A deployed Worker never reaches it. */
export const sessionSecret = (config: Config): string =>
  config.SESSION_SIGNING_SECRET ?? 'local-development-only';
