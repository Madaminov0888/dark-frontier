import { ConfigError, parseConfig } from './config/env';
import { health } from './routes/health';
import { prepareInvite } from './routes/invite';
import { createRoom, findRoom, openSocket } from './routes/rooms';
import { openSession } from './routes/session';
import { telegramWebhook } from './routes/telegram';

export { GameRoom } from './rooms/game-room';

export default {
  async fetch(request, env) {
    try {
      const config = parseConfig(env);
      const { pathname } = new URL(request.url);
      const route = `${request.method} ${pathname}`;

      if (route === 'GET /api/health') return await health(config);
      if (route === 'POST /api/session') return await openSession(request, config);
      if (route === 'POST /api/rooms') return await createRoom(request, env, config);
      if (route === 'POST /api/telegram') return await telegramWebhook(request, env, config);
      const invite = /^POST \/api\/rooms\/([^/]+)\/invite$/.exec(route);
      if (invite?.[1]) return await prepareInvite(request, invite[1], env, config);
      const room = /^GET \/api\/rooms\/([^/]+)(\/socket)?$/.exec(route);
      if (room?.[1])
        return room[2]
          ? await openSocket(request, room[1], env, config)
          : await findRoom(room[1], env);

      return Response.json({ error: 'not_found' }, { status: 404 });
    } catch (error) {
      console.error(error instanceof ConfigError ? error.message : error);
      return Response.json({ error: 'internal_error' }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
