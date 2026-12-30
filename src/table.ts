// A room (spec section 7): seats, the lobby and turn timers, around the rules. Plain code, tested on its own.
import { choose } from './bots.ts';
import { COLOURS, current, move, newGame, onlyMove, roll, RuleError, type Colour, type Game } from './rules.ts';

export const SEATS = 4;
export const HOST_WAIT = 60_000; // ROOM-06
export const TURN_MS = 30_000; // NET-03
export const SINGLE_MS = 900; // ROLL-06

export interface Seat {
  id: string;
  name: string;
  colour: Colour;
  bot: boolean;
  /** When the connection was lost, or null while connected. */
  goneAt: number | null;
  /** Left on purpose: a bot plays on for them (NET-07). */
  left: boolean;
  /** Timed-out turns in a row, and the last turn counted (NET-05). */
  missed: number;
  missedTurn: number;
}

export interface Table {
  hostId: string | null;
  seats: Seat[];
  game: Game | null;
  /** When the game last changed. Waits are counted from here. */
  since: number;
  bots: number;
  /** ROLL-07, chosen by the host. */
  weighted?: boolean;
}

export type Action =
  | { type: 'colour'; colour: Colour }
  | { type: 'dice'; weighted: boolean }
  | { type: 'addBot' } | { type: 'remove'; id: string }
  | { type: 'start' } | { type: 'again' } | { type: 'leave' } | { type: 'back' }
  | { type: 'roll'; version: number } | { type: 'move'; version: number; token: number };

export interface Clock { now: number; die: (weighted?: boolean) => number; botMs: number }

export const newTable = (now: number): Table => ({ hostId: null, seats: [], game: null, since: now, bots: 0 });

const BOT_NAMES = ['Meera', 'Ravi', 'Asha', 'Kabir', 'Isha', 'Dev'];
const playing = (t: Table) => t.game !== null && t.game.phase !== 'over';
const free = (t: Table) => (['red', 'yellow', 'green', 'blue'] as const).find(c => !t.seats.some(s => s.colour === c))!;
const seatOf = (t: Table, id: string) => t.seats.find(s => s.id === id);
export const auto = (s: Seat) => s.bot || s.left || s.missed >= 2;

export function join(table: Table, id: string, name: string): Table {
  const t = structuredClone(table);
  const seat = seatOf(t, id);
  if (seat) Object.assign(seat, { name, goneAt: null, left: false, missed: 0 });
  else {
    if (playing(t)) throw new RuleError('The game has already started.'); // ROOM-05
    if (t.seats.length >= SEATS) throw new RuleError('This room is full.');
    t.seats.push({ id, name, colour: free(t), bot: false, goneAt: null, left: false, missed: 0, missedTurn: 0 });
  }
  t.hostId ??= id;
  return t;
}

export function disconnect(table: Table, id: string, now: number): Table {
  const t = structuredClone(table);
  const seat = seatOf(t, id);
  if (seat && !seat.bot) seat.goneAt ??= now;
  return t;
}

