# Dark Frontier
## Product Vision, Technical Architecture & Claude Code Development Specification

**Document status:** Initial project specification  
**Prepared:** 23 December 2026  
**Target platform:** Telegram Mini App + Telegram Bot  
**Initial audience:** Private group of friends / closed testing  
**Initial infrastructure budget:** Target $0/month, subject to provider quotas and external costs  
**Working visual direction:** Dark Western Graphic Novel  
**Primary implementation partner:** Claude Code

> **Repository copy.** The owner chose original names, text and art on 23 December 2026, so the
> published game's name was removed from this copy and the group command is written as
> `/frontier` (a working name). Nothing else was changed.

---

## 1. Project overview

Build a polished multiplayer digital board-game experience launched through Telegram. The product combines:

- A Telegram bot for commands, group integration, invitations, and notifications.
- A Telegram Mini App as the primary game client.
- A real-time multiplayer game service.
- A configurable game-edition system supporting a base ruleset and optional expansion packs.
- Private rooms, lobbies, text communication, and a path to voice-chat integration.
- A distinctive dark Western comic-book visual identity with illustrated environments, characters, cards, and animations.

The initial release is intended for a small private group. The first milestone is a playable, visually polished base-game experience. Expansion support should be designed into the architecture from the beginning, even if expansion content is added later.

### 1.1 Product positioning

This should feel like a small online board-game club inside Telegram, not a basic bot with inline buttons.

Players should be able to:
1. Open the Mini App from Telegram.
2. Browse game editions.
3. Create or join a private room.
4. Configure the game and enabled expansions.
5. Wait in a social lobby.
6. Play a synchronized multiplayer match.
7. Communicate through lobby chat and, where supported, a Telegram group voice-chat link.
8. Review match results and player statistics.

### 1.2 Important scope and rights note

The project currently intends to use the mechanics of an existing published card game as a private prototype/testing target. This document does **not** reproduce official card text, rulebook passages, artwork, or expansion content.

Private testing does not automatically grant intellectual-property permission. Before distributing the app or using official names, art, card designs, rules text, or expansion content beyond permitted use, confirm the applicable rights with the rights holder or obtain legal advice. Keep the engine and content-pack system generic so authorized or original content can be substituted.

Claude must not scrape, copy, or recreate copyrighted card artwork or rulebook text from unofficial sources. Use content supplied by the project owner and ensure it is lawfully available for the intended use.

---

## 2. Product principles

These principles should guide every implementation decision.

### 2.1 Visual quality is a core feature

The application must not look like a generic web dashboard. Its visual identity should resemble an animated dark Western graphic novel.

### 2.2 Multiplayer correctness before visual tricks

The server is authoritative. Clients display the game and submit player actions; clients do not decide whether an action is legal or reveal hidden information.

### 2.3 Data-driven game content

Base rules and expansions should be represented as modular content/configuration, not scattered throughout UI components or hardcoded into unrelated server functions.

### 2.4 Private-first, scalable architecture

The initial deployment should be inexpensive and simple. Avoid premature microservices, Kubernetes, paid databases, or a separate always-on server unless a measured requirement justifies one.

### 2.5 Telegram-native, not Telegram-dependent

Telegram provides identity, launch, invitations, group context, and communication links. The game engine should remain independent of Telegram-specific UI details.

### 2.6 Claude-friendly codebase

Use clear module boundaries, strict TypeScript types, small implementation tasks, automated tests, and concise project documentation. Claude should be able to work on one subsystem without rewriting the entire application.

---

## 3. Visual direction — Dark Western Graphic Novel

The user-provided reference image is the primary art-direction reference:

- A lone, mysterious Western character viewed from behind.
- A dusty frontier settlement.
- A dramatic red-to-orange sunset.
- Deep shadows and muted earth tones.
- Hand-drawn comic contours and textured shading.
- A slightly ominous, cinematic atmosphere.

The target is **dark comic-book illustration**, not colorful cartoon art, photorealism, or pixel art.

### 3.1 Art direction rules

**Linework**
- Strong, visible ink contours.
- Slightly imperfect hand-drawn edges.
- Controlled line-weight variation.
- Avoid overly clean vector-like outlines.

**Color**
- Charcoal, dark brown, burgundy, rust, burnt orange, dusty beige.
- Saturated red-orange sunset accents used selectively.
- Avoid bright candy colors and glossy gradients.

**Texture**
- Paper grain, print noise, halftone shading, scratches, faded ink.
- Aged wood, worn paper, dusty surfaces.
- Textures should be subtle enough to preserve UI readability.

**Lighting**
- Dramatic silhouettes.
- Strong directional sunset or lantern lighting.
- Dark foregrounds with warm highlights.
- Avoid uniformly lit scenes.

**Composition**
- Cinematic wide backgrounds for menu and lobby.
- Portrait compositions for characters.
- Isolated transparent illustrations for UI objects where possible.
- Leave negative space behind titles and buttons.

### 3.2 Suggested palette

