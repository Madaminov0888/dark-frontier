import { z } from 'zod';
import { MAX_NAME_LENGTH, photoSchema, type Person } from '@dark-frontier/shared-contracts';
import { hmac, sameBytes } from './hmac';

const MAX_AGE_SECONDS = 24 * 60 * 60;

export const telegramUserSchema = z.object({
  id: z.int().positive(),
  first_name: z.string(),
  username: z.string().optional(),
  // Missing when the person's privacy settings hide it. A strange value only loses the photo.
  photo_url: photoSchema.optional().catch(undefined),
});

/** Who somebody is, as Telegram or a guest session vouches for it. */
export type Identity = Person;

export function identityOf(user: z.infer<typeof telegramUserSchema>): Identity {
  const name = user.first_name.trim().slice(0, MAX_NAME_LENGTH);
  return {
    id: `tg-${String(user.id)}`,
    name: name || (user.username ?? 'Stranger'),
    photo: user.photo_url ?? null,
  };
}

/**
 * Checks the launch data Telegram gives a Mini App, as described at
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app.
 * Returns `null` when it was not signed for this bot, or is more than a day old.
 */
export async function validateInitData(
  initData: string,
  botToken: string,
  nowSeconds: number,
): Promise<Identity | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const text = [...params]
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
  const encoder = new TextEncoder();
  const key = await hmac(encoder.encode('WebAppData'), botToken);
  const expected = new Uint8Array(await hmac(key, text));
  const given = Uint8Array.from(hash.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  if (!sameBytes(expected, given)) return null;

  const age = nowSeconds - Number(params.get('auth_date'));
  if (!(age >= -60 && age <= MAX_AGE_SECONDS)) return null;
  const user = telegramUserSchema.safeParse(parseJson(params.get('user')));
  return user.success ? identityOf(user.data) : null;
}

function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}
