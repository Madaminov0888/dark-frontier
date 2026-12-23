# Architecture

The full target design is in section 7 of the [specification](PROJECT_SPEC.md). This page says what
exists now and which boundaries to keep.

## What exists

```text
Browser -> Cloudflare Worker
             /api/session           -> checks who is asking, returns a session
             /api/rooms             -> opens a room
             /api/rooms/CODE/socket -> the room's Durable Object, over a WebSocket
             everything else        -> the built Mini App
```

One Worker serves both the app and the API, so they share an origin and need no CORS setup. In
development, Vite serves the app and forwards `/api` to the local Worker.

Every change in a room sends each player a full snapshot of what that player may see, plus the events
since the last one. Reconnecting needs nothing special, because the first snapshot has everything.
A room is deleted after 2 hours without activity.

Not built yet: a database and match history. The bot answers on `POST /api/telegram`.

## Boundaries

| Rule                                                        | How it is kept                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------- |
| Game packages do not import UI, Telegram or Cloudflare code | ESLint fails on those imports                              |
| React owns the page, PixiJS owns the inside of one box      | `Table.tsx` calls `mountTableScene`, nothing else          |
| Data crossing the network has one definition                | Zod schemas in `shared-contracts`, types derived from them |
| Bad configuration stops requests                            | `parseConfig` runs first and names what is missing         |

PixiJS loads as a separate download, so menus do not wait for it.

`shared-contracts` holds every message in both directions.

## Packages have no build step

Packages export their TypeScript source, and Vite or Wrangler bundles it into each app. There is
nothing to rebuild when a package changes.