| Token | Hex | Usage |
|---|---|---|
| `coal` | `#241B1B` | Main dark background |
| `dark-rust` | `#492522` | Panels and surfaces |
| `blood-red` | `#8C3029` | Primary accent |
| `sunset` | `#C65B35` | Warm highlight |
| `dust` | `#D1A477` | Text and paper |
| `aged-paper` | `#B99A78` | Secondary surfaces |
| `muted-ink` | `#6C5146` | Borders and muted text |

Use CSS variables/design tokens. Do not hardcode these values repeatedly across components.

### 3.3 Typography

Use a readable UI typeface for body text and a distinctive display typeface for headings. The display font may be condensed or Western-inspired, but must remain legible at small mobile sizes.

Possible sources:
- Google Fonts: https://fonts.google.com/
- Fontsource: https://fontsource.org/

Check the specific font license before bundling it.

### 3.4 Animation principles

The interface should feel illustrated and tactile:
- Cards move with slight rotation and easing.
- Panels can transition like pages or paper layers.
- Character idle motion should be subtle.
- Dust and ambient particles should be lightweight.
- Effects should use hand-drawn frames or sprite sequences where possible.
- Avoid excessive motion that obscures game information or harms mobile performance.
- Respect reduced-motion preferences.

Animations must never delay critical game state updates. Server state changes first; the client animates the already-confirmed result.

---

## 4. Product experience and navigation

### 4.1 Main menu

The home screen should establish the atmosphere immediately.

Suggested composition:
- Full-width illustrated frontier-town background.
- Dark gradient or shadow overlay for text contrast.
- Project logo/title.
- Short atmospheric subtitle.
- Primary `Play` action.
- Secondary navigation: Friends, Profile, Match History, Settings.

The menu should feel like entering a frontier town.

### 4.2 Edition selection

Each edition or content configuration should be represented by a large illustrated tile/card with:
- Title.
- Dedicated background illustration.
- Short description.
- Base/expansion indicators.
- Compatibility or player-count information where applicable.
- A clear selection state.

Initial options:
- Base game.
- Base game plus one or more selected expansions.
- Custom configuration.

Do not assume all expansions can be combined. The game-content registry must define compatibility and dependencies.

### 4.3 Expansion selection

The host should be able to toggle compatible expansion packs before creating the room.

The selection UI should:
- Show available content packs.
- Explain the selected pack in original, concise project-authored wording.
- Show whether a pack is enabled.
- Show dependency/compatibility warnings.
- Prevent invalid combinations.
- Save a reusable room preset in a later milestone.

A room must store an immutable snapshot of the chosen ruleset/content-pack versions. If an expansion is updated later, an already-running match must not silently change.

### 4.4 Lobby

The lobby is a social waiting room styled as a Western saloon.

Required features:
- Room title and short room code.
- Public/private setting; private rooms are the initial default.
- Host indicator.
- Player list and ready status.
- Selected edition and expansion summary.
- Host controls.
- Start-game action, enabled only when requirements are satisfied.
- Invite/share action.
- Text chat.
- Optional voice-chat link/button when a valid group association and supported call link exist.
- Clear leave-room action.

A lobby should be associated with a game room, not be identical to a Telegram group. Multiple game rooms may exist in the same Telegram group.

### 4.5 Game room

The game screen should be optimized for mobile portrait layouts first, while remaining usable on larger screens.

Suggested areas:
1. Top status: turn, round, game phase, timer if enabled.
2. Main table: central game area and active visual effects.
3. Player areas: character portrait, public status, health/status representation, visible equipment or public information.
4. Hand area: current player's private cards/actions.
5. Action controls: context-sensitive and accessible.
6. Communication: collapsible chat and optional voice status.
7. History/event log: recent public actions.

Do not expose private player information in the shared game-state payload.

### 4.6 Results screen

After a match:
- Announce the result with a cinematic illustrated scene.
- Show the winning side/player according to the ruleset.
- Show a concise match summary.
- Provide `Play Again`, `Return to Lobby`, and `Home`.
- Persist match history only after the server confirms completion.

---

## 5. Telegram bot and group integration

### 5.1 Bot responsibilities

The bot should:
- Provide `/start` and `/help`.
- Launch the Mini App.
- Support a group command such as `/frontier`.
- Create or link a room to the originating Telegram group.
- Post a room summary with an `Open Game` button.
- Post a voice-chat button only when a usable call URL is configured.
- Send important room notifications.
- Avoid becoming the source of truth for game state.

### 5.2 Group-created room flow

Proposed flow:

1. A group member sends `/frontier`.
2. The bot receives the command in the group.
3. The bot creates a room linked to that Telegram chat.
4. The bot posts a room message containing:
   - Room name/code.
   - Game edition.
   - Player count.
   - `Open Game` Mini App button.
   - Optional `Join Voice Chat` button.
5. Players open the Mini App and join the associated room.
6. The lobby displays the Telegram group association and available voice link.
7. The host starts the match when ready.

The room ID and Telegram chat ID must be separate identifiers. Do not use a Telegram chat ID as the game-room primary key.

### 5.3 Telegram bot permissions

Use the minimum required permissions. The bot may need to be added to a group and configured to receive the intended command/update types. Do not request administrator rights unless a specific feature requires them.

For a simple `/frontier` command, avoid requesting broad group permissions.

### 5.4 Voice-chat integration — important limitation

