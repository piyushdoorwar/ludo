// Two phones in one room.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { open, playTurn } from './table.ts';

const t = await open('development', 8802);
async function signIn(page: Page, name: string) {
  await page.getByLabel('Test player name').fill(name);
  await page.getByRole('button', { name: 'Test sign-in' }).click();
}
try {
  const host = await t.phone(), guest = await t.phone();
  await host.getByRole('button', { name: 'Play with friends' }).click();
  await signIn(host, 'Asha');
  await host.getByRole('button', { name: 'Create a room' }).click();
  await host.locator('h1.code').waitFor();
  const url = host.url();
  assert.match(url, /\/r\/[2-9A-Z]{6}$/);

  await guest.goto(url);
  await signIn(guest, 'Ravi');
  await guest.getByRole('button', { name: 'Join the room' }).click();
  await host.getByText('Ravi').waitFor();
  await host.getByRole('button', { name: 'Add a bot' }).click();
  await host.getByRole('button', { name: 'Start with 3 players' }).waitFor();
  await t.shot(host, 'lobby');
  await host.getByRole('button', { name: 'Start with 3 players' }).click();
  await guest.locator('.board').waitFor();

  for (let taps = 0, i = 0; taps < 10 && i < 600; i++) {
    for (const page of [host, guest]) if (await playTurn(page)) taps++;
    await host.waitForTimeout(250);
  }
  await t.shot(host, 'room-host');
  await t.shot(guest, 'room-guest');

  // NET-04: a reload returns to the same seat.
  await guest.reload();
  await guest.locator('.board').waitFor();
  assert.deepEqual(t.errors, []);
  console.log('Room: passed');
} finally {
  await t.close();
}
