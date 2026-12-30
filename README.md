# Ludo

Ludo for the browser: play with bots, or with friends in a private room. Three board looks.

Start with the [game spec](spec/game-spec.md), which is the source of truth. Change the spec before the code.

## Commands

Needs Node 22.18 or later (GitHub uses 24).

```bash
npm install
npm run dev     # http://localhost:8787
npm test        # rules, bots, rooms
npm run play    # whole games in Chrome
npm run check   # types
```

## Publishing

Every passing `main` also publishes a bots-only prototype to <https://piyushdoorwar.com/ludo/>.

Push to `main`. GitHub tests, then publishes to `ludo.piyushdoorwar.com`.

It needs:

- the repository secret `CLOUDFLARE_API_TOKEN`
- the Worker secret `SESSION_KEY` (32 or more random characters), set once in Cloudflare
- for rooms, a Google web client ID in `GOOGLE_CLIENT_ID` in `cloudflare.config.ts` (spec section 11).
  While it is empty, rooms say they are not open yet and the bot game works.

## How it fits together

| File | What it does |
|---|---|
| `src/rules.ts` | The game, as plain TypeScript |
| `src/bots.ts` | How a bot chooses |
| `src/table.ts` | A room's seats and turn timers, as plain TypeScript |
| `src/room.ts`, `src/worker.ts` | The live room and the server |
| `src/google.ts`, `src/session.ts` | Sign in with Google, and the sign-in cookie (from Decrypto) |
| `src/app/` | The screens. `draw.js` draws the three boards, `sound.ts` makes the sounds |
