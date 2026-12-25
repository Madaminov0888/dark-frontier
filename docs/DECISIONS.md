# Decisions

Newest last. Add an entry when a choice would surprise someone reading the code.

## 1. CSS Modules instead of Tailwind (2026-12-23)

The specification asks for one of the two. The hand-drawn look needs custom textures, borders and
layering more than utility classes, and CSS Modules come with Vite.

## 2. TypeScript 6.0, not 7 (2026-12-23)

`typescript-eslint` 8.77 supports TypeScript below 6.1. Move to 7 when it does.

## 3. Wrangler, with `wrangler.jsonc` (2026-12-23)

The specification names Wrangler and shows `wrangler.toml`. Both formats work, and Cloudflare's newer
examples use JSONC. Wrangler itself now recommends Cloudflare's new `cf` tool as the default. We stay
on Wrangler because the specification chose it, and can revisit that before the first deployment.

## 4. `.env.example` lives in `apps/worker` (2026-12-23)

The specification puts it at the root, but Wrangler reads `.env` from the Worker's folder. The app has
no settings of its own, and keeping secrets out of its folder keeps them out of the browser bundle.

## 5. No Durable Object or database yet (2026-12-23)

Empty versions would add setup without testing anything. When rooms are built, declare the class with
Cloudflare's `exports` setting and SQLite storage. The older `migrations` list is now marked legacy,
and a Worker cannot use both for Durable Objects.

## 6. Dependency install scripts stay off (2026-12-23)

pnpm blocks them by default. `esbuild` and `workerd` ask for one, and the build and tests pass without
it, so `pnpm-workspace.yaml` refuses both.

## 7. Original names, text and art (2026-12-23)

Replaced in part by entry 8. Chosen by the owner. The published game's name does not appear in this repository, and `/frontier` is
a working name for the group command.

## 8. Original card and role names, our own characters (2026-12-23)

The owner reports that the publisher allows the original content while the game is free with nothing
to buy. Cards and roles use the original names. The 16 characters, the art and the rules wording stay
ours, and so does the title. All names are in `packages/game-content/src/base/text.ts`, so our own
card names can return by replacing that one file. The written permission itself is not in this
repository.

## 9. A room is its own package (2026-12-23)

`packages/game-room` holds the lobby, clocks, computer players and event log, with time and
randomness passed in. The Durable Object runs it online, and the browser runs the same code for
practice. The Durable Object only stores the room, wakes it and sends messages.

## 10. Nobody can tell what a player holds (2026-12-23)

Entry 25 replaces this.

The owner asked for this. A shot always waits up to 5 seconds, with the same countdown and ticks,
whether or not the player can answer. Computer players wait a random 1 to 4 seconds. If time runs out
on a player's last health, a card that saves them is played for them. Otherwise the hit lands.

## 11. People who leave, stop playing or arrive late (2026-12-23)

The owner's rules, with our reading where they left room:

- The host role goes to whoever sat down next. It moves at once when the host leaves, and after a
  minute when the host only disappears, so there is time to send an invite from another chat.
- A turn that runs out without a move counts as missed, and any move clears the count. After two in a
  row the person loses the seat. The computer finishes the hand and the role stays hidden, because a
  missing Sheriff would otherwise end the match for everyone.
- Time that runs out while answering a shot never counts, or everyone could tell who let one through.
- Nobody loses a seat while no other person is there to wait for them.
- A lost connection is covered by the computer after 20 seconds, until the person is back.
- People who arrive during a match, or when every seat is taken, watch. They see no hand and no hidden
  role, and take a free seat between matches in the order they came.
- With the timer off, a turn still ends after ten minutes when other people are waiting.

## 12. The design files are copied, not rewritten (2026-12-23)

`cards.js`, `sound.js`, `prototype.css` and `tokens.css` come from the clickable prototype, which is
still changing. Keeping them as plain copies makes each update a file copy, so the app uses plain CSS
instead of the CSS Modules from entry 1. `cards.js` has one added function, `add`. Pictures come from
`scripts/sync-art.py`.

## 13. Sign-in and sockets (2026-12-23)

The Worker checks Telegram's signed launch data and returns its own signed session. Browsers cannot
add headers to a WebSocket, so the session travels as a second subprotocol and stays out of URLs and
logs. Guests with only a name are accepted when `ENVIRONMENT` is `local`, and nowhere else.
`TELEGRAM_WEBHOOK_SECRET` proves that a call to the bot's address comes from Telegram.

## 14. New dependencies (2026-12-23)

`@fontsource/rye` and `@fontsource/alegreya-sans` serve the two fonts from our own site. `zod` is now
also used by the app and the engine, to check what crosses the network.

