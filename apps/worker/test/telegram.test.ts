import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '../src/auth/session';
import { forgetMainApp } from '../src/bot/main-app';
import worker from '../src/index';

/** Telegram's side: whether the owner has set the Main Mini App, and its answer to an invite. */
const telegram = (mainApp: boolean, invite?: () => Response) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation((to) => {
    const url = to instanceof Request ? to.url : String(to);
    if (url.endsWith('/getMe'))
      return Promise.resolve(Response.json({ ok: true, result: { has_main_web_app: mainApp } }));
    if (!invite) throw new Error('No other call was expected');
    return Promise.resolve().then(invite);
  });
beforeEach(forgetMainApp);
afterEach(() => {
  vi.restoreAllMocks();
});

const SECRET = 'made-up-webhook-secret-for-tests';
const configured = {
  ...env,
  TELEGRAM_WEBHOOK_SECRET: SECRET,
  TELEGRAM_BOT_TOKEN: '12345:made-up-token-for-tests',
  APP_BASE_URL: 'https://game.example.com/',
};

interface Reply {
  method: string;
  chat_id: number;
  text?: string;
  photo?: string;
  caption?: string;
  reply_markup: { inline_keyboard: { text: string; url?: string; web_app?: { url: string } }[][] };
}

const post = (body: unknown, secret: string | null = SECRET) =>
  worker.fetch(
    new Request<unknown, IncomingRequestCfProperties>('https://example.com/api/telegram', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: secret ? { 'x-telegram-bot-api-secret-token': secret } : {},
    }),
    configured,
  );

const from = { id: 42, is_bot: false, first_name: 'Ada' };
const message = (text: string, type = 'supergroup') => ({
  update_id: 1,
  message: { message_id: 5, from, chat: { id: -100, type }, date: 1, text },
});
const ask = async (text: string, type?: string) => {
  const response = await post(message(text, type));
  expect(response.status).toBe(200);
  const body = await response.text();
  return body ? (JSON.parse(body) as Reply) : null;
};

describe('the bot', () => {
  it('hides from anyone but Telegram', async () => {
    expect((await post(message('/frontier'), null)).status).toBe(404);
    expect((await post(message('/frontier'), `${SECRET}x`)).status).toBe(404);
  });

  it('opens a table for a group, with the sender as host', async () => {
    telegram(true);
    const reply = await ask('/frontier@bangerGame_bot');
    expect(reply).toMatchObject({ method: 'sendPhoto', chat_id: -100 });
    expect(reply?.photo).toMatch(/^https:\/\/game\.example\.com\/invite\.jpg/);
    expect(reply?.caption).toContain('Ada opened a table');
    const link = reply?.reply_markup.inline_keyboard[0]?.[0]?.url ?? '';
    const code = /^https:\/\/t\.me\/bangerGame_bot\?startapp=(\w{4})$/.exec(link)?.[1] ?? '';
    expect(await env.ROOMS.getByName(code).exists()).toBe(true);
  });

  it('welcomes people in a private chat with a button that opens the game', async () => {
    const reply = await ask('/start', 'private');
    expect(reply?.reply_markup.inline_keyboard[0]?.[0]?.web_app?.url).toBe(configured.APP_BASE_URL);
  });

  it('sends people to its own chat while links cannot open the game', async () => {
    telegram(false);
    const reply = await ask('/frontier');
    const link = reply?.reply_markup.inline_keyboard[0]?.[0]?.url ?? '';
    const code = /^https:\/\/t\.me\/bangerGame_bot\?start=(\w{4})$/.exec(link)?.[1] ?? '';

    // Pressing Start there sends the code, and the answer opens that very room.
    const answer = await ask(`/start ${code}`, 'private');
    expect(answer?.text).toContain(code);
    expect(answer?.reply_markup.inline_keyboard[0]?.[0]?.web_app?.url).toBe(
      `https://game.example.com/?room=${code}`,
    );
  });

  it('says so when the table of an invite has closed', async () => {
    const reply = await ask('/start ZZZX', 'private');
    expect(reply?.text).toContain('has closed');
    expect(reply?.reply_markup.inline_keyboard[0]?.[0]?.web_app?.url).toBe(configured.APP_BASE_URL);
  });

  it('stays quiet about everything else', async () => {
    expect(await ask('hello there')).toBeNull();
    expect(await ask('/start')).toBeNull();
    expect(await ask('/frontier@another_bot')).toBeNull();
    expect((await post({ update_id: 2, edited_message: {} })).status).toBe(200);
    expect((await post('nonsense')).status).toBe(200);
  });
});

describe('an invite from the lobby', () => {
  const inviteFrom = async (id: string, code: string) => {
    const identity = { id, name: 'Ada', photo: null };
    const token = await createSession(identity, 'local-development-only', Date.now() / 1000);
    return worker.fetch(
      new Request<unknown, IncomingRequestCfProperties>(
        `https://example.com/api/rooms/${code}/invite`,
        { method: 'POST', headers: { authorization: `Bearer ${token}` } },
      ),
      configured,
    );
  };
  const openRoom = async (code: string) => {
    await env.ROOMS.getByName(code).open(code, { id: 'tg-42', name: 'Ada', photo: null });
  };

  it('calls the invite to a duel a challenge', async () => {
    await env.ROOMS.getByName('DUEK').open('DUEK', { id: 'tg-42', name: 'Ada', photo: null }, 2);
    const calls = telegram(true, () => Response.json({ ok: true, result: { id: 'prepared-2' } }));
    await inviteFrom('tg-42', 'DUEK');
    const body = calls.mock.calls[1]?.[1]?.body as string;
    expect(body).toContain('Ada challenges you to a duel');
    expect(body).toContain('Accept the duel');
    expect(body).toContain('https://t.me/bangerGame_bot?startapp=DUEK');
  });

  it('prepares a picture with a button that opens this room', async () => {
    await openRoom('ABCD');
    const calls = telegram(true, () => Response.json({ ok: true, result: { id: 'prepared-1' } }));
    const response = await inviteFrom('tg-42', 'ABCD');
    expect(await response.json()).toEqual({ id: 'prepared-1' });
    const sent = JSON.parse(calls.mock.calls[1]?.[1]?.body as string) as unknown;
    expect(sent).toMatchObject({
      user_id: 42,
      allow_group_chats: true,
      result: {
        type: 'photo',
        reply_markup: {
          inline_keyboard: [[{ url: 'https://t.me/bangerGame_bot?startapp=ABCD' }]],
        },
      },
    });
  });

  it('fails without naming the token, so the app can send a plain link', async () => {
    await openRoom('ABCE');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    telegram(true, () => {
      throw new Error(`https://api.telegram.org/bot${configured.TELEGRAM_BOT_TOKEN}/`);
    });
    const response = await inviteFrom('tg-42', 'ABCE');
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'no_invite' });
    expect(JSON.stringify(log.mock.calls)).not.toContain(configured.TELEGRAM_BOT_TOKEN);
  });

  it('refuses unknown rooms and people from outside Telegram', async () => {
    await openRoom('ABCF');
    expect((await inviteFrom('tg-42', 'ZZZY')).status).toBe(404);
    expect((await inviteFrom('guest-1', 'ABCF')).status).toBe(503);
  });
});