A Telegram bot cannot simply join a group voice chat and act as an audio participant through the ordinary Bot API.

The initial implementation should therefore treat voice as a **link-out integration**, not embedded bot audio.

Recommended behavior:
- If the group has a public username, a Telegram group video/voice-chat deep link may be available using the supported `?videochat` form.
- For a private group, an administrator may need to provide or configure a valid group-call invite URL.
- If no valid call URL is available, show `Open Telegram Group` or a helpful instruction instead of a broken voice button.
- The group administrator or a human participant starts/manages the call.
- The bot itself does not claim to join, mute, unmute, or manage audio participants.

The Telegram deep-link documentation describes group voice/video-chat links. The invite-hash export flow is documented through Telegram's lower-level client API, not as a normal Bot API method that the bot can freely invoke. Verify current Telegram support before implementation.

### 5.5 Optional future embedded voice

If the project later needs voice inside the Mini App, evaluate a WebRTC provider such as LiveKit. Treat it as a separate feature with separate hosting, bandwidth, privacy, and cost considerations. Do not include it in the $0 MVP assumption.

LiveKit reference: https://livekit.io/

---

## 6. Recommended technology stack

### 6.1 Frontend

| Area | Choice | Reason |
|---|---|---|
| App framework | React + TypeScript | Component ecosystem and maintainability |
| Build tool | Vite | Fast development and static build |
| 2D rendering | PixiJS | Sprite-based 2D scene rendering |
| UI styling | CSS Modules or Tailwind (choose one) | Consistent responsive UI |
| UI motion | CSS transitions first; GSAP only where useful | Avoid unnecessary dependencies |
| Telegram integration | Telegram Mini Apps WebApp API | Native launch/context features |
| Validation | Zod | Runtime validation of API messages |
| Testing | Vitest + Playwright | Unit and browser tests |

PixiJS should render the actual game scene and high-performance 2D layers. React should manage menus, settings, lobby panels, chat UI, and other standard interface components.

Do not build the whole interface inside PixiJS.

### 6.2 Backend and hosting

Recommended initial stack:

| Area | Choice | Responsibility |
|---|---|---|
| Hosting/runtime | Cloudflare Workers | API and bot webhook |
| Static frontend | Workers Static Assets (or Pages if project setup favors it) | Serve Mini App build |
| Real-time rooms | Durable Objects with SQLite storage | One authoritative room actor per game |
| Persistent data | Cloudflare D1 | Users, profiles, room metadata, match history |
| Asset delivery | Static assets initially; R2 only if needed | Images/audio later |
| Deployment | Wrangler CLI + GitHub | Repeatable deployment |

Why this architecture:
- No always-on VM is required.
- Durable Objects are designed for coordinated state and WebSocket use cases.
- A room can be isolated into one Durable Object.
- Static assets can be served without invoking application logic for every asset request.
- TypeScript can be shared between client and backend.

### 6.3 Free-tier reality

The target is $0/month for a small private prototype, not a guarantee of unlimited free hosting.

As checked on 23 December 2026, Cloudflare's official pricing documentation lists:
- Workers Free: 100,000 requests per day.
- Static asset requests: free and unlimited under the documented Workers pricing.
- SQLite-backed Durable Objects are available on Free.
- Durable Objects Free allocation: 100,000 requests/day and 13,000 GB-seconds/day.
- SQLite-backed Durable Objects Free storage: 5 GB total account storage.
- Durable Objects Free plan supports up to 100 classes per account.
- Free-plan usage limits can stop requests or require an upgrade if exceeded.

Cloudflare's paid Workers plan starts at $5/month according to its current pricing page. Do not assume all usage is free just because a product has a Free plan.

D1 quotas and all provider limits must be checked again at deployment time. Set alerts and monitor usage.

**Important WebSocket cost/performance note:** use the Durable Objects WebSocket Hibernation API where appropriate. Design the room actor so it does not perform expensive work for every tiny message. Keep payloads small and send only the state changes each player is allowed to see.

### 6.4 Why not start with Django/Render?

Django is familiar and capable, but an always-on game room service introduces hosting and sleep/restart concerns on some free application hosts. For this project, using Workers + Durable Objects keeps the backend in the same TypeScript ecosystem as the frontend and avoids managing a separate server.

This is a project-specific choice, not a claim that Django is unsuitable. If the project later needs Python-specific libraries or a conventional server, the game domain layer should remain portable.

---

## 7. High-level architecture

```text
Telegram Client
    |
    | opens Mini App / sends bot commands
    v
Telegram Bot
    |
    | webhook updates
    v
Cloudflare Worker API  <------> Telegram Bot API
    |
    | validates Telegram initData
    | creates rooms / routes actions
    |
    +------------------------------+
    |                              |
    v                              v
Cloudflare D1                Durable Object namespace
                              |
                              +-- GameRoom(room-id-1)
                              |     - authoritative state
                              |     - WebSocket sessions
                              |     - turn/action validation
                              |     - room chat relay
                              |
                              +-- GameRoom(room-id-2)
                                    - independent match state

Mini App
    |
    +-- React UI
    +-- PixiJS game renderer
    +-- WebSocket client
    +-- Telegram WebApp SDK/API
```

