/**
 * Headless pictures of the free roam city, for looking at a place without opening a window.
 *
 *   node scripts/parity/city-shots.mjs OUT_DIR poses.json
 *
 * `poses.json` is `[{ name, x, z, eyeM, yawDeg, pitchDeg }]` in engine metres. `yawDeg` is a compass
 * heading and `eyeM` is above the street. The player is moved there too, because the city keeps its
 * detail round them. Prints the draw calls and triangles of each. Needs the dev server.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const BASE = process.env.PARITY_BASE_URL ?? 'http://localhost:5173/';
const MODE = process.env.PARITY_MODE ?? 'free';
const TIME = process.env.PARITY_TIME ?? '13:30';
const [outDir, posesPath] = process.argv.slice(2);
if (outDir === undefined || posesPath === undefined) {
  throw new Error('Usage: node scripts/parity/city-shots.mjs OUT_DIR poses.json');
}
mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760', '--hide-scrollbars', '--force-device-scale-factor=1'],
});
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    globalThis.localStorage.setItem('grandfun.playerName', 'parity');
  });
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[page]', msg.text());
  });
  page.on('pageerror', (error) => console.log('[pageerror]', String(error)));
  await page.goto(`${BASE}?mode=${MODE}&time=${TIME}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 60000 });
  await page.waitForFunction(
    () => globalThis.__grandfun.scene.getObjectByName('sf-preview') !== undefined,
    { timeout: 120000, polling: 500 },
  ).catch(() => console.log('No object named sf-preview; carrying on.'));
  await sleep(6000);
  await page.evaluate(() => {
    const rt = globalThis.__grandfun;
    globalThis.__pose = null;
    rt.onFrame(() => {
      const p = globalThis.__pose;
      if (p === null) return;
      rt.camera.position.set(p.x, p.y, p.z);
      rt.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    });
  });
  for (const pose of JSON.parse(readFileSync(posesPath, 'utf8'))) {
    const stats = await page.evaluate((p) => {
      const rt = globalThis.__grandfun;
      const y = rt.groundHeightAt(p.x, p.z) + p.eyeM;
      const rad = Math.PI / 180;
      globalThis.__pose = {
        x: p.x,
        y,
        z: p.z,
        yaw: -p.yawDeg * rad,
        pitch: (p.pitchDeg ?? 0) * rad,
      };
      return { y };
    }, pose);
    await sleep(2500);
    await page.screenshot({ path: join(outDir, `${pose.name}.jpg`), type: 'jpeg', quality: 80 });
    const info = await page.evaluate(() => {
      const { render } = globalThis.__grandfun.renderer.info;
      return { calls: render.calls, triangles: render.triangles };
    });
    console.log(pose.name, JSON.stringify({ ...stats, ...info }));
  }
} finally {
  await browser.close();
}
