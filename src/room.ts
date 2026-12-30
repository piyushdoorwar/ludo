import { DurableObject } from 'cloudflare:workers';
import { RuleError } from './rules.ts';
import { act, disconnect, join, newTable, nextTick, SEATS, tick, type Action, type Table } from './table.ts';
import type { Person } from './session.ts';
import type { Peek, View } from './view.ts';

interface Saved { table: Table; usedAt: number }
interface Link { id: string; openedAt: number }

/** Phones send "ping" every 20 seconds. After this long without one, the phone counts as gone. */
const QUIET = 60_000;
const MAX_MESSAGE = 500;
/** PUB-01: about eight a second, for ten seconds. */
const BURST = 80;
const BURST_MS = 10_000;

const PHONE: ReadonlySet<string> = new Set<Action['type']>(['colour', 'addBot', 'remove', 'start', 'again', 'leave', 'back', 'roll', 'move']);

/** Says why in a message first, because browsers may report a close late. */
function shut(ws: WebSocket, code: number, reason: string) {
  ws.send(JSON.stringify({ type: 'closed', code, reason }));
  ws.close(code, reason);
}

/** ROLL-01: every face equally likely. */
function die(): number {
  for (;;) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (byte < 252) return 1 + (byte % 6);
  }
}

/** One room. The only authority on its game (TECH-02, NET-01). */
export class Room extends DurableObject<Env> {
  private saved: Saved | null;
  private counts = new Map<WebSocket, { from: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.saved = ctx.storage.kv.get<Saved>('room') ?? null;
    // After a restart, nobody may be left looking connected.
    for (const seat of this.saved?.table.seats ?? []) {
      if (!seat.bot && seat.goneAt === null && !this.open(seat.id).length) seat.goneAt = Date.now();
    }
  }

  /** Makes the room. False if the code is already taken. */
  async create(): Promise<boolean> {
    if (this.saved) return false;
    await this.save(newTable(Date.now()));
    return true;
  }

  peek(id: string): Peek | null {
    if (!this.saved) return null;
    const { seats, hostId, game } = this.saved.table;
    const seated = seats.some(s => s.id === id);
    return {
      host: seats.find(s => s.id === hostId)?.name ?? null,
      players: seats.length,
      playing: game !== null && game.phase !== 'over',
      full: !seated && seats.length >= SEATS,
      seated,
    };
  }

