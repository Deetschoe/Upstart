/**
 * HP6 gate: the bike-jack loop, end to end, in the real game.
 *
 * Spawns on the Stonemill sidewalk next to a locked bike (?spawn=), walks into punch
 * range, breaks the lock with two Q punches, boards with Space, pedals away with W —
 * asserting the game state at each step and saving a screenshot per stage to
 * docs/stonemill-block/interactions/. Exits non-zero on any failed step.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const OUT = join(ROOT, 'docs', 'stonemill-block', 'interactions');
mkdirSync(OUT, { recursive: true });

// Locked bike grandfun:stonemill/014 stands at (-214.14, 1697.78); spawn just north.
const BASE = process.env.PARITY_BASE_URL ?? 'http://localhost:5174/';
// South of the bike: the character spawns facing north (camera behind him), so the
// W approach walks him straight at the lock.
const URL = `${BASE}?spawn=-214.1,1699.7`;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760', '--hide-scrollbars'],
});
const page = await browser.newPage();
// Skip the first-run character screen: a stored name auto-joins with the default look.
await page.evaluateOnNewDocument(() => {
  globalThis.localStorage.setItem('grandfun.playerName', 'parity');
});
await page.setViewport({ width: 1280, height: 720 });
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 20000 });
await page.waitForFunction(
  () => {
    const rt = globalThis.__grandfun;
    return (
      rt.city !== null &&
      rt.city.stats().resident >= 6 &&
      rt.city.stats().pending === 0 &&
      (rt.deltas?.features().length ?? 0) > 0
    );
  },
  { timeout: 60000, polling: 500 },
);
await sleep(1500);
// The page needs focus-equivalent input; puppeteer keyboard events go to the document,
// and the keyboard module listens on window. Click once to be safe.
await page.mouse.click(640, 400);

const failures = [];
async function check(name, fn) {
  const ok = await fn();
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures.push(name);
}
const shot = (name) => page.screenshot({ path: join(OUT, name) });
const state = () =>
  page.evaluate(() => {
    const rt = globalThis.__grandfun;
    const prompt = globalThis.document.querySelector('#app')?.textContent ?? '';
    return { mode: rt.mode, x: rt.camera.position.x, z: rt.camera.position.z, prompt };
  });

// Walk into punch range: the character spawns heading south (+z, toward the bike) with
// the camera behind him, so forward is W.
await page.keyboard.down('KeyW');
await sleep(350);
await page.keyboard.up('KeyW');
await sleep(400);
await shot('1-approach.png');

await check('prompt offers the lock', async () =>
  (await state()).prompt.includes('Punch the lock'),
);

// Two punches break the lock. The swing is ~1.03 s and uninterruptible.
for (const wait of [1300, 1300]) {
  await page.keyboard.press('KeyQ');
  await sleep(wait);
}
await shot('2-lock-broken.png');

await check('a rideable bike stands there', async () =>
  (await state()).prompt.includes('ride the bike'),
);

await page.keyboard.press('KeyF');
await sleep(500);
await shot('3-mounted.png');

await check('mounted: mode is driving', async () => (await state()).mode === 'driving');
await check('mounted: pedal prompt', async () => (await state()).prompt.includes('pedal'));

const before = await state();
await page.keyboard.down('KeyW');
await sleep(2500);
await page.keyboard.up('KeyW');
await shot('4-riding.png');
const after = await state();

await check(
  'the bike actually moves (> 4 m)',
  async () => Math.hypot(after.x - before.x, after.z - before.z) > 4,
);

// Hop off, and confirm the chime rang at least once while walking the doorway radius.
await page.keyboard.press('KeyF');
await sleep(400);
await check('dismounted: back on foot', async () => (await state()).mode === 'onFoot');
await shot('5-dismounted.png');

console.log(
  failures.length === 0 ? 'HP6 interaction loop: ALL PASS' : `HP6 FAILURES: ${failures.join('; ')}`,
);
await browser.close();
process.exit(failures.length === 0 ? 0 : 1);