### 7.1 Responsibilities

**Worker API**
- HTTP routing.
- Telegram webhook handling.
- Authentication.
- Room creation and discovery.
- Authorization checks.
- D1 queries.
- Durable Object lookup and message forwarding.
- Rate limiting and error handling.

**GameRoom Durable Object**
- One instance per room ID.
- Authoritative game state.
- Connected player sessions.
- Player join/leave/reconnect.
- Turn sequencing.
- Legal action validation.
- Private state filtering.
- Public event generation.
- Room chat relay (or a dedicated chat channel inside the room).
- Timers/alarms for turn deadlines if enabled.

**D1**
- Persistent user profiles.
- Telegram-to-internal user mapping.
- Room metadata.
- Match summaries.
- Statistics.
- Optional saved presets.

Do not use D1 as the high-frequency mutable game-state coordinator if the Durable Object already owns the room state.

---

## 8. Authentication and security

### 8.1 Telegram Mini App authentication

The client must send the raw Telegram `initData` to the backend. The backend must validate its signature using the bot token before trusting the user identity.

Never trust:
- A Telegram user ID supplied independently by the browser.
- A username sent in a normal JSON field.
- A room owner ID supplied by the client without authorization checks.
- Client-side claims that a player is allowed to perform an action.

Use a maintained Telegram Mini App init-data validation library compatible with Cloudflare Workers, or implement the official validation algorithm carefully with Web Crypto.

Reference:
- https://core.telegram.org/bots/webapps
- https://docs.telegram-mini-apps.com/packages/tma-js-init-data/validating

### 8.2 Session design

After validating initData:
- Create or retrieve the internal user.
- Issue a short-lived application session token or signed session.
- Bind the session to the Telegram user ID.
- Use secure expiration and refresh behavior.
- Never put the bot token in frontend code.
- Store secrets only as Worker secrets.

### 8.3 Authorization

Every game action must validate:
- The authenticated user belongs to the room.
- The room is active.
- It is the user's turn, where relevant.
- The action is legal under the active ruleset.
- The player is not attempting to access another player's private state.
- The action has not already been applied.

### 8.4 Anti-cheat and consistency

The server is authoritative. The client may animate optimistically only for harmless presentation, but must reconcile with the server response.

Use:
- Monotonically increasing room state versions.
- Action IDs for idempotency.
- Server-generated random values.
- Server-side shuffling and hidden information.
- Per-player state projections.
- Reconnect snapshots.
- Rate limits on room creation, chat, and actions.

Never send the full private game state to all clients and hide it only with CSS.

---

## 9. Game engine and expansion architecture

The game engine must be independent of React, PixiJS, Telegram, and Cloudflare-specific APIs.

Suggested conceptual structure:

```text
packages/
  game-domain/
    src/
      core/
      actions/
      events/
      state/
      validation/
      content/
      tests/

  game-content/
    src/
      base/
      expansions/
      manifests/

  shared-contracts/
    src/
      api/
      websocket/
      schemas/
```

### 9.1 Core concepts

- `GameDefinition`: describes a game family/ruleset.
- `ContentPack`: a base set or expansion.
- `ContentPackManifest`: metadata and compatibility information.
- `GameConfiguration`: selected packs and settings for a room.
- `GameState`: authoritative internal state.
- `PlayerView`: safe state projection for one player.
- `GameAction`: a player-requested action.
- `GameEvent`: a server-confirmed result.
- `GameReducer`: deterministic state transition logic where applicable.

### 9.2 Content pack manifest

Use a typed manifest concept similar to:

```ts
type ContentPackManifest = {
  id: string;
  version: string;
  displayName: string;
  description: string;
  category: "base" | "expansion";
  enabledByDefault?: boolean;
  requires?: string[];
  incompatibleWith?: string[];
  minPlayers?: number;
  maxPlayers?: number;
  assetNamespace: string;
};
```

This is a schema example, not a complete implementation.

The selected configuration should be validated before room creation. Store the exact pack IDs and versions in the room.

### 9.3 Expansion toggles

The game setup flow should:
1. Select a base game.
2. List compatible expansions.
3. Allow toggling each expansion.
4. Resolve dependencies.
5. Reject incompatible combinations.
6. Show a summary.
7. Freeze the selected configuration when the game starts.

### 9.4 Rule implementation

Do not write the entire game engine inside one Durable Object file. Put pure game logic in `game-domain`, with automated tests.

The Durable Object should call the domain layer and persist/broadcast its result.

Use project-owner-provided or otherwise authorized rule references. Do not scrape or reproduce official copyrighted rulebook passages.

---

## 10. Data model proposal

Initial D1 schema should be small and normalized.

### `users`
- `id` — internal UUID.
- `telegram_user_id` — unique Telegram identifier stored as a string or safe integer representation.
- `username` — nullable.
- `display_name`.
- `avatar_url` — optional and subject to Telegram availability/permissions.
- `created_at`.
- `last_seen_at`.

### `rooms`
- `id` — internal UUID/short public code.
- `host_user_id`.
- `telegram_chat_id` — nullable; association only.
- `title`.
- `visibility` — private/public.
- `status` — waiting/active/completed/cancelled.
- `base_pack_id`.
- `configuration_json`.
- `created_at`.
- `started_at`.
- `finished_at`.

