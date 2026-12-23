import { DUEL_PLAYERS, roomCodeSchema } from '@dark-frontier/shared-contracts';
import { z } from 'zod';
import { inviteLink, inviteText, picture } from '../bot/invite';
import type { Config } from '../config/env';
import { identify } from './rooms';

const error = (code: string, status: number) => Response.json({ error: code }, { status });

const preparedSchema = z.object({ ok: z.literal(true), result: z.object({ id: z.string() }) });

/**
 * Prepares a message with a picture and a join button, for the person to send to a chat they choose.
 * Telegram gives it an id, and only the person it was prepared for can send it.
 */
export async function prepareInvite(
  request: Request,
  code: string,
  env: Env,
  config: Config,
): Promise<Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const user = await identify(token, config);
  if (!user) return error('not_signed_in', 401);
  const seats = roomCodeSchema.safeParse(code).success
    ? await env.ROOMS.getByName(code).seats()
    : null;
  if (seats === null) return error('no_room', 404);
  const duel = seats === DUEL_PLAYERS;
  const userId = /^tg-(\d+)$/.exec(user.id)?.[1];
  const image = picture(config);
  if (!userId || !image || !config.TELEGRAM_BOT_TOKEN) return error('no_invite', 503);

  const answer = await fetch(
    `https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/savePreparedInlineMessage`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        user_id: Number(userId),
        result: {
          type: 'photo',
          id: code,
          photo_url: image.url,
          thumbnail_url: image.url,
          photo_width: image.width,
          photo_height: image.height,
          caption: inviteText(user.name, code, duel),
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: duel ? 'Accept the duel' : 'Join the table',
                  url: inviteLink(config.BOT_USERNAME, code),
                },
              ],
            ],
          },
        },
        allow_user_chats: true,
        allow_group_chats: true,
      }),
    },
  )
    .then((response) => response.json())
    // The error of a failed call can hold the address, and with it the token, so it is dropped.
    .catch(() => null);
  const prepared = preparedSchema.safeParse(answer);
  if (!prepared.success) {
    const reason = z.object({ description: z.string() }).safeParse(answer);
    console.error('Telegram did not prepare an invite:', reason.data?.description ?? 'no answer');
    return error('no_invite', 502);
  }
  return Response.json({ id: prepared.data.result.id });
}