## 15. The suits and values need one check (2026-12-23)

They are written from memory in `packages/game-content/src/base/deck.ts`, with 20 cards per suit.
Compare them with a physical deck.

## 16. The turn timer (2026-12-23)

The owner asked for a shrinking bar and a time the host sets. The room keeps the time, and phones only
draw it. A turn lasts 30, 45 (the default), 60 or 90 seconds, 3 or 5 minutes, or has no limit. It pauses while someone
answers a shot. When it runs out the turn ends, and extra cards are discarded at random.

## 17. The bot answers without its token (2026-12-23)

Telegram accepts an answer inside the reply to its own call, so `/start` and `/frontier` need no call
back and no token. `/frontier` in a group opens a room with the sender as host and posts one button.
The button is a `t.me` link with the room's code, because buttons that open a Mini App directly only
work in private chats. `/frontier` is a working name.

`scripts/setup-bot.mjs` connects the bot. It runs on the owner's computer and asks for the token
without showing it, so the token never passes through a chat, a file or the shell history.

Profile photos come from Telegram's signed launch data. They are `https` addresses that each phone
loads itself, and people who hide their photo get the first letter of their name.

## 18. Invites from the lobby (2026-12-23)

`Invite friends` opens Telegram's own list of chats and sends a picture, two lines and a button that
opens this room. Telegram only allows that for a message the bot has prepared
(`savePreparedInlineMessage`), so the Worker makes one call with the bot's token. If that fails, or
the person's Telegram is older than version 8.0 of the Mini App interface, the app shares a plain link.
The picture is `apps/mini-app/public/invite.jpg`. When it changes, raise its number in
`apps/worker/src/bot/invite.ts`, because Telegram remembers pictures by address.

## 19. The player checks the card (2026-12-23)

The owner asked for this: a Barrel, Jail or Dynamite no longer resolves by itself. The game waits, the
deck says `Check`, and the player taps it. Everyone hears a slow heartbeat meanwhile. After 6 seconds
the card turns over by itself, so nobody can hold up the table. (A Barrel has longer, see entry 25.) The next card stays secret until the
tap, on the server too. A wait of the kind `check` keeps what an attack still needs, so the rest of it
goes on after the card.

## 20. The table explains distance (2026-12-23)

A Mustang works one way: its owner is harder to reach, but still shoots at the normal distance. That
looked like a bug, so a player's page now says who can shoot whom and why, and aiming a shot shows the
weapon's reach. `playthrough.test.ts` measures every shot of its matches with a second, separate
distance rule.

## 21. A second layout for computers (2026-12-23)

A wide window used to show the phone screens inside a frame. Now the game fills any window and has two
layouts. `src/ui/screen.ts` decides which one fits (at least 760 pixels wide and wider than tall), puts
the class `wide` on the page and sets `--u`, one unit of a 1440 by 860 drawing. The wide layout is
measured in that unit, so it looks the same on a small laptop and a large screen. Its styles are in
`design/wide.css`, and the phone's styles are untouched. The two layouts share every component and all
game code. Only places, sizes and pictures differ, and changing the window's size in a match is safe.

## 22. Our own game modes (2026-12-23)

The owner asked for new modes and left the choice to us. A mode is one object in
`packages/game-domain/src/modes`: table sizes, roles, extra health and cards, rewards, and who has won.
The engine asks it at a few fixed moments and has no rules about single modes, so every mode works with
every expansion. The room stores the mode in its settings and the match keeps it from the start.

- Blood Feud: two open gangs in alternating seats. A gang that loses someone draws cards.
- Last One Standing: no roles. After round 5, a turn that begins without having hurt anyone since the
  last one costs 1 health, so nobody wins by hiding and every match ends.
- Most Wanted: one player with more health and cards against everyone else.
- Restless Dead: the classic game, but players who are out take a short turn as a ghost.

The numbers come from matches between computer players, a few hundred for each table size, until both
sides won about equally often. People play differently, so expect to change them. They are at the top of
each mode's file. The Legend holds at most 8 cards, because more do not fit in a hand on a phone.

The covers are put together from approved pictures by `scripts/mode-covers.py`.

## Duels for two (2026-12-23)

The owner asked for a one on one duel with a friend, like the end of a full game, that works with the
base game, the expansions and our own modes. So a duel is not a mode. It is a room with 2 seats, in any
mode whose `players` include 2, with any expansions.

- In the classic mode it is the Sheriff against the Renegade, the last two of a full game, with both
  roles open.
- Nobody has extra health. Whoever goes second starts with 1 more card. In 4,000 duels between
  computer players with the base game, whoever went first won 56% in the classic mode and 52% in Last
  One Standing. In earlier trials equal hands gave them about 73%, and the Sheriff's usual extra health
  about 90%. People play differently, so these are a guide only.