  /** The live connection. Only our own Worker can reach this, after checking the sign-in. */
  override async fetch(request: Request): Promise<Response> {
    const person = JSON.parse(decodeURIComponent(request.headers.get('x-person-token')!)) as Person;
    const { 0: phone, 1: here } = new WebSocketPair();
    this.ctx.acceptWebSocket(here, [person.id]);
    here.serializeAttachment({ id: person.id, openedAt: Date.now() } satisfies Link);

    if (!this.saved) shut(here, 4004, 'This room has ended.');
    else {
      try {
        const next = join(this.saved.table, person.id, person.name);
        for (const old of this.open(person.id)) if (old !== here) shut(old, 4000, 'You opened this room somewhere else.'); // AUTH-07
        await this.save(next);
        this.broadcast();
      } catch (error) {
        if (!(error instanceof RuleError)) throw error;
        shut(here, 4003, error.message);
      }
    }
    return new Response(null, { status: 101, webSocket: phone });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.saved) return;
    const { id, openedAt } = ws.deserializeAttachment() as Link;
    if (this.open(id).some(o => (o.deserializeAttachment() as Link).openedAt > openedAt)) return;
    if (this.tooMany(ws)) return shut(ws, 4008, 'Too many messages.');
    try {
      const action = read(raw);
      const next = act(this.saved.table, id, action, { now: Date.now(), die, botMs: this.botMs });
      await this.save(next);
      this.broadcast();
      // Anyone removed, or who left the lobby, is shown out.
      for (const other of this.open()) {
        const link = other.deserializeAttachment() as Link;
        if (next.seats.some(s => s.id === link.id)) continue;
        if (link.id === id) shut(other, 1000, 'You left the room.');
        else shut(other, 4003, 'The host removed you from this room.');
      }
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      ws.send(JSON.stringify({ type: 'refused', message: error.message }));
    }
  }

  override async webSocketClose(ws: WebSocket) { await this.gone(ws); }
  override async webSocketError(ws: WebSocket) { await this.gone(ws); }

  override async alarm() {
    if (!this.saved) return;
    const now = Date.now();
    if (now >= this.saved.usedAt + this.ttl) { // ROOM-08
      for (const ws of this.open()) shut(ws, 4004, 'This room has ended.');
      this.saved = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === WebSocket.OPEN && now - this.heardFrom(ws) >= QUIET) {
        shut(ws, 4002, 'Connection lost.');
        await this.gone(ws);
      }
    }
    const next = tick(this.saved.table, { now, die, botMs: this.botMs });
    if (JSON.stringify(next) !== JSON.stringify(this.saved.table)) {
      // A game playing itself does not keep a room alive for ever: usedAt moves only for people.
      this.saved = { table: next, usedAt: this.saved.usedAt };
      this.ctx.storage.kv.put('room', this.saved);
      this.broadcast();
    }
    await this.schedule();
  }

  private get botMs() { return Number(this.env.BOT_MS); }
  private get ttl() { return Number(this.env.ROOM_TTL_SECONDS) * 1000; }

  /** Saves first, so that a room put to sleep comes back exactly as it was (TECH-02). */
  private async save(table: Table) {
    this.saved = { table, usedAt: Date.now() };
    this.ctx.storage.kv.put('room', this.saved);
    await this.schedule();
  }

  private open(tag?: string) {
    return this.ctx.getWebSockets(tag).filter(ws => ws.readyState === WebSocket.OPEN);
  }

  private broadcast() {
    if (!this.saved) return;
    const { hostId, seats, game, since } = this.saved.table;
    for (const ws of this.open()) {
      const { id } = ws.deserializeAttachment() as Link;
      if (!seats.some(s => s.id === id)) continue;
      const view: View = {
        you: id, hostId, game, since,
        seats: seats.map(s => ({ id: s.id, name: s.name, colour: s.colour, bot: s.bot, away: !s.bot && s.goneAt !== null, auto: !s.bot && (s.left || s.missed >= 2) })),
      };
      ws.send(JSON.stringify({ type: 'view', view }));
    }
  }

  private async gone(ws: WebSocket) {
    this.counts.delete(ws);
    if (!this.saved) return;
    const { id } = ws.deserializeAttachment() as Link;
    if (this.open(id).some(other => other !== ws)) return;
    if (!this.saved.table.seats.some(s => s.id === id && s.goneAt === null)) return;
    await this.save(disconnect(this.saved.table, id, Date.now()));
    this.broadcast();
  }

  private heardFrom(ws: WebSocket): number {
    const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
    return Math.max(ping, (ws.deserializeAttachment() as Link).openedAt);
  }

  private tooMany(ws: WebSocket): boolean {
    const now = Date.now();
    const count = this.counts.get(ws);
    if (!count || now - count.from > BURST_MS) {
      this.counts.set(ws, { from: now, n: 1 });
      return false;
    }
    return ++count.n > BURST;
  }

  /** One alarm for whatever comes first. */
  private async schedule() {
    if (!this.saved) return;
    const now = Date.now();
    const times = [this.saved.usedAt + this.ttl];
    const step = nextTick(this.saved.table, { botMs: this.botMs });
    if (step !== null) times.push(step);
    const heard = this.open().map(ws => this.heardFrom(ws));
    if (heard.length) times.push(Math.max(Math.min(...heard) + QUIET, now + 1000));
    await this.ctx.storage.setAlarm(Math.max(Math.min(...times), now + 10));
  }
}

function read(raw: string | ArrayBuffer): Action {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) throw new RuleError('That message could not be read.');
  let action: unknown;
  try { action = JSON.parse(raw); } catch { throw new RuleError('That message could not be read.'); }
  if (!action || typeof action !== 'object' || !PHONE.has((action as { type?: string }).type ?? '')) throw new RuleError('Unknown action.');
  return action as Action;
}
