import {
  DUEL_PLAYERS,
  ROOM_CODE_LETTERS,
  roomCodeSchema,
  roomRequestSchema,
  SOCKET_PROTOCOL,
} from '@dark-frontier/shared-contracts';
import { readSession } from '../auth/session';
import type { Identity } from '../auth/telegram';
import { sessionSecret, type Config } from '../config/env';

const error = (code: string, status: number) => Response.json({ error: code }, { status });

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(bytes, (n) => ROOM_CODE_LETTERS[n % ROOM_CODE_LETTERS.length]).join('');
}

export const identify = (token: string, config: Config) =>
  readSession(token, sessionSecret(config), Date.now() / 1000);

/** Returns the new room's code, or `null` when every code it tried was taken. */
export async function newRoom(host: Identity, env: Env, seats?: number): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    if (await env.ROOMS.getByName(code).open(code, host, seats)) return code;
  }
  return null;
}

export async function createRoom(request: Request, env: Env, config: Config): Promise<Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const user = await identify(token, config);
  if (!user) return error('not_signed_in', 401);
  const wish = roomRequestSchema.safeParse(await request.json().catch(() => ({ duel: false })));
  if (!wish.success) return error('bad_request', 400);
  const code = await newRoom(user, env, wish.data.duel ? DUEL_PLAYERS : undefined);
  return code ? Response.json({ code }) : error('try_again', 503);
}

/** Lets the app say "no such room" before it opens a socket, which cannot report a reason. */
export async function findRoom(code: string, env: Env): Promise<Response> {
  if (!roomCodeSchema.safeParse(code).success || !(await env.ROOMS.getByName(code).exists()))
    return error('no_room', 404);
  return Response.json({ code });
}

export async function openSocket(
  request: Request,
  code: string,
  env: Env,
  config: Config,
): Promise<Response> {
  if (request.headers.get('upgrade') !== 'websocket') return error('not_a_socket', 426);
  if (!roomCodeSchema.safeParse(code).success) return error('no_room', 404);
  const [protocol, token = ''] = (request.headers.get('sec-websocket-protocol') ?? '')
    .split(',')
    .map((part) => part.trim());
  const user = protocol === SOCKET_PROTOCOL ? await identify(token, config) : null;
  if (!user) return error('not_signed_in', 401);
  return env.ROOMS.getByName(code).fetch('https://room/', {
    headers: {
      upgrade: 'websocket',
      'x-user': encodeURIComponent(JSON.stringify(user)),
    },
  });
}
