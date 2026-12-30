# Ludo: game spec

Status: agreed and being built, 30 December 2026.

This file is the source of truth. A change in behaviour starts here, then goes into code.

How to read it:

- Every requirement has an ID (`MOVE-02`), so we can discuss, build and test it by name.
- **(default)** marks a choice not yet confirmed. Any of them can be overruled.
- Section 12 lists the open questions.

## 1. The game in one minute

Two to four players, each with four tokens of one colour. Roll a die, bring tokens out, move them
once round the board and up your own home column. The first to get all four home wins.

Two ways to play:

- **With bots:** on one device, no account, no server.
- **With friends:** a private room, each on their own phone, joined by a code or link.

Both use the same rules code. A bot can also fill an empty seat in a room.

## 2. Words

| Term | Meaning |
|---|---|
| Token | A playing piece. Four per player |
| Yard | The coloured corner where tokens wait to come out |
| Track | The 52 squares round the board, shared by all |
| Start square | Where a token of that colour enters the track |
| Star square | A marked safe square on the track |
| Home column | Five squares only that colour can use, leading to the centre |
| Home | The centre. A token there has finished |
| Extra roll | Another roll in the same turn |

## 3. Setup

- **SET-01** Colours in turn order, clockwise: red, green, yellow, blue (default).
- **SET-02** Two to four players. Two players sit in opposite corners.
- **SET-03** All tokens start in the yard.
- **SET-04** The first player is picked at random, and the game says who (default).

## 4. Rules

### 4.1 Rolling

- **ROLL-01** One die, 1 to 6. With fair dice (the default) every number is equally likely. No
  rigging for anyone, bots included.
- **ROLL-07** Weighted dice is a setting, off by default, fixed for a game when it starts. The odds
  are the same for every player on every roll, whatever the state of the game: 1 at 12%; 2, 3, 4 and
  5 at 16.5% each; 6 at 22%. The odds are shown beside the setting and in How to play, and the terms
  mention them. The first player is always picked fairly.
- **ROLL-02** A token leaves the yard only on a 6, and lands on its start square.
- **ROLL-03** A 6 earns an extra roll.
- **ROLL-04** A third 6 in a row is lost: no move, and the turn passes. Earlier moves stay.
- **ROLL-05** If no token can move, the turn passes. A 6 still earns its extra roll (default).
- **ROLL-06** If only one move is possible, it is made for you after a short pause (default). Tokens
  stacked on one square count as one move.

### 4.2 Moving

- **MOVE-01** A token moves clockwise by exactly the number rolled. The whole roll goes to one token.
- **MOVE-02** After 50 steps from its start square a token turns into its home column, never
  continuing round the track.
- **MOVE-03** Reaching home needs the exact number. A token 3 steps away cannot use a 4, 5 or 6.
- **MOVE-04** A finished token never moves again.
- **MOVE-05** A player with a legal move must take one. There is no passing by choice.

### 4.3 Capturing and safety

- **CAP-01** Ending a move on an opponent's only token on that square sends it back to its yard.
  Passing over does not.
- **CAP-02** Nothing is captured on the eight safe squares: the four start squares and the four
  star squares, each 8 steps after a start square. Any number of tokens can share them.
- **CAP-03** Two or more tokens of one colour on a square protect each other: an opponent can land
  there and share the square without capturing (default).
- **CAP-04** No blocks: every token can pass every other token.
- **CAP-05** A capture earns an extra roll (default).
- **CAP-06** Getting a token home earns an extra roll (default).
- **CAP-07** One move earns at most one extra roll: a 6 that captures gives one, not two (default).

### 4.4 Ending

- **END-01** The first player with four tokens home wins.
- **END-02** The others play on for second and third place. With one player left, they are last and
  the game is over (default).
- **END-03** In a game with bots, once you finish you can end it there. The remaining places go by
  total steps travelled (default).

## 5. Game state

What is saved is the facts, never the picture.

- **STATE-01** A token is one number, its progress: `-1` in the yard, `0` to `50` on the track
  (counted from its own start), `51` to `55` in the home column, `56` home.
- **STATE-02** A shared track square is `(start + progress) mod 52`, with start 0, 13, 26 and 39 for
  red, green, yellow and blue. Safe squares are 0, 8, 13, 21, 26, 34, 39 and 47.
- **STATE-03** The game also holds: players (colour, name, person or bot), whose turn it is, the
  step (roll, move, over), the last roll, the count of 6s in a row, the finishing order whether the dice are
  weighted and a version number that rises with every change.
