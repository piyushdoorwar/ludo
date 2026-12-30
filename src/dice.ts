// The die (ROLL-01 and ROLL-07). Plain code, used by the bot game and the room.

/** Chances in 1000 for 1 to 6 with weighted dice. */
export const WEIGHTS = [120, 165, 165, 165, 165, 220] as const;

/** The weighted face for a number from 0 to 999. */
export function weightedFace(n: number): number {
  let face = 0;
  while (n >= WEIGHTS[face]!) n -= WEIGHTS[face++]!;
  return face + 1;
}

/** One roll. Random numbers past the last whole set are drawn again, so no face gains from the remainder. */
export function die(weighted = false): number {
  const [sets, size] = weighted ? [65, 1000] : [10922, 6];
  for (;;) {
    const n = crypto.getRandomValues(new Uint16Array(1))[0]!;
    if (n < sets * size) return weighted ? weightedFace(n % size) : 1 + (n % size);
  }
}
