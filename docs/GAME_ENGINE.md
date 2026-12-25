# Game engine

`packages/game-domain` plays the base game, eight expansions and two small ones of our own, for 2 to 8 players, in every mode.
The card, character and event effects are listed in `src/content`.

## How it is built

- The engine is pure: a state and an action go in, a new state and events come out.
- Randomness is passed in, so tests are repeatable.
- `viewFor` makes each player's own view. Hidden cards, roles and the deck are not in it.
- `eventFor` hides drawn and stolen cards from everyone who may not see them.
- `timeoutAction` says what happens when a player is too slow, and `chooseBotAction` plays a hand using
  only that hand's own view.
- Effects have neutral IDs such as `shot` and `dodge`. Names and text are in `packages/game-content`.

## Choices where a table might differ

- The barrel is tested by itself, before the player answers.
- A character who turns over two cards for a fate test always gets the better one.
- A healing card can answer a final hit, but not with 2 players left.
- Losing your own duel gives nobody a reward or a penalty.
- A match for 2 has its own rules, described under "Duels for two" in `DECISIONS.md`.

## Modes

The way to play is a `Mode` in `src/modes`, next to the expansions and independent of them. To add one,
write its file, list its ID in `mode.ts`, and add its words to `packages/game-content/src/modes/text.ts`
and a cover to `scripts/mode-covers.py`. `modes.test.ts` tests the rules of each mode, and
`playthrough.test.ts` plays whole matches in all of them.

## Content packs

A pack is a manifest in `packages/game-content`, added to the `contentPacks` list. Tests check every
manifest and reject duplicate IDs. Entry 23 in `DECISIONS.md` explains how expansions are built and mixed.
To add one, give each new effect an ID in `packages/game-domain/src/content`, write its rule in the
engine, and put its cards and words in a folder in `packages/game-content/src/expansions`.