export function act(table: Table, id: string, action: Action, clock: Clock): Table {
  const t = structuredClone(table);
  const seat = seatOf(t, id);
  if (!seat) throw new RuleError('You are not in this room.');
  const host = () => { if (id !== t.hostId) throw new RuleError('Only the host can do that.'); };
  const lobby = () => { if (t.game) throw new RuleError('The game has already started.'); };
  const mine = (version: number) => {
    if (!t.game || t.game.version !== version) throw new RuleError('The game has moved on.'); // NET-02
    if (current(t.game).colour !== seat.colour) throw new RuleError('It is not your turn.');
    seat.missed = 0;
  };

  switch (action.type) {
    case 'colour':
      lobby();
      if (!COLOURS.includes(action.colour) || t.seats.some(s => s !== seat && s.colour === action.colour)) throw new RuleError('That colour is taken.');
      seat.colour = action.colour;
      break;
    case 'dice':
      host(); lobby();
      t.weighted = action.weighted === true;
      break;
    case 'addBot': {
      host(); lobby();
      if (t.seats.length >= SEATS) throw new RuleError('This room is full.');
      const name = BOT_NAMES.find(n => !t.seats.some(s => s.name === n))!;
      t.seats.push({ id: `bot-${++t.bots}`, name, colour: free(t), bot: true, goneAt: null, left: false, missed: 0, missedTurn: 0 });
      break;
    }
    case 'remove':
      host(); lobby();
      if (action.id === id) throw new RuleError('Use Leave for yourself.');
      t.seats = t.seats.filter(s => s.id !== action.id);
      break;
    case 'start': {
      host(); lobby();
      if (t.seats.length < 2) throw new RuleError('At least two players are needed.');
      if (t.seats.length === 2) { // SET-02: opposite corners
        const first = seatOf(t, t.hostId!)!;
        const other = t.seats.find(s => s !== first)!;
        other.colour = COLOURS[(COLOURS.indexOf(first.colour) + 2) % 4]!;
      }
      t.game = newGame(t.seats.map(({ colour, name, bot }) => ({ colour, name, bot })), clock.die() - 1, !!t.weighted);
      t.since = clock.now;
      break;
    }
    case 'again': // ROOM-07
      host();
      if (playing(t)) throw new RuleError('The game is still going.');
      t.game = null;
      t.seats = t.seats.filter(s => !s.left);
      for (const s of t.seats) s.missed = 0;
      break;
    case 'leave':
      if (playing(t)) seat.left = true;
      else t.seats = t.seats.filter(s => s !== seat);
      if (t.hostId === id) t.hostId = t.seats.find(s => !s.bot && !s.left)?.id ?? null;
      break;
    case 'back':
      seat.missed = 0;
      break;
    case 'roll':
      mine(action.version);
      t.game = roll(t.game!, clock.die(t.game!.weighted));
      t.since = clock.now;
      break;
    case 'move':
      mine(action.version);
      t.game = move(t.game!, action.token);
      t.since = clock.now;
      break;
    default:
      throw new RuleError('Unknown action.');
  }
  return t;
}

/** NET-06: nothing plays itself while no person is connected. */
const watched = (t: Table) => t.seats.some(s => !s.bot && !s.left && s.goneAt === null);

/** When the room next has something to do by itself, or null. */
export function nextTick(t: Table, clock: Pick<Clock, 'botMs'>): number | null {
  const times: number[] = [];
  const host = t.seats.find(s => s.id === t.hostId);
  if (host?.goneAt != null && t.seats.some(s => !s.bot && s.goneAt === null)) times.push(host.goneAt + HOST_WAIT);
  if (playing(t) && watched(t)) {
    const game = t.game!;
    const seat = t.seats.find(s => s.colour === current(game).colour)!;
    const wait = auto(seat) ? clock.botMs : game.phase === 'move' && onlyMove(game) !== null ? SINGLE_MS : TURN_MS;
    times.push(t.since + wait);
  }
  return times.length ? Math.min(...times) : null;
}

export function tick(table: Table, clock: Clock): Table {
  const t = structuredClone(table);
  const host = t.seats.find(s => s.id === t.hostId);
  if (host?.goneAt != null && clock.now >= host.goneAt + HOST_WAIT) {
    t.hostId = t.seats.find(s => !s.bot && !s.left && s.goneAt === null)?.id ?? t.hostId;
  }
  if (!playing(t) || !watched(t)) return t;
  const game = t.game!;
  const seat = t.seats.find(s => s.colour === current(game).colour)!;
  const single = game.phase === 'move' ? onlyMove(game) : null;
  const wait = auto(seat) ? clock.botMs : single !== null ? SINGLE_MS : TURN_MS;
  if (clock.now < t.since + wait) return t;
  if (!auto(seat) && single === null && seat.missedTurn !== game.turnNo) {
    seat.missed++;
    seat.missedTurn = game.turnNo;
  }
  t.game = game.phase === 'roll' ? roll(game, clock.die(game.weighted)) : move(game, single ?? choose(game));
  t.since = clock.now;
  return t;
}
