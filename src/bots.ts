// How a bot chooses (BOT-02, BOT-03). The room also uses it when a player runs out of time.
import { caughtAt, current, HOME, LAST_TRACK, movable, SAFE, squareOf, YARD, type Colour, type Game } from './rules.ts';

/** BOT-03: an opponent is 1 to 6 squares behind, or could come out onto this square. */
export function inDanger(game: Game, colour: Colour, progress: number): boolean {
  if (progress < 0 || progress > LAST_TRACK) return false;
  const square = squareOf(colour, progress);
  if (SAFE.includes(square)) return false;
  return game.players.some(p => p.colour !== colour && game.tokens[p.colour].some(q => {
    if (q === YARD) return squareOf(p.colour, 0) === square;
    if (q > LAST_TRACK) return false;
    const behind = (square - squareOf(p.colour, q) + 52) % 52;
    // A token that would turn into its home column before reaching us is no threat.
    return behind >= 1 && behind <= 6 && q + behind <= LAST_TRACK;
  }));
}

/** The token to move. Only call when something can move. */
export function choose(game: Game): number {
  const { colour } = current(game);
  const score = (i: number) => {
    const from = game.tokens[colour][i]!;
    const to = from === YARD ? 0 : from + game.die;
    const lead = Math.max(from, 0) / 100; // breaks ties in favour of the leading token
    if (to === HOME) return 7 + lead;
    if (caughtAt(game, colour, to).length) return 6 + lead;
    if (from === YARD) return 5;
    const safeThere = to > LAST_TRACK || SAFE.includes(squareOf(colour, to));
    const dangerThere = inDanger(game, colour, to);
    if (inDanger(game, colour, from) && !dangerThere) return 4 + lead;
    if (safeThere && from <= LAST_TRACK) return 3 + lead;
    if (!dangerThere) return 2 + lead;
    return 1 + lead;
  };
  return movable(game).reduce((best, i) => (score(i) > score(best) ? i : best));
}
