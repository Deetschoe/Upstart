/**
 * Headless pictures of the free roam city, for looking at a place without opening a window.
 *
 *   node scripts/parity/city-shots.mjs OUT_DIR poses.json
 *
 * `poses.json` is `[{ name, x, z, eyeM, yawDeg, pitchDeg }]` in engine metres. `yawDeg` is a compass
 * heading and `eyeM` is above the street. The player is put down under the camera first, because the
 * people, the cars and the land south of the city are built round them and not round the camera.
 * Prints the draw calls and triangles of each, and the materials of everything that is switched on,
 * in the picture or not. Needs the dev server.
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
  /** Opens the game and waits until the city stands in it. */
  const enter = async () => {
    await page.goto(`${BASE}?mode=${MODE}&time=${TIME}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 60000 });
    // The city is there when its squares are: `sf-COL_ROW`, as `scripts/optimise-sf.mjs` names them.
    // Without one there is nothing to photograph, so running out of time here is a failure.
    await page.waitForFunction(
      () => {
        let squares = 0;
        globalThis.__grandfun.scene.traverse(({ name }) => {
          if (/^sf-+\d+_-?\d+$/.test(name)) squares += 1;
        });
        return squares > 0;
      },
      { timeout: 120000, polling: 500 },
    );
    await sleep(6000);
    await page.evaluate(() => {
      const rt = globalThis.__grandfun;
      globalThis.__pose = null;
      const aim = () => {
        const p = globalThis.__pose;
        if (p === null) return;
        rt.camera.position.set(p.x, p.y, p.z);
        rt.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
      };
      // The layers ask the camera where it looks before `onFrame` runs, and the trees and the lamps
      // are chosen by the answer. So it has to be in its place by then.
      const look = rt.camera.getWorldDirection.bind(rt.camera);
      rt.camera.getWorldDirection = (into) => {
        aim();
        return look(into);
      };
      rt.onFrame(aim);
    });
  };
  const shoot = async (pose) => {
    const stats = await page.evaluate((p) => {
      const rt = globalThis.__grandfun;
      rt.applyNetRespawn(p.x, p.z);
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
      if (globalThis.__pose === undefined) throw new Error('The page was reloaded.');
      const rt = globalThis.__grandfun;
      const { render } = rt.renderer.info;
      const materials = new Set();
      rt.scene.traverseVisible(({ material }) => {
        for (const one of [material].flat()) if (one !== undefined) materials.add(one.uuid);
      });
      return { calls: render.calls, triangles: render.triangles, materials: materials.size };
    });
    console.log(pose.name, JSON.stringify({ ...stats, ...info }));
  };

  let lost = true;
  for (const pose of JSON.parse(readFileSync(posesPath, 'utf8'))) {
    // The dev server reloads the page when somebody saves a file, and the picture is then of the
    // menu. So it is taken again.
    for (let left = 4; ; left -= 1) {
      try {
        if (lost) await enter();
        lost = false;
        await shoot(pose);
        break;
      } catch (error) {
        if (left === 0) throw error;
        console.log(pose.name, 'again:', String(error).split('\n')[0]);
        lost = true;
      }
    }
  }
} finally {
  // Chrome sometimes never answers the request to close, and the pictures are taken by then.
  await Promise.race([browser.close(), sleep(5000)]);
  browser.process()?.kill('SIGKILL');
}
// The call that was never answered would keep this script alive too.
process.exit(0);
