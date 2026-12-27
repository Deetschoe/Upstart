/**
 * Plays the city modes headless, one instruction at a time, and takes pictures on the way.
 *
 *   node scripts/parity/career-play.mjs OUT_DIR steps.json
 *
 * `steps.json` is a list of `{ key, holdMs }`, `{ go: [x, z] }`, `{ waitMs }`, `{ shot }`, `{ text }`
 * (prints what the page says), `{ click }` (a button by the start of its text) and `{ reload }`.
 * PARITY_MODE is `career` or `free`. PARITY_SAVE is a JSON file of localStorage to begin with. The
 * storage at the end goes to OUT_DIR/storage.json. Needs the dev server or a build being served.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const BASE = process.env.PARITY_BASE_URL ?? 'http://localhost:5173/';
const MODE = process.env.PARITY_MODE ?? 'career';
const TIME = process.env.PARITY_TIME ?? '13:30';
const [outDir, stepsPath] = process.argv.slice(2);
if (outDir === undefined || stepsPath === undefined) {
  throw new Error('Usage: node scripts/parity/career-play.mjs OUT_DIR steps.json');
}
mkdirSync(outDir, { recursive: true });
const savePath = process.env.PARITY_SAVE;
const kept =
  savePath !== undefined && existsSync(savePath) ? JSON.parse(readFileSync(savePath, 'utf8')) : {};

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760', '--hide-scrollbars', '--force-device-scale-factor=1'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (msg) => {
    if (/sojo|PCFSoft/.test(msg.text())) return;
    if (msg.type() === 'error' || msg.type() === 'warn') console.log('[page]', msg.text());
  });
  page.on('pageerror', (error) => console.log('[pageerror]', String(error)));
  await page.evaluateOnNewDocument(
    (save) => {
      if (globalThis.sessionStorage.getItem('parity') === null) {
        globalThis.sessionStorage.setItem('parity', 'begun');
        for (const [key, value] of Object.entries(save))
          globalThis.localStorage.setItem(key, value);
      }
      // The dev server reloads the page when somebody saves a file, which would end the game.
      const Real = globalThis.WebSocket;
      globalThis.WebSocket = function (url, protocols) {
        return protocols === 'vite-hmr'
          ? Object.assign(new globalThis.EventTarget(), { send: () => undefined })
          : new Real(url, protocols);
      };
    },
    { 'grandfun.playerName': 'parity', ...kept },
  );
  const enter = async () => {
    const query = MODE === 'menu' ? '' : `?mode=${MODE}&time=${TIME}`;
    await page.goto(`${BASE}${query}`, { waitUntil: 'domcontentloaded' });
    if (MODE === 'menu') {
      await sleep(4000);
      return;
    }
    await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 60000 });
    await page.waitForFunction(() => globalThis.document.querySelector('.gfm-load') === null, {
      timeout: 120000,
      polling: 500,
    });
    await sleep(6000);
  };
  await enter();
  for (const step of JSON.parse(readFileSync(stepsPath, 'utf8'))) {
    if (step.key !== undefined) {
      await page.keyboard.down(step.key);
      await sleep(step.holdMs ?? 80);
      await page.keyboard.up(step.key);
      await sleep(step.waitMs ?? 700);
    } else if (step.go !== undefined) {
      await page.evaluate(([x, z]) => globalThis.__grandfun.applyNetRespawn(x, z), step.go);
      await sleep(step.waitMs ?? 3000);
    } else if (step.say !== undefined) {
      // The chat line, for `/tp x z`: `go` lands on the nearest street, which is not a doorstep.
      await page.keyboard.press('t', { delay: 120 });
      // Headless frames are slow, and what is typed before the line opens is lost.
      await page.waitForFunction(() => globalThis.document.activeElement?.tagName === 'INPUT', {
        timeout: 8000,
      });
      await page.keyboard.type(step.say);
      await page.keyboard.press('Enter');
      await sleep(step.waitMs ?? 2500);
    } else if (step.walk !== undefined) {
      // Metres east and south of here, with the camera looking south, as it does indoors.
      const at = () => page.evaluate(() => ({ ...globalThis.__grandfun.localSnapshot().position }));
      const from = await at();
      const goal = { x: from.x + step.walk[0], z: from.z + step.walk[1] };
      for (const [axis, more, less] of [
        ['z', 'w', 's'],
        ['x', 'a', 'd'],
      ]) {
        for (let tries = 0; tries < 24; tries += 1) {
          const left = goal[axis] - (await at())[axis];
          if (Math.abs(left) < 0.3) break;
          const key = left > 0 ? more : less;
          await page.keyboard.down(key);
          await sleep(Math.min(600, Math.abs(left) * 150));
          await page.keyboard.up(key);
          await sleep(250);
        }
      }
      await sleep(step.waitMs ?? 700);
    } else if (step.click !== undefined) {
      const done = await page.evaluate((start) => {
        const button = [...globalThis.document.querySelectorAll('button')].find(
          (one) => one.offsetParent !== null && one.textContent.trim().startsWith(start),
        );
        button?.click();
        return button !== undefined;
      }, step.click);
      if (!done) console.log('no button:', step.click);
      await sleep(step.waitMs ?? 700);
    } else if (step.reload === true) {
      await enter();
    } else if (step.waitMs !== undefined) {
      await sleep(step.waitMs);
    }
    if (step.shot !== undefined) {
      const path = join(outDir, `${step.shot}.jpg`);
      await page.screenshot({ path, type: 'jpeg', quality: 80 });
      const info = await page.evaluate(() => {
        const runtime = globalThis.__grandfun;
        if (runtime === undefined) return null;
        const { render } = runtime.renderer.info;
        const { x, y, z } = runtime.localSnapshot()?.position ?? { x: 0, y: 0, z: 0 };
        return { calls: render.calls, triangles: render.triangles, at: [x, y, z].map(Math.round) };
      });
      console.log(step.shot, JSON.stringify(info));
    }
    if (step.text === true) {
      console.log(
        (await page.evaluate(() => globalThis.document.body.innerText)).replace(/\s*\n\s*/g, ' | '),
      );
    }
  }
  const storage = await page.evaluate(() => ({ ...globalThis.localStorage }));
  writeFileSync(join(outDir, 'storage.json'), JSON.stringify(storage, null, 2));
} finally {
  await browser.close();
}
