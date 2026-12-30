import { test } from 'node:test';
import assert from 'node:assert/strict';
import { die, weightedFace } from '../src/dice.ts';

test('ROLL-07 weighted faces come at their stated odds', () => {
  const count = [0, 0, 0, 0, 0, 0];
  for (let n = 0; n < 1000; n++) count[weightedFace(n) - 1]!++;
  assert.deepEqual(count, [120, 165, 165, 165, 165, 220]);
});

test('ROLL-01 a die shows 1 to 6, fair or weighted', () => {
  for (const weighted of [false, true]) {
    const seen = new Set(Array.from({ length: 600 }, () => die(weighted)));
    assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
  }
});