### `room_players`
- `room_id`.
- `user_id`.
- `seat_index`.
- `is_ready`.
- `joined_at`.
- `left_at`.
- Unique constraint on `(room_id, user_id)` as appropriate.

### `matches`
- `id`.
- `room_id`.
- `configuration_snapshot`.
- `winner_summary`.
- `started_at`.
- `finished_at`.
- `result_summary_json`.

### `player_statistics`
- `user_id`.
- `matches_played`.
- `matches_won`.
- `updated_at`.

Do not persist every transient animation or UI event. Persist the authoritative state where needed and concise match summaries. Decide retention and cleanup policies before storing large event histories.

The Durable Object may keep room-specific runtime state in its SQLite storage. D1 remains the persistent application database.

---

## 11. WebSocket protocol

Use versioned, typed message envelopes.

Example:

```ts
type ClientMessage =
  | { type: "room.join"; requestId: string; roomId: string }
  | { type: "room.ready"; requestId: string; ready: boolean }
  | { type: "game.action"; requestId: string; action: unknown }
  | { type: "chat.send"; requestId: string; text: string }
  | { type: "room.leave"; requestId: string };

type ServerMessage =
  | { type: "room.snapshot"; version: number; payload: unknown }
  | { type: "room.event"; version: number; event: unknown }
  | { type: "action.accepted"; requestId: string; version: number }
  | { type: "action.rejected"; requestId: string; code: string }
  | { type: "chat.message"; message: unknown }
  | { type: "presence.updated"; payload: unknown };
```

Replace `unknown` with real Zod schemas and TypeScript types before implementation.

Requirements:
- Validate all incoming payloads.
- Include request IDs.
- Include a room state version.
- Reject stale/duplicate actions safely.
- Send only the data each recipient is allowed to see.
- Reconnect by requesting a fresh player-specific snapshot.
- Handle temporary network loss without silently duplicating actions.

---

## 12. Visual asset acquisition and production plan

The project needs a consistent art library. Do not rely on random assets collected from unrelated packs; inconsistent art will make the game look unfinished.

Use a hybrid pipeline:
1. Generate original key illustrations.
2. Source generic textures and UI resources from licensed asset libraries.
3. Create reusable frames, icons, and card templates.
4. Produce animation sequences from approved original assets.
5. Maintain an asset manifest and license register.

### 12.1 Original AI-generated art

Use image-generation tools to create original project artwork based on the visual brief.

Prioritize:
- Main menu wide background.
- Base-edition background.
- Expansion-selection backgrounds.
- Saloon lobby background.
- Main game-table background.
- Character portrait set.
- Generic card frames and card backs.
- Paper/wood/ink textures.
- UI decorative elements.
- Non-specific atmospheric effects.

Generate assets separately, not as screenshots of a complete interface. Claude should assemble the UI from components.

For every generated asset:
- Give it a stable filename.
- Record dimensions and intended use.
- Record whether it has transparency.
- Record its prompt/brief and revision.
- Keep a source file where available.
- Export optimized WebP/PNG variants.

### 12.2 Asset sources

Use these sources for generic, appropriately licensed visual resources. Check the license of each individual asset before use.

| Source | Useful for | Important note |
|---|---|---|
| Kenney | Generic UI, environment pieces, icons, simple game assets | Many packs are CC0; verify the pack page |
| OpenGameArt | Community-created game art and textures | Licenses vary by asset |
| itch.io Game Assets | Indie art packs, UI, textures, backgrounds | Free does not automatically mean unrestricted |
| Google Fonts | Typography | Check each font's license |
| Fontsource | Self-hostable web fonts | Check package/font license |

References:
- https://kenney.nl/assets
- https://opengameart.org/
- https://itch.io/game-assets
- https://fonts.google.com/
- https://fontsource.org/

Do not download assets with unclear licensing or use a pack just because it is marked free. Record attribution requirements and license terms.

### 12.3 Suggested asset directory

```text
apps/
  mini-app/
    public/
      assets/
        backgrounds/
          main-menu.webp
          base-edition.webp
          expansion-selection.webp
          saloon-lobby.webp
          game-table.webp

        characters/
          portraits/
          full-body/

        cards/
          frames/
          backs/
          illustrations/

        ui/
          icons/
          buttons/
          textures/
          badges/

        effects/
          particles/
          transitions/
          sprite-sequences/

        audio/
          ambience/
          ui/
          game-events/

        fonts/

      assets-manifest.json
```

### 12.4 Asset manifest

Create a manifest describing:
- Asset ID.
- File path.
- Category.
- Width and height.
- Format.
- Transparency.
- Intended screen/use.
- Animation frames/frame rate if relevant.
- License/source.
- Version.

Do not construct asset paths from arbitrary user input. Use known manifest IDs.

### 12.5 Art consistency workflow

Before generating dozens of assets:
1. Finalize the style reference.
2. Generate one background.
3. Generate two or three character portraits.
4. Generate one card-frame concept.
5. Review whether they look like the same illustrated universe.
6. Adjust the art brief.
7. Only then generate the full asset set.

