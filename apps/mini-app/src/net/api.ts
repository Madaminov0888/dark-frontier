import {
  apiErrorSchema,
  inviteResponseSchema,
  roomResponseSchema,
  sessionResponseSchema,
  type SessionRequest,
  type SessionResponse,
} from '@dark-frontier/shared-contracts';
import type { z } from 'zod';
import { recall, remember } from './storage';
import { telegram } from './telegram';

export class ApiError extends Error {
  override readonly name = 'ApiError';
  constructor(readonly code: string) {
    super(code);
  }
}

async function call<T extends z.ZodType>(
  schema: T,
  path: string,
  init?: RequestInit,
): Promise<z.output<T>> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError('offline');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = apiErrorSchema.safeParse(body);
    throw new ApiError(failure.success ? failure.data.error : 'internal_error');
  }
  return schema.parse(body);
}

let session: SessionResponse | null = null;

function storedSession(): SessionResponse | null {
  const stored = sessionResponseSchema.safeParse(JSON.parse(recall('session') ?? 'null'));
  return stored.success ? stored.data : null;
}

/** Inside Telegram this needs nothing from the person. Elsewhere they must have given a name. */
export async function signIn(guestName?: string): Promise<SessionResponse | null> {
  const launch = telegram()?.initData;
  let request: SessionRequest;
  if (launch) {
    if (session) return session;
    request = { initData: launch };
  } else {
    session ??= storedSession();
    if (session && (!guestName || guestName === session.name)) return session;
    if (!guestName) return null;
    request = { guestName };
  }
  session = await call(sessionResponseSchema, '/session', {
    method: 'POST',
    body: JSON.stringify(request),
  });
  if (!launch) remember('session', JSON.stringify(session));
  return session;
}

export function forgetSession(): void {
  session = null;
  remember('session', null);
}

export async function createRoom(token: string, duel: boolean): Promise<string> {
  const { code } = await call(roomResponseSchema, '/rooms', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({ duel }),
  });
  return code;
}

/** Lets the person send this room's invite to a chat. Returns `false` outside Telegram. */
export async function sendInvite(code: string, duel: boolean): Promise<boolean> {
  const app = telegram();
  if (!app) return false;
  if (session && app.shareMessage && app.isVersionAtLeast('8.0')) {
    try {
      const { id } = await call(inviteResponseSchema, `/rooms/${code}/invite`, {
        method: 'POST',
        headers: { authorization: `Bearer ${session.token}` },
      });
      app.shareMessage(id);
      return true;
    } catch {
      // The plain link below always works, only without the picture.
    }
  }
  const link = inviteLink(code);
  if (!link) return false;
  const text = duel
    ? `I challenge you to a duel in Dark Frontier. Room ${code}.`
    : `Join my table in Dark Frontier. Room ${code}.`;
  app.openTelegramLink(
    `https://t.me/share/url?${new URLSearchParams({ url: link, text }).toString()}`,
  );
  return true;
}

/** Opens this room for whoever taps it, or `null` when only the code can be passed on. */
export function inviteLink(code: string): string | null {
  if (!telegram()) return `${location.origin}/?room=${code}`;
  // Inside Telegram the page address would open outside of it, without the person's name.
  if (!session?.bot) return null;
  return `https://t.me/${session.bot}?${session.directLinks ? 'startapp' : 'start'}=${code}`;
}

export const findRoom = (code: string) =>
  call(roomResponseSchema, `/rooms/${encodeURIComponent(code)}`);
