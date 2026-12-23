import { describe, expect, it } from 'vitest';
import { hmac } from '../src/auth/hmac';
import { createSession, readSession } from '../src/auth/session';
import { validateInitData } from '../src/auth/telegram';

const BOT_TOKEN = '12345:made-up-token-for-tests';
const NOW = 1_800_000_000;

/** Signs launch data the way Telegram does, with a made-up bot token. */
async function signed(fields: Record<string, string>): Promise<string> {
  const text = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
  const key = await hmac(new TextEncoder().encode('WebAppData'), BOT_TOKEN);
  const hash = [...new Uint8Array(await hmac(key, text))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const fields = {
  auth_date: String(NOW - 60),
  query_id: 'AAE',
  user: JSON.stringify({ id: 42, first_name: 'Ada', username: 'ada' }),
};

describe('validateInitData', () => {
  it('accepts data signed for this bot', async () => {
    const identity = await validateInitData(await signed(fields), BOT_TOKEN, NOW);
    expect(identity).toEqual({ id: 'tg-42', name: 'Ada', photo: null });
  });

  it('keeps the profile photo only when it is a safe address', async () => {
    const photoFrom = async (photo_url: string) => {
      const user = JSON.stringify({ id: 42, first_name: 'Ada', photo_url });
      return (await validateInitData(await signed({ ...fields, user }), BOT_TOKEN, NOW))?.photo;
    };
    const photo = 'https://t.me/i/userpic/320/ada.svg';
    expect(await photoFrom(photo)).toBe(photo);
    expect(await photoFrom('javascript:alert(1)')).toBeNull();
    expect(await photoFrom('http://example.com/a.jpg')).toBeNull();
  });

  it('refuses changed, foreign, old and unsigned data', async () => {
    const good = await signed(fields);
    expect(await validateInitData(good.replace('42', '43'), BOT_TOKEN, NOW)).toBeNull();
    expect(await validateInitData(good, '999:another-bot', NOW)).toBeNull();
    expect(await validateInitData(good, BOT_TOKEN, NOW + 2 * 86_400)).toBeNull();
    expect(await validateInitData('user=%7B%7D', BOT_TOKEN, NOW)).toBeNull();
  });
});

describe('sessions', () => {
  const identity = { id: 'tg-42', name: 'Ада 🤠', photo: 'https://t.me/i/userpic/320/ada.svg' };

  it('come back as they were made', async () => {
    const token = await createSession(identity, 'secret', NOW);
    expect(await readSession(token, 'secret', NOW)).toEqual(identity);
  });

  it('are refused when forged or expired', async () => {
    const token = await createSession(identity, 'secret', NOW);
    expect(await readSession(token, 'other', NOW)).toBeNull();
    expect(await readSession(`x${token}`, 'secret', NOW)).toBeNull();
    expect(await readSession(token, 'secret', NOW + 8 * 86_400)).toBeNull();
    expect(await readSession('', 'secret', NOW)).toBeNull();
  });
});