- **STATE-04** Screen positions are worked out from these numbers. No pixel or square position is saved.
- **STATE-05** The rules are plain functions: state plus an action gives a new state. The die roll
  is passed in, so tests can choose it.

## 6. With bots

- **BOT-01** Type a name, choose 1 to 3 bots, your colour and the dice (ROLL-07), then start. No sign-in. The name has
  up to 20 characters and is remembered on the device.
- **BOT-02** A bot picks the first that applies: get a token home; capture; bring a token out;
  escape danger; reach a safe square or home column; move the leading token that would not end up
  in danger; move the leading token (default).
- **BOT-03** "In danger" means an opponent token is 1 to 6 squares behind, or could come out onto
  that square.
- **BOT-04** A bot's turn is slow enough to follow, about one second per action. A tap speeds it up.
- **BOT-05** One level of skill in the first version (default).
- **BOT-06** The game is saved on the device after every move and offered again on return.
- **BOT-07** After one visit, it works with no internet (as in 2048).

## 7. With friends

### 7.1 Signing in

Only rooms need it. Playing with bots never does.

- **AUTH-01** Everyone in a room signs in with Google, including people who join from a link.
- **AUTH-02** We ask only for the basic profile, and keep only an ID made from the account ID and
  the first name. No email address and no photo.
- **AUTH-03** Someone who opens an invite link while signed out returns to that room after signing
  in, without typing the code.
- **AUTH-04** Google refuses sign-in inside some apps' built-in browsers. We then show "Open in your
  browser" with a copy link button.
- **AUTH-05** Players can change their display name before joining, up to 20 characters.
- **AUTH-06** Sign-in lasts 7 days on that browser (default). There is a sign out option.
- **AUTH-07** One Google account holds one seat. Opening the room on a second device moves the seat
  there.

### 7.2 Joining

- **ROOM-01** A signed-in player creates a room with one tap and becomes host.
- **ROOM-02** A room has a six-character code without lookalikes (no 0/O or 1/I/L) and a link.
- **ROOM-03** Invite opens the share sheet. Copy link is always there too. Typing the code works.
- **ROOM-04** A room has four seats. The host may fill empty ones with bots, or remove a player in
  the lobby. Each player picks a free colour. The host chooses the dice (ROLL-07). With two players, the second sits opposite the host.
- **ROOM-05** The host starts when at least two seats are taken. Someone arriving later, or a fifth
  person, is told the game has started or the room is full. No spectators.
- **ROOM-06** If the host is gone for a minute, another player becomes host.
- **ROOM-07** Play again keeps the room and seats.
- **ROOM-08** A room is deleted 24 hours after its last activity.

### 7.3 Turns and dropped phones

- **NET-01** The room decides everything: it rolls the die and checks every move. Phones only ask.
- **NET-02** A repeated or late request has no effect. Each carries the version it was made against.
- **NET-03** Each turn action has 30 seconds (default). Then the room rolls, or moves as a bot would.
- **NET-04** A phone that locks, reloads or changes network returns to the same seat and state.
- **NET-05** Everyone sees who is disconnected. After two timed-out turns in a row, a bot plays that
  seat until its player returns or takes an action (default).
- **NET-06** Bots stop when no person is connected.
- **NET-07** Leaving on purpose asks first. A bot takes the seat.

### 7.4 Limits

- **PUB-01** Limits stop abuse: new rooms and wrong codes per hour for each account, and messages per connection.
- **PUB-02** No chat. No reactions in the first version (default).
- **PUB-03** A privacy page and short terms, readable without signing in, as Google asks. They say
  what is stored. Logs never hold names or room codes.

## 8. Screens

| Screen | For | Main button |
|---|---|---|
| Home | Choose how to play, continue a saved game | Play with bots / Play with friends |
| Bot setup | Name, number of bots, colour | Start |
| Lobby | Seats, colours, invite | Start (host) |
| Board | The game | Roll |
| Result | Places | Play again |
| Rules | Section 4 in plain words | Got it |

## 9. Look and feel

- **UI-01** Phone first, from 320 by 568. The whole board and the die are in view without scrolling.
  The board takes the full width of a phone, edge to edge. Names sit in the yards, not in a bar
  above the board. On a wide screen the board is left and the rest beside it.
