// A game against bots, played by tapping the real screens.
import assert from 'node:assert/strict';
import { open, playTurn } from './table.ts';

const t = await open('development', 8801);
try {
  const page = await t.phone();
  await t.shot(page, 'home');
  await page.getByRole('button', { name: 'Play with bots' }).click();
  await page.getByLabel('Your name').fill('Piyush');
  await t.shot(page, 'setup');
  await page.getByRole('button', { name: 'Start' }).click();
  await t.shot(page, 'game');

  for (let taps = 0, i = 0; taps < 20 && i < 600; i++) {
    if (await playTurn(page)) taps++;
    await page.waitForTimeout(200);
  }
  await t.shot(page, 'game-later');

  // The whole board and die are in view without scrolling (UI-01).
  for (const [width, height] of [[320, 568], [360, 740], [1280, 720]] as const) {
    await page.setViewportSize({ width, height });
    const size = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth }));
    assert.ok(size.h <= height && size.w <= width, `scrolls at ${width}x${height}: ${JSON.stringify(size)}`);
    const die = (await page.locator('button.die').boundingBox())!;
    assert.ok(die.y + die.height <= height);
    await t.shot(page, `size-${width}`);
  }
  await page.setViewportSize({ width: 360, height: 740 });

  await page.getByRole('button', { name: 'Settings' }).click();
  await t.shot(page, 'settings');
  await page.getByRole('button', { name: 'Kingdoms' }).click();
  await page.getByRole('button', { name: 'Back to the game' }).click();
  await t.shot(page, 'kingdoms');

  // BOT-06: the game is offered again.
  await page.reload();
  await page.getByRole('button', { name: 'Continue your game' }).click();
  await page.locator('.board').waitFor();
  assert.deepEqual(t.errors, []);
  console.log('Bot game: passed');
} finally {
  await t.close();
}
