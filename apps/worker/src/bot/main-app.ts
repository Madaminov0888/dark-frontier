import { z } from 'zod';
import type { Config } from '../config/env';

const meSchema = z.object({
  ok: z.literal(true),
  result: z.object({ has_main_web_app: z.boolean().optional() }),
});

const KEEP_MS = 60_000;
let known: { value: boolean; at: number } | null = null;

/**
 * Whether links may open the game directly. That takes the Main Mini App setting, which only the
 * owner can make, in @BotFather. Without it Telegram opens the bot's chat and drops the room's code.
 */
export async function opensFromLinks(config: Config): Promise<boolean> {
  if (!config.TELEGRAM_BOT_TOKEN) return false;
  if (known && Date.now() - known.at < KEEP_MS) return known.value;
  const answer = await fetch(`https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/getMe`, {
    signal: AbortSignal.timeout(3_000),
  })
    .then((response) => response.json())
    // The error can hold the address, and with it the token, so it is dropped.
    .catch(() => null);
  const me = meSchema.safeParse(answer);
  if (!me.success) return known?.value ?? false;
  known = { value: me.data.result.has_main_web_app === true, at: Date.now() };
  return known.value;
}

/** For tests. */
export function forgetMainApp(): void {
  known = null;
}