The user-provided image should remain the primary style reference throughout.

---

## 13. Audio and atmosphere

Initial release can work without voice or complex sound design. Add audio progressively.

Possible categories:
- Low-volume ambient saloon/wind atmosphere.
- Soft UI confirmation sounds.
- Card movement/selection sounds.
- Non-graphic comic-style impact cues.
- Victory/defeat stingers.

Requirements:
- User-controlled mute.
- Separate music and effects volume.
- No sound autoplay before user interaction if browser restrictions prevent it.
- Avoid copyrighted recordings unless licensed.
- Keep audio files optimized and lazy-loaded.

---

## 14. Repository structure

Suggested monorepo:

```text
dark-frontier/
  apps/
    mini-app/
      src/
        app/
        components/
        screens/
        features/
          editions/
          lobby/
          game/
          chat/
          profile/
        game-renderer/
        telegram/
        styles/
      public/
        assets/

    worker/
      src/
        index.ts
        routes/
        bot/
        auth/
        services/
        durable-objects/
        database/
      migrations/
      wrangler.toml

  packages/
    game-domain/
    game-content/
    shared-contracts/
    shared-ui/              # optional; only if actually needed

  docs/
    PROJECT_SPEC.md
    ARCHITECTURE.md
    GAME_ENGINE.md
    ASSETS.md
    DEPLOYMENT.md
    DECISIONS.md

  scripts/
  .github/
    workflows/

  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
  README.md
  .env.example
```

Use `pnpm` workspaces unless there is a strong reason not to. Keep dependencies minimal.

---

## 15. Implementation phases

Claude must work in phases. Do not ask it to generate the entire application in one prompt.

### Phase 0 — Repository and engineering foundation

Deliverables:
- Monorepo initialized.
- TypeScript strict mode.
- Linting and formatting.
- Shared types package.
- Environment variable validation.
- Basic CI checks.
- README and architecture documents.
- No production secrets committed.

Acceptance criteria:
- Fresh clone can install dependencies.
- Typecheck and lint pass.
- CI runs on a pull request.

### Phase 1 — Visual prototype (no backend dependency)

Build:
- Main menu.
- Edition selection.
- Expansion toggles using mock data.
- Lobby.
- Game-room visual shell.
- Profile/history placeholders.
- Responsive portrait-first layout.
- PixiJS scene embedded in the game screen.
- Loading/error/empty states.

Use mock data. Do not implement real multiplayer yet.

Acceptance criteria:
- All screens are navigable.
- The art direction is consistent.
- No dead buttons.
- Layout works on narrow mobile screens.
- Assets are loaded from the manifest.
- The game screen has a clear boundary between React UI and PixiJS rendering.

### Phase 2 — Telegram bot and Mini App integration

Build:
- Bot setup and webhook.
- `/start`, `/help`, and group `/frontier`.
- Mini App launch button.
- Telegram initData validation on the backend.
- User upsert.
- Group-linked room creation.
- Bot room announcement with Open Game button.

Acceptance criteria:
- Invalid initData is rejected.
- Bot token is only stored as a server secret.
- A group command creates one linked room.
- A user can open the correct room from the Telegram message.

### Phase 3 — Room service and real-time infrastructure

Build:
- Worker API.
- Durable Object per room.
- WebSocket join/leave.
- Room snapshots.
- Presence and ready status.
- Host authorization.
- Reconnection.
- Room expiration/cleanup.

Acceptance criteria:
- Multiple test clients can join one room.
- Two separate rooms do not share state.
- Disconnect/reconnect restores the correct player view.
- A non-member cannot read a private room.
- Room state has a version and duplicate messages are handled safely.

### Phase 4 — Base game domain engine

Build the game domain as pure TypeScript modules.
- State model.
- Action validation.
- Turn progression.
- Ruleset setup.
- Hidden information projection.
- Server-side randomization.
- End conditions.
- Unit tests.

Use the project's authorized source material for exact game content. Keep official content out of the code until rights and source materials are confirmed.

Acceptance criteria:
- Rules are not implemented inside React components.
- Invalid actions are rejected server-side.
- Player-private data is never sent to other players.
- Deterministic tests cover important state transitions.
- A complete match can be played by multiple test clients.

### Phase 5 — Lobby chat and group voice link

Build:
- Room chat over WebSockets.
- Message length/rate limits.
- Telegram group association display.
- Voice button when a supported URL is available.
- Fallback behavior when no call URL exists.

Acceptance criteria:
- Chat is room-scoped.
- Users outside the room cannot post/read private room chat.
- Voice button never promises that the bot is an audio participant.
- Private-group call link behavior is documented and tested manually.

### Phase 6 — Expansion/content-pack system

Build:
- Content-pack manifests.
- Compatibility/dependency resolver.
- Expansion toggle UI.
- Room configuration snapshot.
- Version pinning.
- Automated configuration tests.

Acceptance criteria:
- Invalid combinations cannot start.
- A started game keeps its original pack versions.
- The engine can load a new pack without rewriting unrelated core code.

### Phase 7 — Polish, accessibility, and testing

