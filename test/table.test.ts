import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RuleError } from '../src/rules.ts';
import { act, auto, disconnect, HOST_WAIT, join, newTable, nextTick, tick, TURN_MS, type Table } from '../src/table.ts';

const clock = (now = 0, die = 3) => ({ now, die: () => die, botMs: 100 });
const two = () => join(join(newTable(0), 'a', 'Asha'), 'b', 'Ravi');
const started = () => act(two(), 'a', { type: 'start' }, clock(0, 1));

test('ROOM-04 two players sit opposite, and only the host starts', () => {
  assert.throws(() => act(two(), 'b', { type: 'start' }, clock()), RuleError);
  const t = started();
  assert.deepEqual(t.game!.players.map(p => p.colour), ['red', 'yellow']);
});

test('ROOM-05 nobody new joins a full room or a started game', () => {
  let t = two();
  t = act(t, 'a', { type: 'addBot' }, clock());
  t = act(t, 'a', { type: 'addBot' }, clock());
  assert.throws(() => join(t, 'c', 'Dev'), /full/);
  assert.throws(() => join(started(), 'c', 'Dev'), /started/);
  assert.equal(join(started(), 'b', 'Ravi').seats.length, 2);
});

test('NET-02 a stale or repeated request has no effect', () => {
  const t = started();
  const roll = { type: 'roll', version: t.game!.version } as const;
  const next = act(t, 'a', roll, clock());
  assert.throws(() => act(next, 'a', roll, clock()), RuleError);
  assert.throws(() => act(t, 'b', roll, clock()), /turn/);
});

test('NET-03 and NET-05 the room plays a silent turn, and takes over after two', () => {
  let t: Table = started();
  let now = 0;
  assert.equal(nextTick(t, clock()), TURN_MS);
  while (!auto(t.seats[0]!)) t = tick(t, clock(now += TURN_MS));
  assert.equal(t.seats[0]!.missed, 2);
  t = act(t, 'a', { type: 'back' }, clock(now));
  assert.ok(!auto(t.seats[0]!));
});

test('NET-06 nothing plays while no person is connected', () => {
  const t = disconnect(disconnect(started(), 'a', 0), 'b', 0);
  assert.equal(nextTick(t, clock()), null);
  assert.equal(tick(t, clock(10 * TURN_MS)).game!.version, t.game!.version);
});

test('ROOM-06 the host passes on after a minute away', () => {
  const t = disconnect(two(), 'a', 0);
  assert.equal(tick(t, clock(HOST_WAIT)).hostId, 'b');
});

test('NET-07 leaving mid-game hands the seat to a bot', () => {
  const t = act(started(), 'a', { type: 'leave' }, clock());
  assert.ok(auto(t.seats[0]!));
  assert.equal(t.hostId, 'b');
});

test('ROLL-07 only the host chooses the dice, and the game keeps the choice', () => {
  assert.throws(() => act(two(), 'b', { type: 'dice', weighted: true }, clock()), /host/);
  const t = act(act(two(), 'a', { type: 'dice', weighted: true }, clock()), 'a', { type: 'start' }, clock(0, 1));
  assert.equal(t.game!.weighted, true);
  const asked: unknown[] = [];
  act(t, 'a', { type: 'roll', version: t.game!.version }, { now: 0, botMs: 100, die: w => (asked.push(w), 3) });
  assert.deepEqual(asked, [true]);
});
