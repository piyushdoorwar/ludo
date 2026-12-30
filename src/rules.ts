// The game itself (spec sections 3 to 5): plain data and functions, with no browser or Cloudflare code.

export const COLOURS = ['red', 'green', 'yellow', 'blue'] as const; // turn order, clockwise (SET-01)
export type Colour = typeof COLOURS[number];

export const YARD = -1;
export const LAST_TRACK = 50;
export const HOME = 56;
export const START: Record<Colour, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47]; // CAP-02

export interface Player { colour: Colour; name: string; bot: boolean }
export interface Token { colour: Colour; token: number }

/** What the last action did, so that screens can show and sound it. */
export type Last =
  | { kind: 'start'; colour: Colour }
  | { kind: 'rolled' | 'none' | 'void'; colour: Colour; die: number }
  | { kind: 'moved'; colour: Colour; die: number; token: number; from: number; to: number; caught: Token[] };

export interface Game {
  /** ROLL-07. Missing in games saved before the setting existed, which were fair. */
  weighted?: boolean;
  players: Player[];
  /** STATE-01: -1 yard, 0 to 50 track, 51 to 55 home column, 56 home. */
  tokens: Record<Colour, number[]>;
  turn: number;
  /** Rises each time the turn passes to someone else. */
  turnNo: number;
  phase: 'roll' | 'move' | 'over';
  die: number;
  sixes: number;
  places: Colour[];
  version: number;
  last: Last;
}

export class RuleError extends Error {}

export function newGame(players: Player[], first: number, weighted = false): Game {
  const sorted = [...players].sort((a, b) => COLOURS.indexOf(a.colour) - COLOURS.indexOf(b.colour));
  if (sorted.length < 2 || sorted.length > 4 || new Set(sorted.map(p => p.colour)).size !== sorted.length) {
    throw new RuleError('A game needs two to four players of different colours.');
  }
  const turn = first % sorted.length;
  const tokens = Object.fromEntries(COLOURS.map(c => [c, [YARD, YARD, YARD, YARD]])) as Game['tokens'];
  return { weighted, players: sorted, tokens, turn, turnNo: 1, phase: 'roll', die: 6, sixes: 0, places: [], version: 1, last: { kind: 'start', colour: sorted[turn]!.colour } };
}

export const current = (game: Game): Player => game.players[game.turn]!;

/** STATE-02. Only for a token on the track. */
export const squareOf = (colour: Colour, progress: number) => (START[colour] + progress) % 52;

export const canStep = (progress: number, die: number) =>
  progress === YARD ? die === 6 : progress + die <= HOME; // ROLL-02, MOVE-03, MOVE-04

/** Tokens of the current player that the die can move. */
export const movable = (game: Game, die = game.die): number[] =>
  game.tokens[current(game).colour].flatMap((p, i) => (canStep(p, die) ? [i] : []));

/** ROLL-06: tokens stacked on one square count as one move. */
export function onlyMove(game: Game): number | null {
  const tokens = game.tokens[current(game).colour];
  const list = movable(game);
  return list.length && new Set(list.map(i => tokens[i])).size === 1 ? list[0]! : null;
}

/** The opponent tokens that landing on `progress` would send home (CAP-01 to CAP-03). */
export function caughtAt(game: Game, colour: Colour, progress: number): Token[] {
  if (progress < 0 || progress > LAST_TRACK) return [];
  const square = squareOf(colour, progress);
  if (SAFE.includes(square)) return [];
  return game.players.flatMap(p => {
    if (p.colour === colour) return [];
    const here = game.tokens[p.colour].flatMap((q, i) => (q >= 0 && q <= LAST_TRACK && squareOf(p.colour, q) === square ? [i] : []));
    return here.length === 1 ? [{ colour: p.colour, token: here[0]! }] : [];
  });
}

/** Gives the turn to the next player who has not finished. */
function pass(game: Game): void {
  do game.turn = (game.turn + 1) % game.players.length;
  while (game.places.includes(current(game).colour));
  game.turnNo++;
  game.sixes = 0;
  game.phase = 'roll';
}

function copy(game: Game): Game {
  const next = structuredClone(game);
  next.version++;
  return next;
}

export function roll(game: Game, die: number): Game {
  if (game.phase !== 'roll') throw new RuleError('It is not time to roll.');
  if (!Number.isInteger(die) || die < 1 || die > 6) throw new RuleError('A die shows 1 to 6.');
  const next = copy(game);
  const { colour } = current(next);
  next.die = die;
  next.sixes = die === 6 ? next.sixes + 1 : 0;
  if (next.sixes === 3) { // ROLL-04
    next.last = { kind: 'void', colour, die };
    pass(next);
  } else if (!movable(next).length) { // ROLL-05
    next.last = { kind: 'none', colour, die };
    if (die !== 6) pass(next);
  } else {
    next.phase = 'move';
    next.last = { kind: 'rolled', colour, die };
  }
  return next;
}

export function move(game: Game, token: number): Game {
  if (game.phase !== 'move') throw new RuleError('Roll first.');
  if (!movable(game).includes(token)) throw new RuleError('That token cannot move.');
  const next = copy(game);
  const { colour } = current(next);
  const from = next.tokens[colour][token]!;
  const to = from === YARD ? 0 : from + next.die;
  next.tokens[colour][token] = to;
  const caught = caughtAt(next, colour, to);
  for (const c of caught) next.tokens[c.colour][c.token] = YARD;
  next.last = { kind: 'moved', colour, die: next.die, token, from, to, caught };

  if (next.tokens[colour].every(p => p === HOME)) { // END-01, END-02
    next.places.push(colour);
    const left = next.players.filter(p => !next.places.includes(p.colour));
    if (left.length === 1) {
      next.places.push(left[0]!.colour);
      next.phase = 'over';
    } else pass(next);
  } else if (next.die === 6 || caught.length || to === HOME) next.phase = 'roll'; // ROLL-03, CAP-05 to CAP-07
  else pass(next);
  return next;
}

export const travelled = (game: Game, colour: Colour) => game.tokens[colour].reduce((sum, p) => sum + Math.max(p, 0), 0);

/** END-03: stops a game, placing everyone still playing by how far they have come. */
export function endNow(game: Game): Game {
  if (game.phase === 'over') return game;
  const next = copy(game);
  const left = next.players.map(p => p.colour).filter(c => !next.places.includes(c));
  next.places.push(...left.sort((a, b) => travelled(next, b) - travelled(next, a)));
  next.phase = 'over';
  return next;
}