Build:
- Character idle animation.
- Card and panel transitions.
- Atmospheric particles.
- Sound controls.
- Reduced-motion support.
- Mobile performance optimization.
- Error/reconnect UX.
- Match history and profile basics.

Acceptance criteria:
- No critical action is blocked by an animation.
- The game remains usable with reduced motion.
- The game can recover from a temporary network interruption.
- Asset loading is lazy where appropriate.
- No secrets or private game state appear in client logs.

### Phase 8 — Optional future features

Only after a stable private release:
- Embedded LiveKit/WebRTC voice.
- Spectator mode.
- Replays.
- Tournaments.
- Public matchmaking.
- Cosmetic collections.
- Additional authorized/original content packs.

---

## 16. Testing strategy

### Unit tests
- Game-domain state transitions.
- Action legality.
- Content-pack compatibility.
- Authorization helpers.
- InitData validation wrapper.
- Serialization and player projections.

### Integration tests
- Create room.
- Join room.
- Ready/unready.
- Start match.
- Submit action.
- Receive state update.
- Disconnect and reconnect.
- Attempt unauthorized access.
- Verify private state isolation.

### End-to-end tests
Use Playwright with multiple browser contexts to simulate multiple players.

Test:
- Two or more players in the same room.
- Separate rooms at the same time.
- Host leaves.
- Player reconnects.
- Invalid room code.
- Full room.
- Invalid expansion configuration.
- Telegram launch with mocked initData in local development.

### Manual Telegram tests
- Private bot chat.
- Group command.
- Bot privacy settings.
- Mini App opening on iOS/Android/desktop Telegram.
- Group deep link behavior.
- Voice call fallback.

---

## 17. Deployment and environment configuration

### 17.1 Environments

Use:
- `local`
- `staging`
- `production`

Do not test experimental schema changes directly against the only production database.

### 17.2 Required secrets/configuration

Example `.env.example` (placeholders only):

```dotenv
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
APP_BASE_URL=
SESSION_SIGNING_SECRET=
ENVIRONMENT=local
```

Cloudflare bindings should be configured through Wrangler. Secrets must be added using the appropriate Cloudflare secret command or dashboard. Never commit real `.env` files.

### 17.3 Deployment checklist

- Create Telegram bot.
- Configure Mini App URL.
- Create Cloudflare Worker project.
- Configure static assets.
- Create D1 database and migrations.
- Create SQLite-backed Durable Object namespace and migration.
- Add bot token and webhook secret as secrets.
- Set webhook URL.
- Deploy staging.
- Run smoke tests.
- Deploy production only after acceptance criteria pass.

### 17.4 Cost safeguards

- Start on free tiers.
- Set usage alerts where available.
- Check Workers and Durable Objects usage dashboards.
- Avoid unbounded chat/event persistence.
- Expire abandoned rooms.
- Compress and cache static assets.
- Do not add paid voice, image, or analytics services without approval.
- Re-check provider pricing before public launch.

A custom domain may cost money even if the hosting plan is free. A provider subdomain can be used during initial testing.

---

## 18. Product behavior and edge cases

Claude must plan for these from the beginning:

- Host closes Telegram while lobby is open.
- Host disconnects during a match.
- Player loses network temporarily.
- Player opens the same room in two tabs/devices.
- Room fills while another user is joining.
- Room expires.
- A player tries to join after the game starts.
- Duplicate WebSocket action arrives.
- Two actions arrive close together.
- Bot webhook is delivered more than once.
- Telegram group association is removed.
- Bot is removed from a group.
- Voice URL is missing or invalid.
- Expansion becomes unavailable after a new deployment.
- Player opens the Mini App outside the expected Telegram context.

Define explicit behavior for each case. Do not silently discard important failures.

---

## 19. Claude Code working agreement

Claude should behave as an implementation partner working against this specification.

### 19.1 Before coding

Claude must:
1. Read this document completely.
2. Inspect the repository before changing files.
3. Summarize the existing state.
4. Identify missing decisions and assumptions.
5. Propose a small implementation plan for the current phase.
6. Avoid generating large amounts of code before the architecture is agreed.

### 19.2 During coding

- Implement one phase or small milestone at a time.
- Keep modules focused.
- Use strict TypeScript.
- Avoid `any` unless justified and documented.
- Validate API and WebSocket input at runtime.
- Add tests with each domain feature.
- Do not duplicate shared types.
- Do not put business logic in UI components.
- Do not put game rules in the Durable Object transport layer.
- Do not introduce dependencies without explaining why.
- Do not invent undocumented Telegram capabilities.
- Do not assume free-tier limits are unlimited.
- Do not fabricate asset paths or claim an asset exists before it is created.
- Keep a record of architecture decisions in `docs/DECISIONS.md`.

### 19.3 Before marking a task complete

Claude must report:
- Files created/modified.
- Behavior implemented.
- Tests executed and results.
- Known limitations.
- Manual steps still required.
- Whether acceptance criteria pass.

Never claim tests pass if they were not run.

### 19.4 Avoid these anti-patterns