- Beer, Jail and the character who takes a fallen player's cards stay out, because they do nothing with
  2 players or work for only one side. The list is `NOT_IN_DUELS` in
  `packages/game-domain/src/content/effects.ts`.
- Diego Salazar stays out too. With 5 health and up to 4 cards a turn he won 74% to 84% of the duels
  between computer players that he was in.
- Some event cards stay out as well (`NOT_IN_DUELS` in `packages/game-domain/src/content/events.ts`).
  Most would do nothing. Blood Brothers can only help the enemy. Russian Roulette asks in turn order,
  so whoever went first won only about 1 in 3 of the duels it appeared in. Without those two, whoever
  goes first wins 49% to 55% with the event cards on, over 3,000 computer duels for each mix.
- A duel starts when both people are ready. The room counts who won how many, and they take turns to
  go first.
- Leaving, or missing 2 turns in a row, loses the duel. At a full table the computer finishes the hand
  instead.
- Gus Hollander stays out for the same reason as Diego Salazar. With another turn after a red card he
  won 74% of his computer duels.

## 23. The expansions (2026-12-23)

All eight expansions of the original game are in: Dodge City, High Noon, A Fistful of Cards, Wild West
Show, Gold Rush, The Valley of Shadows, Armed & Dangerous and The Great Train Robbery. The host switches
them on in the lobby, any mix of them, in every mode and in duels. The match keeps its mix from the start.

**How it is built.** An expansion is a folder in `packages/game-content/src/expansions` with its cards,
characters, events, railcars and words. `rules-for.ts` mixes the chosen ones into one set of rules. The
engine never asks which expansion is on, only which card, character or event it meets, so mixes need no
code of their own. It does have the parts they need: a list of things still to happen (`later`), nuggets
and goods (`market`), load tokens (`loads`) and the train (`train`).

**Mixing event decks.** High Noon and A Fistful of Cards are shuffled together. A match gets 12 of their
events and one of their two final events. Wild West Show has its own pile next to them, so two events can
count at once.

**Sources.** The rules come from published rulebooks and card lists, for The Great Train Robbery the
publisher's own rule sheet. The words are ours. These points need a check against real decks:

- No source gave suits and values for Armed & Dangerous or The Great Train Robbery, so they are ours.
- The rule sheet did not explain Cactus, Dragoon and eight railcars (Baggage, Cattle Truck, Coal
  Hopper, Dining, Mail, Observation, Passenger and Prisoner), nor the health of the characters. Those
  come from less certain sources or are our reading.
- Two newer High Noon cards, Handcuffs and New Identity, are not built.

**Where we made our own choice:**

- High Noon and the shows: Gag allows 2 cards a turn. Brawl cannot be dodged. Dorothy Rage happens once
  a turn. Bone Orchard deals new roles only in the classic mode.
- Gold Rush: goods that end a turn skip the hand limit. Vernon cannot repeat a BANG!, a dodge or a card
  with an extra cost.
- Armed & Dangerous: load tokens are paid from the character first, then from the card that is used,
  then from the fullest gear. Red Callahan moves one token at a time, twice a turn. The card called Scout
  has a new name, because the original one is offensive.
- The Great Train Robbery: a line has at least 4 stations. Boone Mercer pays for up to 3 railcars a turn.
  The original has no limit, but railcars can pay for each other, and in 5 of 8,864 computer matches at
  full tables his turn never ended.
- A ghost made by the locomotive does not count for winning.

**Tests.** Each expansion has its own rule tests, and whole matches check after every step that no card,
nugget, good or token is lost and that no shot goes too far. A separate trial played 59,256 computer
matches with single expansions, all of them and random mixes, in every mode for 2 to 8 players. All of
them ended without an error. In duels the characters win between 23% (Pieter Vos, who has to give up cards for
nuggets) and 68%. The base game alone already ranges from 36% to 68%, so nobody else was left out.

## 24. Invite links work without the Main Mini App (2026-12-24)

The first real invite opened only the bot's chat. A `?startapp=` link opens the game directly, but only
once the owner has set the Main Mini App in @BotFather, and no Bot API method can set it. The Worker
asks Telegram (`getMe`, `has_main_web_app`) and until then uses a `?start=` link: the friend presses
Start, and the bot answers with a button that opens that room. `GET /api/health` shows which kind is in
use as `directLinks`.

## 25. Time to answer (2026-12-24)

