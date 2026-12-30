// What both browser games share: a server, Chrome and pictures.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { createServer } from 'vite';

export async function open(mode: 'development' | 'test', port: number) {
  const state = await mkdtemp(join(tmpdir(), 'ludo-play-'));
  process.env.TEST_STATE = state;
  const server = await createServer({ mode, logLevel: 'error', cacheDir: join(state, 'vite'), server: { port, strictPort: true, hmr: false } });
  await server.listen();
  const local = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch(existsSync(local) ? { executablePath: local } : { channel: 'chrome' });
  const errors: string[] = [];
  const shots = process.env.SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  return {
    async phone(width = 360, height = 740): Promise<Page> {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`http://localhost:${port}/`);
      return page;
    },
    async shot(page: Page, name: string) { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }); },
    errors,
    async close() {
      await browser.close();
      await server.close();
      await rm(state, { recursive: true, force: true });
    },
  };
}

/** Taps the die, or a ringed pawn, whenever this phone can. */
export async function playTurn(page: Page): Promise<boolean> {
  const die = page.locator('button.die:not([disabled])');
  if (await die.count()) { await die.click({ force: true }); return true; }
  const pawn = page.locator('.board .can').first();
  if (await pawn.count()) { await pawn.click({ force: true }); return true; }
  return false;
}
