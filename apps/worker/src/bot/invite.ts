import type { Config } from '../config/env';

/** What every invite says, whether it comes from the lobby or from `/frontier` in a group. */

/** Raise the number when the picture changes, because Telegram remembers pictures by address. */
const PICTURE = { path: 'invite.jpg?v=1', width: 1280, height: 720 };

/**
 * A direct link opens the Mini App from any chat, and the room's code reaches it as `start_param`.
 * The other kind opens the bot's chat with a Start button, and the bot answers with the room.
 */
export const inviteLink = (bot: string, code: string, direct: boolean) =>
  `https://t.me/${bot}?${direct ? 'startapp' : 'start'}=${code}`;

export const inviteText = (name: string, code: string, duel = false) =>
  duel
    ? `${name} challenges you to a duel in Dark Frontier.\nRoom ${code}. The first to join takes the challenge, and everyone else can watch.`
    : `${name} opened a table in Dark Frontier.\nRoom ${code}. The first 7 sit down, and everyone else can watch.`;

/** Telegram fetches the picture itself, so there is none on a server it cannot reach. */
export function picture(config: Config): { url: string; width: number; height: number } | null {
  if (!config.APP_BASE_URL?.startsWith('https:')) return null;
  const { path, width, height } = PICTURE;
  return { url: new URL(path, config.APP_BASE_URL).href, width, height };
}
