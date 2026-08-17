// One-off close-up probe: node scripts/parity/probe.mjs <x> <z> <headingDeg> <out.png> [pitchDeg]
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
const [x, z, h, out, pitch = '0'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1280,760'],
});
const page = await browser.newPage();
// Skip the first-run character screen: a stored name auto-joins with the default look.
await page.evaluateOnNewDocument(() => {
  globalThis.localStorage.setItem('grandfun.playerName', 'parity');
});
await page.setViewport({ width: 1280, height: 720 });
await page.goto('http://localhost:5174/?time=13:30', { waitUntil: 'domcontentloaded' });
await page.waitForFunction('globalThis.__grandfun !== undefined', { timeout: 20000 });
await page.waitForFunction(
  () =>
    globalThis.__grandfun.city?.stats().resident >= 6 &&
    globalThis.__grandfun.city.stats().pending === 0,
  { timeout: 60000, polling: 500 },
);
await sleep(2500);
await page.evaluate(
  (px, pz, ph, ppitch) => {
    const rt = globalThis.__grandfun;
    const y = rt.groundHeightAt(px, pz) + 1.65;
    rt.onFrame(() => {
      rt.camera.position.set(px, y, pz);
      rt.camera.rotation.set((ppitch * Math.PI) / 180, (-ph * Math.PI) / 180, 0, 'YXZ');
    });
  },
  Number(x),
  Number(z),
  Number(h),
  Number(pitch),
);
await sleep(500);
await page.screenshot({ path: out });
console.log('wrote', out);
await browser.close();
