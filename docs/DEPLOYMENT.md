# Deployment

Nothing is deployed, and there is deliberately no deploy script. `pnpm build` only bundles the Worker
locally with `--dry-run`.

## Configuration

`ENVIRONMENT` is set in `apps/worker/wrangler.jsonc` for `local`, `staging` and `production`. The
other values are listed in `apps/worker/.env.example`:

| Name                      | Needed locally | Needed when deployed       |
| ------------------------- | -------------- | -------------------------- |
| `TELEGRAM_BOT_TOKEN`      | No             | Yes                        |
| `TELEGRAM_WEBHOOK_SECRET` | No             | Yes, 32 characters or more |
| `SESSION_SIGNING_SECRET`  | No             | Yes, 32 characters or more |
| `APP_BASE_URL`            | No             | Yes, `https` only          |

A deployed Worker answers every API request with an error until the needed ones are valid. The log names
the variables at fault and never their values.

## Before the first deployment

1. Get the owner's approval. This step creates public addresses and uses their Cloudflare account.
2. Check Cloudflare's current free limits again.
3. Let `scripts/setup-bot.mjs` store the secrets. Never put one in a file or a chat.
4. Always pass `--env staging` or `--env production`. Without it, Wrangler uses the `local` settings.
5. Deploy staging, test it, then deploy production.

## The first Telegram test

The bot is `@bangerGame_bot`. Its name is public and stands in `wrangler.jsonc`. Its token is secret.

1. Run `pnpm install`, then `pnpm --filter @dark-frontier/worker exec wrangler login`.
2. Run `pnpm build`, then `pnpm --filter @dark-frontier/worker exec wrangler deploy --env staging`. It
   prints the address. The app opens there, but rooms do not work before the next step.
3. Run `node scripts/setup-bot.mjs staging https://THE-ADDRESS`. It asks for the token without showing
   it, stores the secrets in Cloudflare and connects the bot.
4. In `@BotFather`, open the bot, then its Mini App settings, and set the address as the Main Mini App.
   Without this, links from groups do not open the game.
5. Add the bot to a group and send `/frontier`. Everyone taps `Join the table`.

If a token was ever shown to anyone, send `/revoke` to `@BotFather` and run step 3 again.

The full checklist is in section 17.3 of the specification.
