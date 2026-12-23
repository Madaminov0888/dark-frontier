# Working in this repository

- Read `docs/PROJECT_SPEC.md` before a new phase, and `docs/ROADMAP.md` for the order. Work on one phase at a time.
- Run `pnpm check` before calling work done, and `pnpm test:e2e` after changing the app or the Worker.
- Card and role names are the original game's, by permission (docs/DECISIONS.md, entry 8). Names live only in `packages/game-content/src/base/text.ts`. Characters, art and rules wording are our own, and so is the title.
- The permission ends if the game costs anything. Do not add purchases, paid items or ads.
- Game rules go in `packages/game-domain`, never in React components or the Durable Object.
- Everything received over HTTP or WebSocket is parsed with a schema from `packages/shared-contracts`.
- Take colors from `apps/mini-app/src/design/tokens.css`. Do not write hex values elsewhere.
- `cards.js`, `sound.js`, `prototype.css` and `tokens.css` in `apps/mini-app/src/design` are copies from the design work. Put app-only styles in `beta.css`.
- Record architecture decisions in `docs/DECISIONS.md`. Explain any new dependency there.
- Never commit secrets, and never deploy without the owner's approval.