- **UI-02** The die and Roll sit at the bottom, in thumb reach. It is always clear whose turn it is: a blinking border runs
  round that player's yard, never over the track. It does not blink with reduced motion.
  The game screen holds only the board, the die, one line of text and a settings button. Sound,
  rules, leaving and the rest are under Settings.
- **UI-03** After a roll, tokens that can move are marked. Tap one to move it. A tap picks the nearest
  token that can move, because a square on a small phone is only about 21 px.
- **UI-04** Tokens hop square by square. A captured token runs back along the track to its yard,
  in about half a second.
- **UI-05** Each colour also has its own shape, so nothing depends on colour alone.
- **UI-06** Flat colours, one typeface, few sizes. No gradients, glows, emoji headings or boxes
  inside boxes (as Decrypto 10.5). Emoji only as players' reactions.
- **UI-07** Three board looks, chosen in Settings and remembered on the device: Channapatna wood
  (the default), Kingdoms and Truck art. All use red, green, yellow and blue. They differ only in
  drawing and sound. The approved drawings are in [mockups/board.html](../mockups/board.html).
- **UI-08** Each look has its own sounds, made in the browser, with a remembered off switch.
- **UI-09** With reduced motion nothing slides or spins.
- **UI-10** Screen readers hear the roll, the move and whose turn it is.
- **UI-11** Plain words and short sentences.
- **UI-12** The screen stays awake during a game, where the browser allows it.
- **UI-13** Your own colour sits at the bottom left, so your yard is near your thumb.
- **UI-14** Every roll, bots' too, is seen: the die is a cube that tumbles, bounces and lands on the
  number, in under a second. The result is told and pawns are marked only after it lands.

[mockups/index.html](../mockups/index.html) shows the order of the other screens. Its cloth look
was set aside.

## 10. How it is built

Same shape as Decrypto.

- **TECH-01** TypeScript, React and Vite. One Cloudflare Worker serves the pages and the live
  connections, set up with `cloudflare.config.ts` and `cf`.
- **TECH-02** One Durable Object per room. It saves its state in its own storage, because Cloudflare
  clears idle rooms from memory. No other database.
- **TECH-03** `src/rules.ts` and `src/bots.ts` have no browser or Cloudflare code. The bot game and
  the room both use them.
- **TECH-04** Every push is tested: types, rules, rooms, and whole games in Chrome with Playwright.
  Only a passing `main` is published.
- **TECH-05** Installable as an app. The offline cache is stored by version, so versions never mix.
  An open room with an old page is told to reload.
- **TECH-06** It fits Cloudflare's free plan.
- **TECH-07** Address: `ludo.piyushdoorwar.com` (default).
- **TECH-08** Sign-in works as in Decrypto (its TECH-10, 11 and 16): the Worker checks Google's ID
  token and sets its own signed, HTTP-only cookie. Other players never see the Google account ID.
- **TECH-09** Ludo shares Decrypto's Google project and web client ID, and has its own session key.
  Google's consent screen therefore shows that project's name and links. A test sign-in exists for
  local testing only, never in the live version.
- **TECH-10** A prototype for trying the game is published to GitHub Pages at
  `piyushdoorwar.com/ludo/` from every passing `main`. Pages only serves files, so it has the bot
  game and no rooms, which say they are not open yet. Built with `vite build --mode pages`.

Not in the first version: chat, voice, spectators, teams of two, player profiles, statistics, and sharing
one phone between people.

## 11. Order of work

1. Agree this spec.
2. Mockups.
3. Rules and their tests.
4. The game with bots, playable and published.
5. Sign-in and rooms.
6. Sound, motion, install, a game on real phones.

For step 5, Decrypto's web client has the origin `https://ludo.piyushdoorwar.com` and the redirect
`https://ludo.piyushdoorwar.com/auth/google`, beside the `localhost` ones it already had.

Worked cases to test first:

| Case | Situation | Expected |
|---|---|---|
| A | All tokens in the yard, roll 5 | No move, turn passes |
| B | Token at progress 53, roll 4 | That token cannot move |
| C | Token at progress 53, roll 3 | Home, extra roll |
| D | Third 6 in a row | No move, turn passes |
| E | Land on a lone opponent on a star square | Both stay, no extra roll |
| F | Red at progress 49, roll 4 | Red ends at 53, in its home column |

## 12. Open questions

| # | Question | Assumed for now |
|---|---|---|
| Q3 | Should two to four people be able to share one phone? | Not in the first version |
| Q5 | Is there a date it must be ready by? | No |
