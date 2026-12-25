# Suggested phase order

The specification (section 15) has a dependency problem between Phases 2 and 3. This page suggests
an order that fixes it. It is a proposal until the owner agrees.

**Status, 2026-12-23:** steps 1, 2, 4, 6 and the chat in step 7 are built, and so is the sign-in
half of step 3, and the bot of step 5 answers `/start` and `/frontier`. Step 8, the expansions, is built
too, together with our own modes and duels for two. Next is a Telegram test on staging. The group message does not follow the room yet.

## The problem

Phase 2 is the Telegram bot. Its acceptance criteria say that a group command creates a room and that
a user can open the correct room from the message. The room service that creates, stores and serves
rooms is only built in Phase 3. Built as written, Phase 2 would need a temporary room service that
Phase 3 then replaces.

Phase 3 also depends on part of Phase 2. A private room can only refuse non-members if the server
knows who is asking, and that comes from validating Telegram's `initData`.

## The suggested order

| Step | Work                                                                      | From the spec       |
| ---- | ------------------------------------------------------------------------- | ------------------- |
| 1    | Foundation                                                                | Phase 0             |
| 2    | Visual prototype with mock data                                           | Phase 1             |
| 3    | Identity: `initData` validation, sessions, users in D1                    | Part of Phase 2     |
| 4    | Rooms: create, join, snapshots, presence, reconnect, expiry               | Phase 3             |
| 5    | Bot: webhook, commands, group-linked rooms, announcement with `Open Game` | The rest of Phase 2 |
| 6    | Base game engine                                                          | Phase 4             |
| 7    | Lobby chat and voice link                                                 | Phase 5             |
| 8    | Expansions                                                                | Phase 6             |
| 9    | Polish, accessibility and testing                                         | Phase 7             |

Notes:

- Step 3 can be tested without a real bot, because a test can sign its own `initData` with a made-up
  token. A real bot token is first needed in step 5.
- In step 4, rooms should already store the exact ID and version of each content pack. Expansions come
  later, but adding version pinning to existing rooms would mean migrating them.
- Step 6 does not depend on step 5. The engine is pure TypeScript, so it can be built alongside steps
  3 to 5.
