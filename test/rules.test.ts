import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose } from '../src/bots.ts';
import { endNow, move, movable, newGame, roll, RuleError, type Colour, type Game, type Player } from '../src/rules.ts';

const players = (...colours: Colour[]): Player[] => colours.map(colour => ({ colour, name: colour, bot: false }));
function at(tokens: Partial<Record<Colour, number[]>>, colours: Colour[] = ['red', 'green']): Game {
  const game = newGame(players(...colours), 0);
  Object.assign(game.tokens, tokens);
  return game;
}
const turn = (g: Game) => g.players[g.turn]!.colour;

test('A: all in the yard and a 5: no move, the turn passes', () => {
  const g = roll(at({}), 5);
  assert.equal(g.last.kind, 'none');
  assert.equal(turn(g), 'green');
});

test('ROLL-02 a token leaves the yard only on a 6, and ROLL-03 rolls again', () => {
  const g = move(roll(at({}), 6), 0);
  assert.equal(g.tokens.red[0], 0);
  assert.equal(turn(g), 'red');
  assert.equal(g.phase, 'roll');
});

test('B and C: home needs the exact number, and gives an extra roll', () => {
  const start = at({ red: [53, 10, -1, -1] });
  assert.deepEqual(movable(roll(start, 4)), [1]);
  const g = move(roll(start, 3), 0);
  assert.equal(g.tokens.red[0], 56);
  assert.equal(turn(g), 'red');
});

test('D: the third 6 in a row is lost, and earlier moves stay', () => {
  let g = move(roll(at({}), 6), 0);
  g = move(roll(g, 6), 0);
  g = roll(g, 6);
  assert.equal(g.last.kind, 'void');
  assert.equal(turn(g), 'green');
  assert.equal(g.tokens.red[0], 6);
});

test('CAP-01 a lone opponent is caught, with an extra roll', () => {
  // Green progress 1 is square 14; red reaches it from 10 with a 4.
  const g = move(roll(at({ red: [10, -1, -1, -1], green: [1, -1, -1, -1] }), 4), 0);
  assert.equal(g.tokens.green[0], -1);
  assert.equal(turn(g), 'red');
});

test('E: nothing is caught on a star square', () => {
  // Square 21 is a star: red progress 21 and green progress 8.
  const g = move(roll(at({ red: [17, -1, -1, -1], green: [8, -1, -1, -1] }), 4), 0);
  assert.equal(g.tokens.green[0], 8);
  assert.equal(turn(g), 'green');
});

test('F: red at 49 with a 4 turns into its home column', () => {
  assert.equal(move(roll(at({ red: [49, -1, -1, -1] }), 4), 0).tokens.red[0], 53);
});

test('CAP-03 two of one colour protect each other', () => {
  const g = move(roll(at({ red: [10, -1, -1, -1], green: [1, 1, -1, -1] }), 4), 0);
  assert.deepEqual(g.tokens.green, [1, 1, -1, -1]);
});

test('END-01 and END-02 the game goes on until one player is left', () => {
  const g = move(roll(at({ red: [55, 56, 56, 56] }, ['red', 'green', 'yellow']), 1), 0);
  assert.deepEqual(g.places, ['red']);
  assert.equal(g.phase, 'roll');
  const two = move(roll(at({ red: [55, 56, 56, 56] }), 1), 0);
  assert.equal(two.phase, 'over');
  assert.deepEqual(two.places, ['red', 'green']);
});

test('END-03 ending early places the rest by steps travelled', () => {
  assert.deepEqual(endNow(at({ green: [5, -1, -1, -1] })).places, ['green', 'red']);
});

test('refuses moves out of step', () => {
  assert.throws(() => move(at({}), 0), RuleError);
  assert.throws(() => roll(roll(at({}), 6), 6), RuleError);
  assert.throws(() => roll(at({}), 7), RuleError);
});

test('BOT-02 a bot catches before it runs ahead', () => {
  const g = roll(at({ red: [10, 30, -1, -1], green: [1, -1, -1, -1] }), 4);
  assert.equal(choose(g), 0);
});

test('whole games between bots always finish', () => {
  let seed = 7;
  const die = () => { seed = (seed * 48271) % 2147483647; return 1 + (seed % 6); };
  for (let n = 0; n < 200; n++) {
    let g = newGame(players('red', 'green', 'yellow', 'blue').slice(0, 2 + (n % 3)), n);
    for (let step = 0; g.phase !== 'over'; step++) {
      assert.ok(step < 5000, 'a game never ends');
      g = g.phase === 'roll' ? roll(g, die()) : move(g, choose(g));
    }
    assert.equal(g.places.length, g.players.length);
  }
});
