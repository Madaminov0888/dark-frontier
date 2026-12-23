import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from '../src/config/env';

const deployed = {
  ENVIRONMENT: 'production',
  BOT_USERNAME: 'frontier_bot',
  TELEGRAM_BOT_TOKEN: 'test-token',
  TELEGRAM_WEBHOOK_SECRET: 'w'.repeat(32),
  SESSION_SIGNING_SECRET: 'x'.repeat(32),
  APP_BASE_URL: 'https://example.com',
};

function configError(env: unknown): ConfigError {
  try {
    parseConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('Expected parseConfig to throw');
}

describe('parseConfig', () => {
  it('runs locally with an unfilled .env', () => {
    const config = parseConfig({
      ENVIRONMENT: 'local',
      BOT_USERNAME: 'frontier_bot',
      TELEGRAM_BOT_TOKEN: '',
      APP_BASE_URL: '',
    });
    expect(config.TELEGRAM_BOT_TOKEN).toBeUndefined();
  });

  it('accepts a complete deployed configuration', () => {
    expect(parseConfig(deployed)).toEqual(deployed);
  });

  it('requires every secret once deployed', () => {
    expect(configError({ ENVIRONMENT: 'staging', BOT_USERNAME: 'frontier_bot' }).variables).toEqual(
      ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET', 'SESSION_SIGNING_SECRET', 'APP_BASE_URL'],
    );
  });

  it('does not put a rejected value in the error', () => {
    const error = configError({ ...deployed, SESSION_SIGNING_SECRET: 'too-short' });
    expect(error.variables).toEqual(['SESSION_SIGNING_SECRET']);
    expect(error.message).not.toContain('too-short');
  });

  it('rejects an unknown environment', () => {
    expect(configError({ ENVIRONMENT: 'prod' }).variables).toEqual(['ENVIRONMENT']);
  });
});
