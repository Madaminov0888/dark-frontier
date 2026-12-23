# Game engine

`packages/game-domain` plays the whole base game: 4 to 7 players, 22 kinds of card and 16 character
abilities.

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

## Content packs

A pack is a manifest in `packages/game-content`, added to the `contentPacks` list. Tests check every
manifest and reject duplicate IDs. Expansions can declare what they need and what they clash with, but
nothing resolves that until the expansion phase.
