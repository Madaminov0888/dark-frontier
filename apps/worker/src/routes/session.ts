import { sessionRequestSchema, type SessionResponse } from '@dark-frontier/shared-contracts';
import { opensFromLinks } from '../bot/main-app';
import { createSession } from '../auth/session';
import { validateInitData, type Identity } from '../auth/telegram';
import { sessionSecret, type Config } from '../config/env';

const error = (code: string, status: number) => Response.json({ error: code }, { status });

/** Turns Telegram launch data, or a guest name on a local server, into a session. */
export async function openSession(request: Request, config: Config): Promise<Response> {
  const body = sessionRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return error('bad_request', 400);
  const now = Date.now() / 1000;

  let identity: Identity | null;
  if ('guestName' in body.data) {
    // Anyone could claim any name, so guests exist only on a server on the owner's own network.
    if (config.ENVIRONMENT !== 'local') return error('guests_not_allowed', 403);
    identity = { id: `guest-${crypto.randomUUID()}`, name: body.data.guestName, photo: null };
  } else {
    identity = config.TELEGRAM_BOT_TOKEN
      ? await validateInitData(body.data.initData, config.TELEGRAM_BOT_TOKEN, now)
      : null;
    if (!identity) return error('not_signed_in', 401);
  }
  const token = await createSession(identity, sessionSecret(config), now);
  return Response.json({
    token,
    userId: identity.id,
    name: identity.name,
    // Invite links only work once the bot really runs.
    bot: config.TELEGRAM_BOT_TOKEN ? config.BOT_USERNAME : null,
    directLinks: await opensFromLinks(config),
  } satisfies SessionResponse);
}
