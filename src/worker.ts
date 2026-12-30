import { backFromGoogle, endTrip, leaveForGoogle } from './google.ts';
import { playerId, readSession, sessionCookie, type Person } from './session.ts';

export { Limits } from './limits.ts';
export { Room } from './room.ts';

/** ROOM-02: no lookalike characters. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const HOUR = 3600;

const fail = (status: number, message: string) => Response.json({ message }, { status });
const isCode = (code: string) => code.length === 6 && [...code].every(c => LETTERS.includes(c));
/** Browsers send Origin with every POST and live connection. Anything from another site is refused. */
const sameSite = (request: Request) => request.headers.get('Origin') === new URL(request.url).origin;
const cleanName = (value: unknown) => (typeof value === 'string' ? value.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 20).trim() : '');

function newCode(): string {
  let code = '';
  while (code.length < 6) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (byte < LETTERS.length * 8) code += LETTERS[byte % LETTERS.length];
  }
  return code;
}

async function signIn(request: Request, env: Env, person: Person): Promise<Response> {
  return Response.json({ you: person }, { headers: { 'Set-Cookie': await sessionCookie(request, person, env.SESSION_KEY) } });
}

const readName = async (request: Request) => cleanName((await request.json<{ name?: unknown }>().catch(() => null))?.name);
const settings = (env: Env) => ({ clientId: env.GOOGLE_CLIENT_ID, certsUrl: env.GOOGLE_CERTS_URL, sessionKey: env.SESSION_KEY });

/** `/auth/start` leaves for Google, and `/auth/google` is where Google sends people back. */
async function auth(request: Request, env: Env): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (request.method === 'GET' && pathname === '/auth/start') {
    if (!env.GOOGLE_CLIENT_ID) return fail(503, 'Rooms are not open yet.');
    const room = searchParams.get('room')?.toUpperCase() ?? '';
    return leaveForGoogle(request, settings(env), isCode(room) ? room : null);
  }
  if (pathname !== '/auth/google') return fail(404, 'Not found.');
  if (request.method !== 'POST') return new Response(null, { status: 302, headers: { Location: '/' } });
  const result = await backFromGoogle(request, settings(env));
  const home = result.room ? `/r/${result.room}` : '/';
  const headers = new Headers({ 'Set-Cookie': endTrip(request) });
  if ('problem' in result) headers.set('Location', `${home}?sign-in=${result.problem}`);
  else {
    headers.set('Location', home);
    const person = { ...result.person, name: cleanName(result.person.name) || 'Player' };
    headers.append('Set-Cookie', await sessionCookie(request, person, env.SESSION_KEY));
  }
  return new Response(null, { status: 303, headers });
}

/** Everything that is not a file, `/api` or `/auth`. Room links open the app, which reads the address. */
async function page(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(404, 'Not found.');
  if (/^\/r\/[^/]+\/?$/.test(url.pathname)) return env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method }));
  if (/\.\w+$/.test(url.pathname)) return fail(404, 'Not found.'); // never answer a missing script with a page
  return new Response(null, { status: 302, headers: { Location: '/' } });
}

async function api(request: Request, env: Env, { exports }: ExecutionContext): Promise<Response> {
  const { pathname } = new URL(request.url);
  const live = request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
  if ((request.method !== 'GET' || live) && !sameSite(request)) return fail(403, 'That request came from another site.');
  const route = `${request.method} ${pathname}`;

  // TECH-09: the test sign-in. `import.meta.env.DEV` is false in a build, so this is left out of the live version.
  if (import.meta.env.DEV && route === 'POST /api/test-sign-in') {
    const name = await readName(request);
    if (!name) return fail(400, 'Choose a name.');
    return signIn(request, env, { id: await playerId(`test:${name}`, env.SESSION_KEY), name });
  }

  // Without a key nobody can be signed in. The bot game still works.
  const ready = (env.SESSION_KEY?.length ?? 0) >= 32;
  const you = ready ? await readSession(request, env.SESSION_KEY) : null;
  const rooms = ready && (import.meta.env.DEV || !!env.GOOGLE_CLIENT_ID);
  if (route === 'GET /api/me') return Response.json({ you, rooms, test: import.meta.env.DEV });
  if (route === 'POST /api/sign-out') {
    return Response.json({ you: null }, ready ? { headers: { 'Set-Cookie': await sessionCookie(request, null, env.SESSION_KEY) } } : {});
  }
  if (!you) return fail(401, 'Sign in first.');

  if (route === 'POST /api/name') { // AUTH-05
    const name = await readName(request);
    return name ? signIn(request, env, { ...you, name }) : fail(400, 'Choose a name.');
  }

  const limits = exports.Limits.getByName(you.id);
  if (route === 'POST /api/rooms') { // ROOM-01
    if (!await limits.take('create', 10, HOUR)) return fail(429, 'You have made a lot of rooms. Try again in an hour.');
    for (;;) {
      const code = newCode();
      if (await exports.Room.getByName(code).create()) return Response.json({ code }, { status: 201 });
    }
  }

  const room = /^\/api\/rooms\/([^/]+)(\/live)?$/.exec(pathname);
  if (request.method === 'GET' && room) {
    const code = room[1]!.toUpperCase();
    const stub = isCode(code) ? exports.Room.getByName(code) : null;
    if (room[2] && !live) return fail(426, 'This address is for live connections.');
    const seen = stub && await stub.peek(you.id);
    if (!seen && !await limits.take('miss', 20, HOUR)) return fail(429, 'Too many wrong codes. Try again in an hour.');
    if (live && stub) {
      // Cloudflare hides headers named "token" if an error is ever logged with its request (PUB-03).
      const headers = new Headers({ Upgrade: 'websocket', 'x-person-token': encodeURIComponent(JSON.stringify(you)) });
      return stub.fetch(new Request(request.url, { headers }));
    }
    return seen ? Response.json({ code, ...seen }) : fail(404, 'There is no room with that code. It may have ended.');
  }
  return fail(404, 'Not found.');
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const response = pathname.startsWith('/api/') ? await api(request, env, ctx)
      : pathname.startsWith('/auth/') ? await auth(request, env)
      : await page(request, env);
    if (response.webSocket || response.headers.get('Content-Type')?.startsWith('text/html')) return response;
    const safe = new Response(response.body, response);
    safe.headers.set('Cache-Control', 'no-store');
    safe.headers.set('X-Content-Type-Options', 'nosniff');
    return safe;
  },
} satisfies ExportedHandler<Env>;
