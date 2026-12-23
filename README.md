# Dark Frontier

A private multiplayer card game for a group of friends, played as a Telegram Mini App and drawn like
a dark Western graphic novel.

**Status:** a playable beta. 4 to 7 people, or computer players, play the full base game in one room.
It is free, with nothing to buy, and must stay so (see entry 8 in the decisions).

## Play it with friends on the same Wi-Fi

```sh
pnpm install
pnpm play
```

Leave it running. On each phone, open `http://YOUR-COMPUTER:8787`, with your computer's Wi-Fi address
in place of `YOUR-COMPUTER`. On a Mac, `ipconfig getifaddr en0` shows it. One person opens a room and
the others join with its code. Add computer players in the lobby if there are fewer than 4 of you.

## Develop

You need Node.js 22.19 or newer (24 recommended) and [pnpm](https://pnpm.io/installation).

```sh
pnpm install
pnpm build
pnpm dev
```

Open http://localhost:5173. The API runs beside it on port 8787, and no Cloudflare or Telegram
account is needed. To set optional local values, copy `apps/worker/.env.example` to
`apps/worker/.env`.

## Checks

| Command               | What it does                                                          |
| --------------------- | --------------------------------------------------------------------- |
| `pnpm check`          | Formatting, lint, types, build and unit tests                         |
| `pnpm test:e2e`       | Opens the built app in a phone-sized browser (run `pnpm build` first) |
| `pnpm build:practice` | A practice-only build in `apps/mini-app/dist-practice`                |
| `pnpm format`         | Fixes formatting                                                      |

The first browser test run needs `pnpm exec playwright install chromium`. GitHub runs all of these on
every pull request.

## Layout

| Folder                      | What belongs there                                         |
| --------------------------- | ---------------------------------------------------------- |
| `apps/mini-app`             | The React app, with PixiJS kept inside `src/game-renderer` |
| `apps/worker`               | The Cloudflare Worker: sign-in, game rooms and the bot     |
| `packages/game-domain`      | Pure game logic with no UI, Telegram or Cloudflare imports |
| `packages/game-content`     | The base set and expansions, as data                       |
| `packages/game-room`        | One room: lobby, clocks and computer players               |
| `packages/shared-contracts` | Schemas for everything sent between the app and the Worker |
| `docs`                      | The documents below                                        |

## Documents

- [Project specification](docs/PROJECT_SPEC.md)
- [Suggested phase order](docs/ROADMAP.md): read this before starting Phase 2
- [Architecture](docs/ARCHITECTURE.md)
- [Game engine](docs/GAME_ENGINE.md)
- [Assets](docs/ASSETS.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Decisions](docs/DECISIONS.md)