- One giant React component for the whole app.
- One giant Worker file.
- Game rules embedded in frontend UI.
- Client-authoritative game state.
- Full private game state broadcast to all players.
- Hardcoded expansion logic scattered across components.
- Hardcoded asset paths in dozens of files.
- Unbounded event logs.
- A paid infrastructure dependency added without approval.
- Building voice chat before the core game works.

---

## 20. Initial task for Claude Code

Use the following as the first instruction after adding this document to the repository:

> Read `docs/PROJECT_SPEC.md` completely before making changes.
>
> We are beginning Phase 0 and Phase 1 only. First inspect the repository and report its current state. Then propose the exact folder structure, dependencies, design tokens, screen/component architecture, and a step-by-step implementation plan.
>
> Do not implement the full game engine, multiplayer backend, or Telegram bot yet. The first deliverable is a polished visual prototype using mock data.
>
> Follow the Dark Western Graphic Novel art direction in this document. Use the supplied reference image as the primary visual reference if it is available in the repository. If the reference image is not present, ask for it or use a clearly marked temporary placeholder; do not pretend to have access to it.
>
> Before using any third-party asset, record its source and license. Do not use assets with unclear reuse rights. Prefer original generated artwork for the main backgrounds and character portraits.
>
> At the end, report what was implemented, what was tested, and what remains.

---

## 21. Decisions still to confirm

These are deliberately open and should be resolved before the relevant phase:

1. Final project name and logo.
2. Final player-count limits for each ruleset.
3. Exact authorized source material and permitted use for base/expansion content.
4. Exact list of expansions to support.
5. Whether rooms should be private-only for the first release.
6. Whether the host can transfer ownership if they disconnect.
7. Whether the group voice URL will be supplied manually by an administrator or only shown for public groups.
8. Languages for the first release.
9. Whether match history is stored indefinitely or has a retention limit.
10. Whether the project will remain a private hobby project or later become a public release.

Do not block the visual prototype on decisions that are only needed for later phases.

---

## 22. References and official documentation

### Cloudflare
- Workers overview: https://developers.cloudflare.com/workers/
- Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Durable Objects overview: https://developers.cloudflare.com/durable-objects/
- Durable Objects limits: https://developers.cloudflare.com/durable-objects/platform/limits/
- D1 overview: https://developers.cloudflare.com/d1/
- D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
- Static Assets: https://developers.cloudflare.com/workers/static-assets/
- Wrangler: https://developers.cloudflare.com/workers/wrangler/

### Telegram
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
- Telegram Bot API: https://core.telegram.org/bots/api
- Telegram Bot introduction: https://core.telegram.org/bots
- Telegram deep links: https://core.telegram.org/api/links
- Mini App init-data validation: https://docs.telegram-mini-apps.com/packages/tma-js-init-data/validating

### Frontend and rendering
- React: https://react.dev/
- TypeScript: https://www.typescriptlang.org/docs/
- Vite: https://vite.dev/guide/
- PixiJS: https://pixijs.com/
- PixiJS guides: https://pixijs.com/8.x/guides/
- Zod: https://zod.dev/
- Playwright: https://playwright.dev/docs/intro
- Vitest: https://vitest.dev/guide/

### Visual assets and fonts
- Kenney assets: https://kenney.nl/assets
- OpenGameArt: https://opengameart.org/
- itch.io game assets: https://itch.io/game-assets
- Google Fonts: https://fonts.google.com/
- Fontsource: https://fontsource.org/

### Optional future voice
- LiveKit: https://livekit.io/
- LiveKit documentation: https://docs.livekit.io/

---

## 23. Current research notes (23 December 2026)

The infrastructure recommendations above were checked against the official documentation available on the preparation date.

Key findings:
- Cloudflare Workers Free currently lists 100,000 requests/day and 10 ms CPU time per invocation.
- Static asset requests are listed as free and unlimited in Workers pricing.
- SQLite-backed Durable Objects are available on Workers Free.
- Durable Objects Free currently lists 100,000 requests/day and 13,000 GB-seconds/day.
- SQLite-backed Durable Objects list 5 GB total Free storage per account.
- Durable Objects should use WebSocket Hibernation where appropriate to control duration usage.
- Telegram Mini Apps support JavaScript applications launched inside Telegram and provide signed init data that must be validated server-side.
- Telegram's documented group voice/video-chat deep links use the `videochat` parameter. Older `voicechat` links are documented as deprecated.
- The Bot API should not be assumed to let the bot join or participate in a group voice call as an audio user.

All provider quotas, product behavior, and pricing can change. Re-check these pages before deployment and whenever usage grows.

---

## 24. Definition of MVP success

The first private MVP is successful when:

- A user can open the Mini App inside Telegram.
- The visual identity is coherent and polished.
- The user can choose the base-game configuration.
- A host can create a private room.
- Friends can join through a Telegram group message or room invitation.
- The lobby shows players and readiness.
- Players can communicate through lobby text chat.
- A multiplayer match can be completed with server-authoritative state.
- Disconnections and reconnects do not corrupt the match.
- The project can be deployed within the free-tier limits at the expected small test scale.
- All assets have traceable sources and licenses.
- The codebase is modular enough to add authorized expansion packs without rewriting the base architecture.

**The priority is a small, reliable, visually distinctive multiplayer game—not a large feature list.**