The owner asked for this, because five seconds left no time to read a card or to talk. A player who can
do something about a shot, a duel or their last hit has as long to answer as for a whole turn. That
means a Barrel to check, a card, gear or ability that answers, or a way to gain health first
(`canDefend` in `game-domain`). Everyone else still has 5 seconds. The turn that was interrupted keeps
the time it had left.

The table can now tell that somebody who thinks for longer than 5 seconds holds something. The owner
knows and prefers it to the rush. Until then nothing gives it away: the server does not send the answer
clock to the others, and only the player who answers hears it tick. A Barrel lies open on the table, so
everyone sees that clock.

With the timer off, an answer has no visible limit either. The hidden limit behind it went from three to
ten minutes, or "off" would have been shorter than the 5 minute timer.

## 26. One pace for the table and the computer players (2026-12-25)

The owner found the game too fast to follow: computer players moved every 1 to 2 seconds, cards crossed
the table in 0.4 seconds, and a checked card was gone after one second. Players of other digital board
games report the same problem, and a text needs a moment in which it neither moves nor fades.

`packages/game-room/src/pace.ts` now splits what happened into beats and says how long each one stays on
screen. The app shows the beats one after another: the card large, with one line of text. The room adds
the same time before a computer player starts to think, so the two cannot drift apart.

- A card that is played, taken or discarded stays for 2.4 seconds, a checked card for 4.
- After that a computer player thinks for about 2 to 4 seconds. An answer to a shot takes the same time
  whether or not they can stop it, so the pace gives nothing away.
- A turn clock never cuts off a computer player. People do not lose time while a checked card turns over.
- A person who makes a move does not have to wait: the beats they have not looked at yet pass quickly on
  their own screen only.
- The result of a check is green when it helps, red when it does not, and light on black for Dynamite and
  the Bomb. Black letters on the paper label would look like every other line.

## 27. Our own expansion, "Whatever bruh.." (2026-12-25)

The owner invented eight cards and two abilities, and named the expansion. Their text left some points
open. These readings are ours, and so are the suits, the values, the number of copies and the names of
the two characters. They are easy to change.

- **Ricochet** is tapped as the answer and uses up a Missed! from the hand with it. It works while one
  Missed! would be enough. The new target can be anyone in range of your weapon, also the shooter. From
  then on the shot is yours, with the same damage.
- **Bounty Poster** can be put on any player, at any distance. Only damage by another player pays, so
  Dynamite does not. It pays 2 cards from the deck.
- **Misfire** is put on another player, like Jail, and checked at the start of their turn, after Dynamite
  and Jail. On spades it costs the weapon and 1 health, and it stays. Anything else discards it.
- **Quickdraw Holster** and **Canteen** work in your own turn. Dodge City has another card called Canteen,
  so this one has the id `water_canteen`. The owner decided later that the Canteen works only once: it is
  discarded with the hand card (2026-12-25).
- **Sawed-Off Shotgun**: only a BANG! at distance 1 needs 2 Missed!.
- **Bulletproof Vest** counts as one Missed!. It also stops Indians! and ends a Duel without a loser. It
  does not help against Dynamite, which is nobody's attack.
- **False Alarm** works only as the first answer to a Cat Balou, a Panic! or a Duel. The card that was
  called off is gone.
- **Raven Cole** may shoot once between two of her own turns, which is once per trip round the table. The
  player who dodged has to be in range of her weapon. The game asks her only when she holds a BANG!, so
  the table can tell that she has one. Asking every time would stop the game after every Missed!. She stays
  out of duels, where the other player can only dodge in her own turn.
- **Buck Maddox**: at exactly 2 health his BANG! costs 2 health and one Missed! always stops it, also with
  the Sawed-Off Shotgun.

Computer players played 7,748 matches with 4 to 7 players and 31,268 duels with it. All of them
ended. At a table Raven wins about 34% and Buck about 38%, where 40% is average. In duels Buck wins 46%.
Computer players use Raven's shot only on somebody they take for an enemy, so a person may do better.

The computer players also had two old mistakes with cards that The Law of the West orders them to play.
They picked gear that Switch cannot take, and paid with a card that does not count. Both are fixed.

## 28. The role sheet opens a match (2026-12-25)

The owner wants every player to see which role they play when a game begins. The role sheet now comes up
by itself, with a picture for each of the four classic roles and the name of the Sheriff. In our own
modes it shows the gang or side and the rules of the mode. Duels have open roles and already begin with
the face-off, so they show no sheet. Neither do people who watch or who come back to a running match.

No clock runs and no computer player moves until everybody has closed the sheet (`game.read`), or for 20
seconds at most, so one absent person cannot hold up the table. A person who has read may move at once.
If the sheet is still open when the limit has passed and the player has to act, it closes by itself.
