// The real Worker and rooms, running on this computer, with one live connection per phone.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import type { View } from '../src/view.ts';

const PORT = 8799;
const HOME = `http://localhost:${PORT}`;
let server: ViteDevServer;
const sockets: WebSocket[] = [];

before(async () => {
  process.env.TEST_STATE = await mkdtemp(join(tmpdir(), 'ludo-'));
  server = await createServer({ mode: 'test', logLevel: 'error', server: { port: PORT, strictPort: true, hmr: false } });
  await server.listen();
});
after(async () => {
  for (const ws of sockets) ws.close();
  await server.close();
  await rm(process.env.TEST_STATE!, { recursive: true, force: true });
});

const post = (path: string, cookie = '', body: unknown = {}, origin = HOME) =>
  fetch(HOME + path, { method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const get = (path: string, cookie = '') => fetch(HOME + path, { headers: { Cookie: cookie } });

async function until<T>(what: string, check: () => T | undefined | false | null): Promise<T> {
  const end = Date.now() + 15_000;
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() > end) assert.fail(`Timed out waiting for: ${what}`);
    await new Promise(r => setTimeout(r, 10));
  }
}

async function phone(name: string) {
  const res = await post('/api/test-sign-in', '', { name });
  assert.equal(res.status, 200);
  const cookie = res.headers.get('Set-Cookie')!.split(';')[0]!;
  const state = { cookie, view: null as View | null, closed: null as number | null, refused: '', ws: null as WebSocket | null };
  return Object.assign(state, {
    async open(code: string, origin = HOME) {
      state.view = null;
      state.closed = null;
      const ws = new WebSocket(`${HOME.replace('http', 'ws')}/api/rooms/${code}/live`, { headers: { Cookie: cookie, Origin: origin } } as never);
      state.ws = ws;
      sockets.push(ws);
      ws.onmessage = e => {
        const m = JSON.parse(e.data as string);
        if (m.type === 'view') state.view = m.view;
        else if (m.type === 'refused') state.refused = m.message;
        else if (state.ws === ws) state.closed = m.code;
      };
      ws.onclose = e => { if (state.ws === ws) state.closed ??= e.code; };
      await until('the room to answer', () => state.view || state.closed !== null);
    },
    send: (action: object) => state.ws!.send(JSON.stringify(action)),
  });
}
const create = async (cookie: string) => (await (await post('/api/rooms', cookie)).json() as { code: string }).code;

test('signing in is needed, and other sites are refused', async () => {
  assert.equal((await post('/api/rooms')).status, 401);
  const asha = await phone('Asha');
  assert.equal((await post('/api/rooms', asha.cookie, {}, 'https://example.com')).status, 403);
  assert.equal((await get('/api/rooms/AAAAAA', asha.cookie)).status, 404);
});

test('two phones join by code, play, and only the player whose turn it is can roll', async () => {
  const asha = await phone('Asha'), ravi = await phone('Ravi');
  const code = await create(asha.cookie);
  await asha.open(code);
  await ravi.open(code);
  await until('both seats', () => asha.view!.seats.length === 2);
  ravi.send({ type: 'start' });
  await until('a refusal', () => ravi.refused.includes('host'));
  asha.send({ type: 'start' });
  const game = await until('the game', () => ravi.view?.game);
  const [turn, other] = game.players[game.turn]!.colour === 'red' ? [asha, ravi] : [ravi, asha];
  other.send({ type: 'roll', version: game.version });
  await until('a refusal', () => other.refused.includes('turn'));
  turn.send({ type: 'roll', version: game.version });
  await until('the roll on both phones', () => asha.view!.game!.version > game.version && ravi.view!.game!.version > game.version);

  const dev = await phone('Dev');
  await dev.open(code);
  assert.equal(dev.closed, 4003);
});

test('a phone that reconnects keeps its seat, and a bot plays', async () => {
  const asha = await phone('Meena');
  const code = await create(asha.cookie);
  await asha.open(code);
  asha.send({ type: 'addBot' });
  await until('the bot', () => asha.view!.seats.length === 2);
  asha.send({ type: 'start' });
  await until('the game', () => asha.view!.game);
  asha.ws!.close();
  await asha.open(code);
  assert.equal(asha.view!.seats.length, 2);
  assert.ok(asha.view!.game);
});

test('a second device takes the seat (AUTH-07), and a stranger site cannot connect', async () => {
  const asha = await phone('Kiran');
  const code = await create(asha.cookie);
  await asha.open(code);
  const first = asha.ws!;
  let moved = false;
  first.addEventListener('message', e => { if (String(e.data).includes('4000')) moved = true; });
  await asha.open(code);
  await until('the first to be told', () => moved);
  await asha.open(code, 'https://example.com');
  assert.ok(asha.closed !== null && !asha.view);
});

test('ROOM-08 an idle room is deleted', async () => {
  const asha = await phone('Lata');
  const code = await create(asha.cookie);
  await asha.open(code);
  await until('the room to end', () => asha.closed === 4004);
});

test('the pages answer as they should', async () => {
  assert.equal((await get('/r/ABC234')).status, 200);
  assert.equal((await get('/missing.js')).status, 404);
});
