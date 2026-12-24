import { roomCodeSchema } from '@dark-frontier/shared-contracts';
import { z } from 'zod';
import { sameBytes } from '../auth/hmac';
import { identityOf, telegramUserSchema } from '../auth/telegram';
import type { Config } from '../config/env';
import { inviteLink, inviteText, picture } from '../bot/invite';
import { opensFromLinks } from '../bot/main-app';
import { newRoom } from './rooms';

/** The parts of an update the bot reads. See https://core.telegram.org/bots/api#update. */
const updateSchema = z.object({
  message: z
    .object({
      message_thread_id: z.int().optional(),
      is_topic_message: z.boolean().optional(),
      from: telegramUserSchema.extend({ is_bot: z.boolean() }).optional(),
      chat: z.object({
        id: z.int(),
        type: z.enum(['private', 'group', 'supergroup', 'channel']),
      }),
      text: z.string().optional(),
    })
    .optional(),
});
type Message = NonNullable<z.infer<typeof updateSchema>['message']>;

const nothing = () => new Response(null, { status: 200 });

/**
 * Answers Telegram's calls. The answer travels back in the response itself. The bot's token is only
 * used to ask which kind of invite link works.
 */
export async function telegramWebhook(
  request: Request,
  env: Env,
  config: Config,
): Promise<Response> {
  const secret = config.TELEGRAM_WEBHOOK_SECRET;
  const given = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  const bytes = (text: string) => new TextEncoder().encode(text);
  if (!secret || !sameBytes(bytes(secret), bytes(given)))
    return Response.json({ error: 'not_found' }, { status: 404 });

  const update = updateSchema.safeParse(await request.json().catch(() => null));
  const message = update.success ? update.data.message : undefined;
  // Telegram repeats an update until it gets a 200, so unknown ones are accepted and ignored.
  if (!message?.from || message.from.is_bot) return nothing();

  const [, command, addressee, word] =
    /^\/(\w+)(?:@(\w+))?(?:\s+(\w+))?/.exec(message.text ?? '') ?? [];
  if (addressee && addressee.toLowerCase() !== config.BOT_USERNAME.toLowerCase()) return nothing();
  if (command === 'frontier') return announceRoom(message, message.from, env, config);
  if (message.chat.type === 'private' && command)
    return command === 'start' && word
      ? showRoom(message, word, env, config)
      : welcome(message, config);
  return nothing();
}

/** Opens a room with the sender as its host, and posts one button that everyone can tap. */
async function announceRoom(
  message: Message,
  from: z.infer<typeof telegramUserSchema>,
  env: Env,
  config: Config,
): Promise<Response> {
  const host = identityOf(from);
  const code = await newRoom(host, env);
  if (!code) return say(message, 'I couldn’t open a room just now. Please try again.');
  const direct = await opensFromLinks(config);
  const button = { text: 'Join the table', url: inviteLink(config.BOT_USERNAME, code, direct) };
  return say(message, inviteText(host.name, code), button, picture(config)?.url);
}

/** Somebody followed an invite into the bot's chat and pressed Start. */
async function showRoom(
  message: Message,
  code: string,
  env: Env,
  config: Config,
): Promise<Response> {
  if (!config.APP_BASE_URL?.startsWith('https:') || !roomCodeSchema.safeParse(code).success)
    return welcome(message, config);
  if (!(await env.ROOMS.getByName(code).exists()))
    return say(message, `Table ${code} has closed. Ask your friend for a new invite.`, {
      text: 'Open the game',
      web_app: { url: config.APP_BASE_URL },
    });
  const url = new URL(config.APP_BASE_URL);
  url.searchParams.set('room', code);
  return say(message, `Your seat at table ${code} is waiting.`, {
    text: 'Join the table',
    web_app: { url: url.href },
  });
}

function welcome(message: Message, config: Config): Response {
  const text =
    'Welcome to Dark Frontier, a Wild West card game for 4 to 7 friends.\n\n' +
    'Open the game here, or add me to your group and send /frontier there to open a table for everyone.';
  // Buttons that open a Mini App directly are only allowed in private chats, and only over https.
  return config.APP_BASE_URL?.startsWith('https:')
    ? say(message, text, { text: 'Open the game', web_app: { url: config.APP_BASE_URL } })
    : say(message, text);
}

function say(message: Message, text: string, button?: object, photo?: string): Response {
  return Response.json({
    ...(photo ? { method: 'sendPhoto', photo, caption: text } : { method: 'sendMessage', text }),
    chat_id: message.chat.id,
    ...(message.is_topic_message && { message_thread_id: message.message_thread_id }),
    ...(button && { reply_markup: { inline_keyboard: [[button]] } }),
  });
}
